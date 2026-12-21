import {
  calendarEntries,
  conversations,
  exchangeEvents,
  exchanges,
  listings,
  type Database,
} from "@swapyx/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { isAvailable, lockListings, rethrowOverlap } from "./calendar";
import { redactContactInfo } from "./contact-filter";
import { nightsBetween, parseDate, toDateString } from "./dates";
import { DomainError } from "./errors";
import {
  appendMessage,
  contactDetailsAllowed,
  createConversation,
  postSystemMessage,
} from "./messaging";
import { enqueue, type OutboxTopic } from "./outbox";
import { captureHold, getBalance, holdPoints, releaseHold } from "./points";
import { inTransaction, PG, pgCode, pgConstraint, type Tx } from "./tx";

/**
 * The exchange lifecycle.
 *
 *   requested ──accept──▶ confirmed ──(last check-out)──▶ completed
 *       │                     │
 *       ├─decline  (host)     └─cancel (either, before the first check-in)
 *       ├─withdraw (requester)
 *       └─expire   (no answer in time, or the dates were taken)
 *
 * Every transition is one conditional UPDATE ... WHERE status = <from>.
 * If two people act at once (the host accepts while the guest withdraws),
 * Postgres runs the updates one after the other and only the first finds
 * the status it expects; the other gets STATE_CHANGED and nothing of it is
 * written. Points and calendar changes ride in the same transaction, so
 * they happen exactly when the status changes, or not at all.
 */

export type ExchangeStatus = (typeof exchanges.$inferSelect)["status"];
type Exchange = typeof exchanges.$inferSelect;

const REQUEST_TTL_MS = 72 * 3_600_000;

const SYSTEM_TEXT: Partial<Record<ExchangeStatus, string>> = {
  confirmed:
    "Swap confirmed. Addresses and contact details are now visible to both of you.",
  declined: "The host declined this request.",
  withdrawn: "The request was withdrawn.",
  expired: "This request expired without an answer.",
  cancelled: "This swap was cancelled.",
  completed: "Stay complete. You can now leave each other a review.",
};

async function loadExchange(tx: Tx | Database, exchangeId: string) {
  const [exchange] = await tx
    .select()
    .from(exchanges)
    .where(eq(exchanges.id, exchangeId));
  return exchange;
}

async function conversationIdFor(tx: Tx, exchangeId: string) {
  const [row] = await tx
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.exchangeId, exchangeId));
  return row?.id;
}

/** Records the change, tells both members in the thread, queues e-mails. */
async function afterTransition(
  tx: Tx,
  exchange: Pick<Exchange, "id" | "requesterId" | "hostId">,
  from: ExchangeStatus,
  to: ExchangeStatus,
  actorId: string | null,
  reason: string | null,
) {
  await tx.insert(exchangeEvents).values({
    exchangeId: exchange.id,
    actorId,
    fromStatus: from,
    toStatus: to,
    reason,
  });
  const conversationId = await conversationIdFor(tx, exchange.id);
  const text =
    reason === "dates_taken"
      ? "These dates were confirmed for another swap, so this request was closed."
      : SYSTEM_TEXT[to];
  if (conversationId && text) {
    await postSystemMessage(tx, conversationId, text);
  }
  await enqueue(tx, `exchange.${to}` as OutboxTopic, {
    exchangeId: exchange.id,
    requesterId: exchange.requesterId,
    hostId: exchange.hostId,
    actorId,
    reason,
  });
}

/**
 * Closes an open request (declined, withdrawn or expired) and frees its
 * tentative dates. Returns false if it was no longer open.
 */
async function closeRequest(
  tx: Tx,
  exchangeId: string,
  to: "declined" | "withdrawn" | "expired",
  actorId: string | null,
  reason: string | null,
): Promise<boolean> {
  const [closed] = await tx
    .update(exchanges)
    .set({ status: to, decidedAt: sql`now()`, closeReason: reason })
    .where(and(eq(exchanges.id, exchangeId), eq(exchanges.status, "requested")))
    .returning();
  if (!closed) return false;

  await tx
    .update(calendarEntries)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(calendarEntries.exchangeId, exchangeId),
        eq(calendarEntries.status, "tentative"),
      ),
    );
  await afterTransition(tx, closed, "requested", to, actorId, reason);
  return true;
}

// ── Request ─────────────────────────────────────────────────────────────

