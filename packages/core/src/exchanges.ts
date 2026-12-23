import {
  calendarEntries,
  conversations,
  exchangeEvents,
  exchangeOffers,
  exchanges,
  listings,
  type Database,
} from "@swapyx/db";
import { stayPoints, swapPoints } from "@swapyx/validation";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { isAvailable, lockListings, rethrowOverlap } from "./calendar";
import {
  missingFor,
  nightsPaid,
  otherAgreed,
  PAY_WITHIN_MS,
  returnBoughtPoints,
} from "./bookings";
import { redactContactInfo } from "./contact-filter";
import { formatRange, nightsBetween, parseDate, toDateString } from "./dates";
import { DomainError } from "./errors";
import { membershipLevel, requireMembership } from "./membership";
import {
  appendMessage,
  contactDetailsAllowed,
  createConversation,
  postSystemMessage,
} from "./messaging";
import { enqueue, type OutboxTopic } from "./outbox";
import { captureHold, getBalance, holdPoints, releaseHold } from "./points";
import { requireVerifiedGuest, shortestStay } from "./swap-rules";
import { inTransaction, PG, pgCode, pgConstraint, type Tx } from "./tx";

/**
 * The exchange lifecycle.
 *
 *   requested ──accept──▶ confirmed ──(last check-out)──▶ completed
 *       │                     │
 *       ├─suggest other dates (either; stays requested)
 *       ├─decline  (host)     └─cancel (either, before the first check-in)
 *       ├─withdraw (requester)
 *       └─expire   (no answer in time, or the dates were taken)
 *
 * The dates on the table are the newest row of exchange_offers. Whoever did
 * not put them there can accept them, and that confirms the swap: the other
 * member agreed by offering them. The tentative calendar entries always hold
 * those dates, so the rules about overlapping stays see what may happen.
 *
 * A guest short of points can still ask, if points are for sale. The host's
 * yes then waits (hostAcceptedOffer) for the guest to buy what is missing,
 * and the payment confirms the stay.
 *
 * In a swap whoever gets the better stay pays the difference in points,
 * unless the offer waives it. That can be the host. A host short of points
 * buys them before accepting, and the payment is their yes.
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

async function lockExchange(tx: Tx, exchangeId: string) {
  await tx.execute(
    sql`select 1 from exchanges where id = ${exchangeId} for update`,
  );
}

async function conversationIdFor(tx: Tx, exchangeId: string) {
  const [row] = await tx
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.exchangeId, exchangeId));
  return row?.id;
}

/** Has either of them blocked the other? */
async function isBlocked(tx: Tx, a: string, b: string): Promise<boolean> {
  const { rows } = await tx.execute<{ blocked: boolean }>(sql`
    select exists (
      select 1 from user_blocks
      where (blocker_id = ${a} and blocked_id = ${b})
         or (blocker_id = ${b} and blocked_id = ${a})
    ) as blocked
  `);
  return Boolean(rows[0]?.blocked);
}