export type RequestInput = {
  requesterId: string;
  hostListingId: string;
  kind: "reciprocal" | "points";
  /** When the requester stays at the host's home. */
  checkIn: string;
  checkOut: string;
  /** Reciprocal only: the requester's home, where the host will stay. */
  requesterListingId?: string;
  /** Reciprocal only: the host's dates there, if not the same dates. */
  hostCheckIn?: string;
  hostCheckOut?: string;
  message: string;
  now?: Date;
};

export async function requestExchange(
  db: Database,
  input: RequestInput,
): Promise<{
  exchangeId: string;
  conversationId: string;
  pointsTotal: number;
}> {
  const now = input.now ?? new Date();
  const nights = nightsBetween(input.checkIn, input.checkOut);
  if (
    parseDate(input.checkIn, "checkIn") < parseDate(toDateString(now), "now")
  ) {
    throw new DomainError("INVALID", "Check-in can't be in the past.");
  }
  const message = input.message.trim();
  if (message.length < 20 || message.length > 4000) {
    throw new DomainError(
      "INVALID",
      "Say a few words about yourself and your trip (20 characters or more).",
    );
  }

  return inTransaction(db, async (tx) => {
    const [listing] = await tx
      .select()
      .from(listings)
      .where(eq(listings.id, input.hostListingId));
    if (!listing || listing.status !== "published") {
      throw new DomainError("NOT_FOUND", "This home isn't available.");
    }
    if (listing.ownerId === input.requesterId) {
      throw new DomainError("INVALID", "You can't request your own home.");
    }
    if (nights < listing.minNights || nights > listing.maxNights) {
      throw new DomainError(
        "INVALID",
        `This home takes stays of ${listing.minNights} to ${listing.maxNights} nights.`,
      );
    }

    const { rows: blocked } = await tx.execute<{ blocked: boolean }>(sql`
      select exists (
        select 1 from user_blocks
        where (blocker_id = ${input.requesterId} and blocked_id = ${listing.ownerId})
           or (blocker_id = ${listing.ownerId} and blocked_id = ${input.requesterId})
      ) as blocked
    `);
    if (blocked[0]?.blocked) {
      throw new DomainError("BLOCKED", "You can't send this member a request.");
    }

    let pointsTotal = 0;
    let hostStay: {
      listingId: string;
      checkIn: string;
      checkOut: string;
    } | null = null;

    if (input.kind === "points") {
      if (!listing.acceptsPoints) {
        throw new DomainError("INVALID", "This home doesn't take points.");
      }
      if (input.requesterListingId) {
        throw new DomainError("INVALID", "A points stay has no second home.");
      }
      pointsTotal = nights * listing.pointsPerNight;
      const balance = await getBalance(tx, input.requesterId);
      if (balance.available < pointsTotal) {
        throw new DomainError(
          "INSUFFICIENT_POINTS",
          `This stay costs ${pointsTotal} points and you have ${balance.available}.`,
        );
      }
    } else {
      if (!listing.acceptsSwaps) {
        throw new DomainError("INVALID", "This home only takes points.");
      }
      if (!input.requesterListingId) {
        throw new DomainError(
          "INVALID",
          "Choose which of your homes to offer.",
        );
      }
      const [own] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, input.requesterListingId));
      if (
        !own ||
        own.ownerId !== input.requesterId ||
        own.status !== "published"
      ) {
        throw new DomainError("INVALID", "Offer one of your published homes.");
      }
      const checkIn = input.hostCheckIn ?? input.checkIn;
      const checkOut = input.hostCheckOut ?? input.checkOut;
      const hostNights = nightsBetween(checkIn, checkOut);
      if (hostNights < own.minNights || hostNights > own.maxNights) {
        throw new DomainError(
          "INVALID",
          `Your home takes stays of ${own.minNights} to ${own.maxNights} nights.`,
        );
      }
      hostStay = { listingId: own.id, checkIn, checkOut };
    }

    // A friendly early answer. The real guarantee comes at acceptance.
    if (!(await isAvailable(tx, listing.id, input.checkIn, input.checkOut))) {
      throw new DomainError("DATES_UNAVAILABLE", "Those dates are taken.");
    }
    if (
      hostStay &&
      !(await isAvailable(
        tx,
        hostStay.listingId,
        hostStay.checkIn,
        hostStay.checkOut,
      ))
    ) {
      throw new DomainError(
        "DATES_UNAVAILABLE",
        "Your home is already taken on the dates the host would stay.",
      );
    }

    const expiresAt = new Date(
      Math.min(
        now.getTime() + REQUEST_TTL_MS,
        parseDate(input.checkIn, "checkIn"),
      ),
    );

    let exchange: Exchange;
    try {
      [exchange] = (await tx
        .insert(exchanges)
        .values({
          kind: input.kind,
          requesterId: input.requesterId,
          hostId: listing.ownerId,
          hostListingId: listing.id,
          requesterListingId: hostStay?.listingId ?? null,
          pointsTotal,
          expiresAt,
        })
        .returning()) as [Exchange];
    } catch (error) {
      if (
        pgCode(error) === PG.uniqueViolation &&
        pgConstraint(error) === "exchanges_one_open_request_idx"
      ) {
        throw new DomainError(
          "ALREADY_REQUESTED",
          "You already have an open request for this home.",
        );
      }
      throw error;
    }

    await tx.insert(calendarEntries).values([
      {
        listingId: listing.id,
        kind: "stay",
        status: "tentative",
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        exchangeId: exchange.id,
        guestId: input.requesterId,
      },
      ...(hostStay
        ? [
            {
              listingId: hostStay.listingId,
              kind: "stay" as const,
              status: "tentative" as const,
              checkIn: hostStay.checkIn,
              checkOut: hostStay.checkOut,
              exchangeId: exchange.id,
              guestId: listing.ownerId,
            },
          ]
        : []),
    ]);

    await tx.insert(exchangeEvents).values({
      exchangeId: exchange.id,
      actorId: input.requesterId,
      fromStatus: null,
      toStatus: "requested",
    });

    const conversationId = await createConversation(tx, {
      exchangeId: exchange.id,
      participantIds: [input.requesterId, listing.ownerId],
    });
    const note = redactContactInfo(message);
    await appendMessage(tx, {
      conversationId,
      senderId: input.requesterId,
      kind: "text",
      body: note.text,
      redacted: note.redacted,
      clientId: `request:${exchange.id}`,
    });

    await enqueue(tx, "exchange.requested", {
      exchangeId: exchange.id,
      requesterId: input.requesterId,
      hostId: listing.ownerId,
    });

    return { exchangeId: exchange.id, conversationId, pointsTotal };
  });
}

// ── Answer ──────────────────────────────────────────────────────────────

export async function acceptExchange(
  db: Database,
  input: { exchangeId: string; hostId: string; now?: Date },
): Promise<{ declinedOverlapping: string[] }> {
  const now = input.now ?? new Date();

  return inTransaction(db, async (tx) => {
    const exchange = await loadExchange(tx, input.exchangeId);
    if (!exchange || exchange.hostId !== input.hostId) {
      throw new DomainError("NOT_FOUND", "Request not found.");
    }

    // Layer 1: one calendar change per listing at a time.
    await lockListings(
      tx,
      [exchange.hostListingId, exchange.requesterListingId].filter(
        (id): id is string => id !== null,
      ),
    );

    const [confirmed] = await tx
      .update(exchanges)
      .set({ status: "confirmed", decidedAt: now })
      .where(
        and(
          eq(exchanges.id, exchange.id),
          eq(exchanges.status, "requested"),
          sql`${exchanges.expiresAt} > ${now.toISOString()}::timestamptz`,
        ),
      )
      .returning();
    if (!confirmed) {
      const current = await loadExchange(tx, exchange.id);
      if (current?.status === "requested") {
        throw new DomainError("REQUEST_EXPIRED", "This request has expired.");
      }
      throw new DomainError(
        "STATE_CHANGED",
        `This request is already ${current?.status ?? "gone"}.`,
      );
    }

    // Layer 2: the exclusion constraint has the final word.
    try {
      await tx
        .update(calendarEntries)
        .set({ status: "confirmed" })
        .where(
          and(
            eq(calendarEntries.exchangeId, exchange.id),
            eq(calendarEntries.status, "tentative"),
          ),
        );
    } catch (error) {
      rethrowOverlap(error);
    }

    if (confirmed.kind === "points") {
      await holdPoints(tx, {
        userId: confirmed.requesterId,
        exchangeId: confirmed.id,
        amount: confirmed.pointsTotal,
      });
    }

    // Other open requests for these dates can't happen now: close them, in
    // id order so two acceptances never wait on each other in a circle.
    const { rows: overlapping } = await tx.execute<{ id: string }>(sql`
      select distinct e.id
      from exchanges e
      join calendar_entries theirs on theirs.exchange_id = e.id and theirs.status = 'tentative'
      join calendar_entries mine on mine.exchange_id = ${exchange.id}
        and mine.listing_id = theirs.listing_id
        and mine.period && theirs.period
      where e.status = 'requested' and e.id <> ${exchange.id}
      order by e.id
    `);
    const declinedOverlapping: string[] = [];
    for (const { id } of overlapping) {
      if (await closeRequest(tx, id, "declined", null, "dates_taken")) {
        declinedOverlapping.push(id);
      }
    }

    await afterTransition(
      tx,
      confirmed,
      "requested",
      "confirmed",
      input.hostId,
      null,
    );
    return { declinedOverlapping };
  });
}