/** An answer is due 72 hours from now, or at check-in if that is sooner. */
function answerDue(now: Date, ...checkIns: string[]): Date {
  return new Date(
    Math.min(
      now.getTime() + REQUEST_TTL_MS,
      ...checkIns.map((date) => parseDate(date, "checkIn")),
    ),
  );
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
      : reason === "not_paid"
        ? "The guest didn't pay in time, so this request was closed."
        : SYSTEM_TEXT[to];
  if (conversationId && text) {
    await postSystemMessage(tx, conversationId, text, actorId);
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
 * dates. Returns false if it was no longer open.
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
    .where(eq(calendarEntries.exchangeId, exchangeId));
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
  /** Reciprocal only: whoever gets the better stay pays the difference. */
  settleDifference?: boolean;
  message: string;
  /** Points are for sale, so the guest may ask with too few. */
  mayBuyPoints?: boolean;
  membershipRequired?: boolean;
  now?: Date;
};

/** Early answer for a guest: enough points, or allowed to buy the rest. */
async function checkPoints(
  tx: Tx,
  guestId: string,
  total: number,
  nights: number,
  mayBuy = false,
) {
  if (mayBuy) {
    await missingFor(tx, guestId, total, nights);
    return;
  }
  const { available } = await getBalance(tx, guestId);
  if (available < total) {
    throw new DomainError(
      "INSUFFICIENT_POINTS",
      `This stay costs ${total} points and you have ${available}.`,
    );
  }
}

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
    if (input.membershipRequired) {
      await requireMembership(tx, input.requesterId, "trial", now);
    }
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
    const minNights = await shortestStay(tx, listing);
    if (nights < minNights || nights > listing.maxNights) {
      throw new DomainError(
        "INVALID",
        `This home takes stays of ${minNights} to ${listing.maxNights} nights.`,
      );
    }

    if (await isBlocked(tx, input.requesterId, listing.ownerId)) {
      throw new DomainError("BLOCKED", "You can't send this member a request.");
    }
    await requireVerifiedGuest(tx, {
      hostId: listing.ownerId,
      guestId: input.requesterId,
    });

    let pointsTotal = 0;
    let pointsFee = 0;
    let pointsFromHost = false;
    let requesterHomePoints: number | null = null;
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
      ({ total: pointsTotal, fee: pointsFee } = stayPoints(
        listing.pointsPerNight,
        nights,
      ));
      await checkPoints(
        tx,
        input.requesterId,
        pointsTotal,
        nights,
        input.mayBuyPoints,
      );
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
      requesterHomePoints = own.pointsPerNight;
      if (input.settleDifference) {
        const price = swapPoints(
          { perNight: listing.pointsPerNight, nights },
          { perNight: own.pointsPerNight, nights: hostNights },
        );
        ({
          total: pointsTotal,
          fee: pointsFee,
          fromHost: pointsFromHost,
        } = price);
        if (pointsTotal > 0 && !pointsFromHost) {
          await checkPoints(
            tx,
            input.requesterId,
            pointsTotal,
            nightsPaid(pointsTotal - pointsFee, listing.pointsPerNight),
            input.mayBuyPoints,
          );
        }
      }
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

    const expiresAt = answerDue(now, input.checkIn);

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
          pointsFee,
          pointsFromHost,
          hostHomePoints: listing.pointsPerNight,
          requesterHomePoints,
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

    await tx.insert(exchangeOffers).values({
      exchangeId: exchange.id,
      number: 1,
      proposerId: input.requesterId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      hostCheckIn: hostStay?.checkIn ?? null,
      hostCheckOut: hostStay?.checkOut ?? null,
      pointsTotal,
      pointsFee,
      pointsFromHost,
    });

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

/** The dates on the table. Lock the exchange row first to act on them. */
async function currentOffer(tx: Tx, exchangeId: string) {
  const [offer] = await tx
    .select()
    .from(exchangeOffers)
    .where(eq(exchangeOffers.exchangeId, exchangeId))
    .orderBy(desc(exchangeOffers.number))
    .limit(1);
  if (!offer) throw new Error(`Exchange ${exchangeId} has no offer.`);
  return offer;
}

const DATES_CHANGED = "The dates have changed. Look at the new ones first.";

/**
 * Agrees to the dates on the table and confirms the swap. The host accepts
 * a request; either member accepts dates the other one suggested.
 * offerNumber is the offer the member was looking at: if another has
 * replaced it since, nothing is confirmed.
 */
export function acceptExchange(
  db: Database,
  input: AcceptInput,
): Promise<Accepted> {
  return inTransaction(db, (tx) => acceptExchangeIn(tx, input));
}

export type AcceptInput = {
  exchangeId: string;
  memberId: string;
  offerNumber?: number;
  /** Points are for sale, so a guest without enough gets time to buy. */
  mayBuyPoints?: boolean;
  /** Both need a paid membership; the guest gets time to pay for theirs. */
  membershipRequired?: boolean;
  now?: Date;
};
export type Accepted = {
  declinedOverlapping: string[];
  /** The host agreed, and the guest now has to buy points. */
  awaitingPayment: boolean;
};

/** acceptExchange inside a transaction that does more, such as a payment. */
export async function acceptExchangeIn(
  tx: Tx,
  input: AcceptInput,
): Promise<Accepted> {
  const now = input.now ?? new Date();
  let exchange = await loadExchange(tx, input.exchangeId);
  if (
    !exchange ||
    (exchange.hostId !== input.memberId &&
      exchange.requesterId !== input.memberId)
  ) {
    throw new DomainError("NOT_FOUND", "Request not found.");
  }

  // Layer 1: one calendar change per listing at a time.
  await lockListings(
    tx,
    [exchange.hostListingId, exchange.requesterListingId].filter(
      (id): id is string => id !== null,
    ),
  );

  // From here on nobody can suggest other dates or close the request.
  await lockExchange(tx, exchange.id);
  exchange = (await loadExchange(tx, exchange.id))!;
  const offer = await currentOffer(tx, exchange.id);
  if (input.offerNumber !== undefined && input.offerNumber !== offer.number) {
    throw new DomainError("STATE_CHANGED", DATES_CHANGED);
  }

  const open = exchange.status === "requested" && exchange.expiresAt > now;
  if (input.membershipRequired && open) {
    await requireMembership(tx, input.memberId, "full", now);
  }
  if (
    open &&
    input.memberId === exchange.hostId &&
    offer.proposerId === exchange.requesterId
  ) {
    const needsPoints =
      Boolean(input.mayBuyPoints) &&
      !offer.pointsFromHost &&
      (await getBalance(tx, exchange.requesterId)).available <
        offer.pointsTotal;
    const needsMembership =
      Boolean(input.membershipRequired) &&
      (await membershipLevel(tx, exchange.requesterId, now)) !== "full";
    if (needsPoints || needsMembership) {
      await waitForPayment(tx, exchange, offer, now, needsMembership);
      return { declinedOverlapping: [], awaitingPayment: true };
    }
  }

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

  if (!otherAgreed(exchange, offer, input.memberId)) {
    throw new DomainError(
      "FORBIDDEN",
      "These are your dates, so the other member has to accept them.",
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

  if (confirmed.pointsTotal > 0) {
    await holdPoints(tx, {
      userId: confirmed.pointsFromHost
        ? confirmed.hostId
        : confirmed.requesterId,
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
    input.memberId,
    null,
  );
  return { declinedOverlapping, awaitingPayment: false };
}

/** The host says yes to a guest who has to pay for something first. */
async function waitForPayment(
  tx: Tx,
  exchange: Exchange,
  offer: typeof exchangeOffers.$inferSelect,
  now: Date,
  needsMembership: boolean,
) {
  if (exchange.hostAcceptedOffer === offer.number) {
    throw new DomainError(
      "STATE_CHANGED",
      "You already accepted. The guest has to pay now.",
    );
  }
  if (
    !(await isAvailable(
      tx,
      exchange.hostListingId,
      offer.checkIn,
      offer.checkOut,
    )) ||
    (exchange.requesterListingId &&
      !(await isAvailable(
        tx,
        exchange.requesterListingId,
        offer.hostCheckIn!,
        offer.hostCheckOut!,
      )))
  ) {
    throw new DomainError("DATES_UNAVAILABLE", "Those dates are taken.");
  }
  // Nobody else can take the dates while the guest pays.
  try {
    await tx
      .update(calendarEntries)
      .set({ status: "confirmed" })
      .where(eq(calendarEntries.exchangeId, exchange.id));
  } catch (error) {
    rethrowOverlap(error);
  }
  await tx
    .update(exchanges)
    .set({
      hostAcceptedOffer: offer.number,
      expiresAt: new Date(
        Math.min(
          now.getTime() + PAY_WITHIN_MS,
          parseDate(offer.checkIn, "checkIn"),
          offer.hostCheckIn
            ? parseDate(offer.hostCheckIn, "checkIn")
            : Infinity,
        ),
      ),
    })
    .where(eq(exchanges.id, exchange.id));
  const conversationId = await conversationIdFor(tx, exchange.id);
  if (conversationId) {
    await postSystemMessage(
      tx,
      conversationId,
      "The host said yes. The dates are kept for up to 24 hours, and the stay is confirmed once the guest has paid what is missing.",
      exchange.hostId,
    );
  }
  await enqueue(tx, "exchange.awaiting_payment", {
    exchangeId: exchange.id,
    requesterId: exchange.requesterId,
    hostId: exchange.hostId,
    actorId: exchange.hostId,
    offerNumber: offer.number,
    needsMembership,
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

// ── Other dates ─────────────────────────────────────────────────────────

/** Enough to settle on dates, few enough to stop someone being pestered. */
const MAX_OFFERS = 30;

export type DatesInput = {
  exchangeId: string;
  memberId: string;
  /** The offer the member was looking at when they wrote this one. */
  offerNumber: number;
  /** The requester's stay at the host's home. */
  checkIn: string;
  checkOut: string;
  /** Reciprocal only: the host's stay at the requester's home. */
  hostCheckIn?: string;
  hostCheckOut?: string;
  /** Reciprocal only: true to settle the difference in points, false to
   *  waive it. Left out, it stays as it is now. */
  settleDifference?: boolean;
  /** A few words with it, shown in the conversation. */
  note?: string;
  /** Points are for sale, so the guest may suggest more than they have. */
  mayBuyPoints?: boolean;
  membershipRequired?: boolean;
  now?: Date;
};

/** What the thread says about a new offer. */
function offerText(
  name: string,
  offer: {
    newDates: boolean;
    dates: string;
    /** Whether the points now count; null when that didn't change. */
    points: boolean | null;
  },
): string {
  const parts = [
    offer.newDates && `other dates: ${offer.dates}`,
    offer.points === true && "settling the difference in points",
    offer.points === false && "a straight swap, without points",
  ].filter(Boolean);
  return `${name} suggested ${parts.join(", and ")}.`;
}

/**
 * Puts other dates on the table while the request is open. Either member
 * can, also to correct their own. The other one then has 72 hours to
 * accept, answer with other dates, or say no.
 */
export async function proposeDates(
  db: Database,
  input: DatesInput,
): Promise<{ offerNumber: number; pointsTotal: number }> {
  const now = input.now ?? new Date();
  const nights = nightsBetween(input.checkIn, input.checkOut);
  const note = input.note?.trim() ?? "";
  if (note.length > 4000) {
    throw new DomainError(
      "INVALID",
      "A message can be at most 4000 characters.",
    );
  }

  return inTransaction(db, async (tx) => {
    await lockExchange(tx, input.exchangeId);
    const exchange = await loadExchange(tx, input.exchangeId);
    if (
      !exchange ||
      (exchange.hostId !== input.memberId &&
        exchange.requesterId !== input.memberId)
    ) {
      throw new DomainError("NOT_FOUND", "Request not found.");
    }
    if (exchange.status !== "requested") {
      throw new DomainError(
        "STATE_CHANGED",
        `This request is already ${exchange.status}.`,
      );
    }
    if (exchange.expiresAt <= now) {
      throw new DomainError("REQUEST_EXPIRED", "This request has expired.");
    }
    const current = await currentOffer(tx, exchange.id);
    if (current.number !== input.offerNumber) {
      throw new DomainError("STATE_CHANGED", DATES_CHANGED);
    }
    if (current.number >= MAX_OFFERS) {
      throw new DomainError(
        "INVALID",
        "You've both suggested many dates here. Accept these or close the request.",
      );
    }
    // Suggesting dates is the host's yes to them.
    if (input.membershipRequired && input.memberId === exchange.hostId) {
      await requireMembership(tx, input.memberId, "full", now);
    }
    if (await isBlocked(tx, exchange.requesterId, exchange.hostId)) {
      throw new DomainError(
        "BLOCKED",
        "You can't suggest dates to this member any more.",
      );
    }

    const stays = [
      {
        listingId: exchange.hostListingId,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        nights,
      },
    ];
    if (exchange.requesterListingId) {
      const checkIn = input.hostCheckIn ?? input.checkIn;
      const checkOut = input.hostCheckOut ?? input.checkOut;
      stays.push({
        listingId: exchange.requesterListingId,
        checkIn,
        checkOut,
        nights: nightsBetween(checkIn, checkOut),
      });
    } else if (input.hostCheckIn || input.hostCheckOut) {
      throw new DomainError("INVALID", "A points stay has no second home.");
    }
    const [guestStay, hostStay] = stays;

    const settle = input.settleDifference ?? current.pointsTotal > 0;
    const sameDates =
      current.checkIn === input.checkIn &&
      current.checkOut === input.checkOut &&
      current.hostCheckIn === (hostStay?.checkIn ?? null) &&
      current.hostCheckOut === (hostStay?.checkOut ?? null);
    if (sameDates && (!hostStay || settle === current.pointsTotal > 0)) {
      throw new DomainError(
        "INVALID",
        hostStay
          ? "That is the offer you have now."
          : "Those are the dates you have now.",
      );
    }

    // Dates kept while the guest was to pay are free again.
    if (exchange.hostAcceptedOffer === current.number) {
      await tx
        .update(calendarEntries)
        .set({ status: "tentative" })
        .where(eq(calendarEntries.exchangeId, exchange.id));
    }

    const homePoints: number[] = [];
    for (const stay of stays) {
      if (
        parseDate(stay.checkIn, "checkIn") < parseDate(toDateString(now), "now")
      ) {
        throw new DomainError("INVALID", "Check-in can't be in the past.");
      }
      const [home] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, stay.listingId));
      if (!home) throw new Error("The home of an exchange is missing.");
      homePoints.push(home.pointsPerNight);
      // Owners may offer their own home for less than they usually accept.
      const minNights =
        home.ownerId === input.memberId
          ? home.minNights
          : await shortestStay(tx, home);
      if (stay.nights < minNights || stay.nights > home.maxNights) {
        throw new DomainError(
          "INVALID",
          `The home in ${home.city} takes stays of ${minNights} to ${home.maxNights} nights.`,
        );
      }
      // As with a request: the real guarantee comes at acceptance.
      if (
        !(await isAvailable(tx, stay.listingId, stay.checkIn, stay.checkOut))
      ) {
        throw new DomainError(
          "DATES_UNAVAILABLE",
          `The home in ${home.city} is taken on some of those dates.`,
        );
      }
    }

    // The price per night stays what it was when the request was made.
    const guestHomePoints = exchange.hostHomePoints ?? homePoints[0]!;
    let price: { total: number; fee: number; fromHost: boolean };
    let paidNights = nights;
    if (hostStay) {
      const own = exchange.requesterHomePoints ?? homePoints[1]!;
      price = settle
        ? swapPoints(
            { perNight: guestHomePoints, nights },
            { perNight: own, nights: hostStay.nights },
          )
        : { total: 0, fee: 0, fromHost: false };
      paidNights = nightsPaid(
        price.total - price.fee,
        price.fromHost ? own : guestHomePoints,
      );
    } else {
      const perNight =
        (current.pointsTotal - current.pointsFee) /
        nightsBetween(current.checkIn, current.checkOut);
      const stay = stayPoints(perNight, nights);
      // Requests made before there was a service fee stay without one.
      const fee = current.pointsFee > 0 ? stay.fee : 0;
      price = { total: stay.hostEarns + fee, fee, fromHost: false };
    }
    const pointsTotal = price.total;
    const pointsFee = price.fee;
    const pointsFromHost = price.fromHost;
    const memberPays =
      input.memberId ===
      (pointsFromHost ? exchange.hostId : exchange.requesterId);
    if (pointsTotal > 0 && memberPays) {
      await checkPoints(
        tx,
        input.memberId,
        pointsTotal,
        paidNights,
        // The guest buys once the host agrees. A host's offer is their yes,
        // so the guest's answer confirms it and the points must be there.
        input.mayBuyPoints && !pointsFromHost,
      );
    }

    const number = current.number + 1;
    await tx.insert(exchangeOffers).values({
      exchangeId: exchange.id,
      number,
      proposerId: input.memberId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      hostCheckIn: hostStay?.checkIn ?? null,
      hostCheckOut: hostStay?.checkOut ?? null,
      pointsTotal,
      pointsFee,
      pointsFromHost,
    });
    for (const stay of stays) {
      await tx
        .update(calendarEntries)
        .set({ checkIn: stay.checkIn, checkOut: stay.checkOut })
        .where(
          and(
            eq(calendarEntries.exchangeId, exchange.id),
            eq(calendarEntries.listingId, stay.listingId),
            eq(calendarEntries.status, "tentative"),
          ),
        );
    }

    // A new 72 hours only when it becomes the other member's turn, so that
    // changing your own dates again and again can't keep a request open.
    const due = answerDue(now, input.checkIn);
    const turnChanges =
      current.proposerId !== input.memberId ||
      exchange.hostAcceptedOffer === current.number;
    await tx
      .update(exchanges)
      .set({
        offerNumber: number,
        pointsTotal,
        pointsFee,
        pointsFromHost,
        expiresAt:
          turnChanges || due < exchange.expiresAt ? due : exchange.expiresAt,
      })
      .where(eq(exchanges.id, exchange.id));

    const conversationId = await conversationIdFor(tx, exchange.id);
    if (conversationId) {
      const { rows } = await tx.execute<{ name: string | null }>(
        sql`select display_name as name from user_profiles where user_id = ${input.memberId}`,
      );
      await postSystemMessage(
        tx,
        conversationId,
        offerText(rows[0]?.name || "A member", {
          newDates: !sameDates,
          dates: formatRange(guestStay!.checkIn, guestStay!.checkOut),
          points:
            hostStay && settle !== current.pointsTotal > 0 ? settle : null,
        }),
        input.memberId,
      );
      if (note) {
        const filtered = redactContactInfo(note);
        await appendMessage(tx, {
          conversationId,
          senderId: input.memberId,
          kind: "text",
          body: filtered.text,
          redacted: filtered.redacted,
          clientId: `offer:${exchange.id}:${number}`,
        });
      }
    }
    await enqueue(tx, "exchange.dates_proposed", {
      exchangeId: exchange.id,
      requesterId: exchange.requesterId,
      hostId: exchange.hostId,
      actorId: input.memberId,
      offerNumber: number,
    });
    return { offerNumber: number, pointsTotal };
  });
}

// ── After confirmation ──────────────────────────────────────────────────

type CancelInput = {
  exchangeId: string;
  actorId: string;
  reason: string;
  today?: string;
};

/**
 * Either member cancels a confirmed swap before anyone has checked in.
 * The dates open up again and held points go back to the guest; the part
 * they bought for this stay goes back as money.
 */
export function cancelExchange(
  db: Database,
  input: CancelInput,
): Promise<{ pointsReleased: number; pointsRefunded: number }> {
  return inTransaction(db, (tx) => cancelExchangeIn(tx, input));
}

/** cancelExchange as a part of a larger transaction. */
export async function cancelExchangeIn(
  tx: Tx,
  input: CancelInput,
): Promise<{ pointsReleased: number; pointsRefunded: number }> {
  const today = input.today ?? toDateString(new Date());
  parseDate(today, "today");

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
  const released = await releaseHold(tx, exchange.id);
  const pointsRefunded = await returnBoughtPoints(tx, exchange.id);
  const pointsReleased = released - pointsRefunded;
  await afterTransition(
    tx,
    cancelled,
    "confirmed",
    "cancelled",
    input.actorId,
    input.reason,
  );
  return { pointsReleased, pointsRefunded };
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
    const { rows } = await tx.execute<{ id: string; reason: string }>(sql`
      select id, case when host_accepted_offer = offer_number
                      then 'not_paid' else 'no_answer' end as reason
      from exchanges
      where status = 'requested' and expires_at <= ${now.toISOString()}::timestamptz
      order by id
      limit ${batch}
      for update skip locked
    `);
    let expired = 0;
    for (const { id, reason } of rows) {
      if (await closeRequest(tx, id, "expired", null, reason)) expired++;
    }
    return expired;
  });
}

/**
 * Moves the points of stays that started: to the host for a points stay,
 * and in a swap to whoever gets the lesser stay, once the first of the two
 * begins. Run daily; safe to rerun.
 */
export async function captureStartedStays(
  db: Database,
  today: string = toDateString(new Date()),
): Promise<number> {
  parseDate(today, "today");
  const { rows } = await db.execute<{
    id: string;
    receiver_id: string;
    points_fee: number;
    kind: Exchange["kind"];
  }>(sql`
    select e.id, e.points_fee, e.kind,
           case when e.points_from_host then e.requester_id
                else e.host_id end as receiver_id
    from exchanges e
    join points_holds h on h.exchange_id = e.id and h.status = 'held'
    where e.status = 'confirmed'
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
        receiverId: row.receiver_id,
        fee: row.points_fee,
        description: row.kind === "points" ? "Stay" : "Swap difference",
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