export async function declineExchange(
  db: Database,
  input: { exchangeId: string; hostId: string; reason?: string },
): Promise<void> {
  await inTransaction(db, async (tx) => {
    const exchange = await loadExchange(tx, input.exchangeId);
    if (!exchange || exchange.hostId !== input.hostId) {
      throw new DomainError("NOT_FOUND", "Request not found.");
    }
    const closed = await closeRequest(
      tx,
      exchange.id,
      "declined",
      input.hostId,
      input.reason ?? null,
    );
    if (!closed) {
      throw new DomainError("STATE_CHANGED", "This request is no longer open.");
    }
  });
}

export async function withdrawExchange(
  db: Database,
  input: { exchangeId: string; requesterId: string },
): Promise<void> {
  await inTransaction(db, async (tx) => {
    const exchange = await loadExchange(tx, input.exchangeId);
    if (!exchange || exchange.requesterId !== input.requesterId) {
      throw new DomainError("NOT_FOUND", "Request not found.");
    }
    const closed = await closeRequest(
      tx,
      exchange.id,
      "withdrawn",
      input.requesterId,
      null,
    );
    if (!closed) {
      throw new DomainError("STATE_CHANGED", "This request is no longer open.");
    }
  });
}

// ── After confirmation ──────────────────────────────────────────────────

/**
 * Either member cancels a confirmed swap before anyone has checked in.
 * The dates open up again and held points go back to the guest.
 */
export async function cancelExchange(
  db: Database,
  input: {
    exchangeId: string;
    actorId: string;
    reason: string;
    today?: string;
  },
): Promise<{ pointsReleased: number }> {
  const today = input.today ?? toDateString(new Date());
  parseDate(today, "today");

  return inTransaction(db, async (tx) => {
    const exchange = await loadExchange(tx, input.exchangeId);
    if (
      !exchange ||
      (exchange.hostId !== input.actorId &&
        exchange.requesterId !== input.actorId)
    ) {
      throw new DomainError("NOT_FOUND", "Swap not found.");
    }

    const [cancelled] = await tx
      .update(exchanges)
      .set({
        status: "cancelled",
        cancelledBy: input.actorId,
        closeReason: input.reason,
      })
      .where(
        and(
          eq(exchanges.id, exchange.id),
          eq(exchanges.status, "confirmed"),
          sql`not exists (
            select 1 from calendar_entries
            where exchange_id = ${exchange.id} and check_in <= ${today}::date
          )`,
        ),
      )
      .returning();
    if (!cancelled) {
      const current = await loadExchange(tx, exchange.id);
      if (current?.status === "confirmed") {
        throw new DomainError(
          "STAY_STARTED",
          "The stay has started. Contact support to change it.",
        );
      }
      throw new DomainError(
        "STATE_CHANGED",
        `This swap is already ${current?.status ?? "gone"}.`,
      );
    }

    await tx
      .update(calendarEntries)
      .set({ status: "cancelled" })
      .where(eq(calendarEntries.exchangeId, exchange.id));
    const pointsReleased = await releaseHold(tx, exchange.id);
    await afterTransition(
      tx,
      cancelled,
      "confirmed",
      "cancelled",
      input.actorId,
      input.reason,
    );
    return { pointsReleased };
  });
}

// ── Jobs ────────────────────────────────────────────────────────────────

/** Closes requests nobody answered. Run every few minutes. */
export async function expireRequests(
  db: Database,
  now: Date = new Date(),
  batch = 200,
): Promise<number> {
  return inTransaction(db, async (tx) => {
    // SKIP LOCKED: a request a host is accepting right now is left alone.
    const { rows } = await tx.execute<{ id: string }>(sql`
      select id from exchanges
      where status = 'requested' and expires_at <= ${now.toISOString()}::timestamptz
      order by id
      limit ${batch}
      for update skip locked
    `);
    let expired = 0;
    for (const { id } of rows) {
      if (await closeRequest(tx, id, "expired", null, "no_answer")) expired++;
    }
    return expired;
  });
}

/** Pays hosts for points stays that started. Run daily; safe to rerun. */
export async function captureStartedStays(
  db: Database,
  today: string = toDateString(new Date()),
): Promise<number> {
  parseDate(today, "today");
  const { rows } = await db.execute<{ id: string; host_id: string }>(sql`
    select e.id, e.host_id from exchanges e
    join points_holds h on h.exchange_id = e.id and h.status = 'held'
    where e.status = 'confirmed' and e.kind = 'points'
      and exists (
        select 1 from calendar_entries c
        where c.exchange_id = e.id and c.check_in <= ${today}::date and c.status = 'confirmed'
      )
  `);
  let captured = 0;
  for (const row of rows) {
    const amount = await inTransaction(db, (tx) =>
      captureHold(tx, {
        exchangeId: row.id,
        hostId: row.host_id,
        description: "Stay",
      }),
    );
    if (amount > 0) captured++;
  }
  return captured;
}

/** Marks swaps whose last check-out has passed as completed. Run daily. */
export async function completeFinishedExchanges(
  db: Database,
  today: string = toDateString(new Date()),
): Promise<number> {
  parseDate(today, "today");
  await captureStartedStays(db, today);
  return inTransaction(db, async (tx) => {
    const done = await tx
      .update(exchanges)
      .set({ status: "completed", completedAt: sql`now()` })
      .where(
        and(
          eq(exchanges.status, "confirmed"),
          sql`not exists (
            select 1 from calendar_entries
            where exchange_id = ${exchanges.id} and check_out > ${today}::date
          )`,
        ),
      )
      .returning();
    for (const exchange of done) {
      await afterTransition(tx, exchange, "confirmed", "completed", null, null);
    }
    return done.length;
  });
}

// ── Reading ─────────────────────────────────────────────────────────────

export type ContactDetails = {
  /** The other member's phone, if they gave one. */
  phone: string | null;
  /** Addresses of the homes the viewer will stay in. */
  addresses: {
    listingId: string;
    title: string;
    streetAddress: string | null;
  }[];
};

/**
 * Phone numbers and exact addresses, only for the two members of a
 * confirmed or completed exchange.
 */
export async function getContactDetails(
  db: Database,
  input: { exchangeId: string; viewerId: string },
): Promise<ContactDetails> {
  const exchange = await loadExchange(db, input.exchangeId);
  if (
    !exchange ||
    (exchange.hostId !== input.viewerId &&
      exchange.requesterId !== input.viewerId)
  ) {
    throw new DomainError("NOT_FOUND", "Swap not found.");
  }
  if (!contactDetailsAllowed(exchange.status)) {
    throw new DomainError(
      "CONTACT_LOCKED",
      "Contact details appear once the swap is confirmed.",
    );
  }

  const viewerIsGuest = exchange.requesterId === input.viewerId;
  const otherId = viewerIsGuest ? exchange.hostId : exchange.requesterId;
  // The viewer stays at the host's home, or (reciprocal) the host stays
  // at the requester's home.
  const staysAt = viewerIsGuest
    ? [exchange.hostListingId]
    : exchange.requesterListingId
      ? [exchange.requesterListingId]
      : [];

  const { rows } = await db.execute<{ phone: string | null }>(
    sql`select phone from user_private where user_id = ${otherId}`,
  );
  const homes = staysAt.length
    ? await db
        .select({
          listingId: listings.id,
          title: listings.title,
          streetAddress: listings.streetAddress,
        })
        .from(listings)
        .where(inArray(listings.id, staysAt))
    : [];

  return { phone: rows[0]?.phone ?? null, addresses: homes };
}

/** Blocks a member: no new requests or messages either way. */
export async function blockMember(
  db: Database,
  input: { blockerId: string; blockedId: string },
): Promise<void> {
  if (input.blockerId === input.blockedId) {
    throw new DomainError("INVALID", "You can't block yourself.");
  }
  await db.execute(sql`
    insert into user_blocks (blocker_id, blocked_id)
    values (${input.blockerId}, ${input.blockedId})
    on conflict do nothing
  `);
}
