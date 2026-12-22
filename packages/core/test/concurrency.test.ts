import { calendarEntries, exchanges, messages, pointsHolds } from "@swapyx/db";
import { and, eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  acceptExchange,
  auditPoints,
  blockDates,
  cancelExchange,
  getBalance,
  processOutbox,
  requestExchange,
  sendMessage,
  withdrawExchange,
} from "../src";
import {
  createListing,
  createUser,
  day,
  db,
  NOTE,
  NOW,
  settle,
} from "./helpers";

/**
 * Races, run for real: many connections hit Postgres at the same moment.
 * Each test repeats its race so a lucky ordering can't hide a bug.
 */

const ROUNDS = 5;

const ask = (
  requesterId: string,
  hostListingId: string,
  from: number,
  to: number,
) =>
  requestExchange(db, {
    requesterId,
    hostListingId,
    kind: "points",
    checkIn: day(from),
    checkOut: day(to),
    message: NOTE,
    now: NOW,
  });

async function noOverlaps(listingId: string) {
  const { rows } = await db.execute<{ n: number }>(sql`
    select count(*)::int as n
    from calendar_entries a join calendar_entries b
      on a.listing_id = b.listing_id and a.id < b.id and a.period && b.period
    where a.listing_id = ${listingId} and a.status = 'confirmed' and b.status = 'confirmed'
  `);
  return rows[0]!.n === 0;
}

describe("races", () => {
  it("ten hosts' clicks on overlapping requests confirm exactly one", async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const host = await createUser("Host");
      const listing = await createListing(host.id);
      const requests = [];
      for (let i = 0; i < 10; i++) {
        const guest = await createUser(`Guest ${i}`, 5000);
        // All overlap with each other, by different amounts.
        requests.push(await ask(guest.id, listing.id, 30 + i, 44 + i));
      }

      const result = await settle(
        requests.map((r) =>
          acceptExchange(db, {
            exchangeId: r.exchangeId,
            memberId: host.id,
            now: NOW,
          }),
        ),
      );
      expect(result.ok).toHaveLength(1);
      for (const code of result.codes) {
        expect(["STATE_CHANGED", "DATES_UNAVAILABLE"]).toContain(code);
      }

      const confirmed = await db
        .select()
        .from(exchanges)
        .where(
          and(
            eq(exchanges.hostListingId, listing.id),
            eq(exchanges.status, "confirmed"),
          ),
        );
      expect(confirmed).toHaveLength(1);
      expect(await noOverlaps(listing.id)).toBe(true);
      // Only the winner's points are held; everyone else is untouched.
      const holds = await db
        .select()
        .from(pointsHolds)
        .where(eq(pointsHolds.exchangeId, confirmed[0]!.id));
      expect(holds).toHaveLength(1);
    }
    expect(await auditPoints(db)).toEqual([]);
  });

  it("a double-clicked accept holds the points once", async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const host = await createUser("Host");
      const guest = await createUser("Guest", 1000);
      const listing = await createListing(host.id);
      const { exchangeId } = await ask(guest.id, listing.id, 30, 44);

      const result = await settle(
        Array.from({ length: 8 }, () =>
          acceptExchange(db, { exchangeId, memberId: host.id, now: NOW }),
        ),
      );
      expect(result.ok).toHaveLength(1);
      expect(new Set(result.codes)).toEqual(new Set(["STATE_CHANGED"]));
      expect(await getBalance(db, guest.id)).toEqual({
        available: 230,
        held: 770,
      });
    }
  });

  it("a guest can't spend the same points twice at two homes at once", async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const guest = await createUser("Guest", 1000); // enough for one 770 stay
      const asks = [];
      for (let i = 0; i < 4; i++) {
        const host = await createUser(`Host ${i}`);
        const listing = await createListing(host.id);
        asks.push({ host, request: await ask(guest.id, listing.id, 30, 44) });
      }

      const result = await settle(
        asks.map(({ host, request }) =>
          acceptExchange(db, {
            exchangeId: request.exchangeId,
            memberId: host.id,
            now: NOW,
          }),
        ),
      );
      expect(result.ok).toHaveLength(1);
      expect(new Set(result.codes)).toEqual(new Set(["INSUFFICIENT_POINTS"]));
      expect(await getBalance(db, guest.id)).toEqual({
        available: 230,
        held: 770,
      });
    }
    expect(await auditPoints(db)).toEqual([]);
  });

  it("accept and withdraw at the same moment: one wins, and the state is whole", async () => {
    const outcomes = new Set<string>();
    for (let round = 0; round < ROUNDS * 2; round++) {
      const host = await createUser("Host");
      const guest = await createUser("Guest", 1000);
      const listing = await createListing(host.id);
      const { exchangeId } = await ask(guest.id, listing.id, 30, 44);

      const [accept, withdraw] = await Promise.allSettled([
        acceptExchange(db, { exchangeId, memberId: host.id, now: NOW }),
        withdrawExchange(db, { exchangeId, requesterId: guest.id }),
      ]);
      expect([accept.status, withdraw.status].sort()).toEqual([
        "fulfilled",
        "rejected",
      ]);

      const [row] = await db
        .select()
        .from(exchanges)
        .where(eq(exchanges.id, exchangeId));
      const entries = await db
        .select()
        .from(calendarEntries)
        .where(eq(calendarEntries.exchangeId, exchangeId));
      const balance = await getBalance(db, guest.id);
      outcomes.add(row!.status);
      if (row!.status === "confirmed") {
        expect(entries[0]!.status).toBe("confirmed");
        expect(balance).toEqual({ available: 230, held: 770 });
      } else {
        expect(row!.status).toBe("withdrawn");
        expect(entries[0]!.status).toBe("cancelled");
        expect(balance).toEqual({ available: 1000, held: 0 });
      }
    }
    // Not required, but shows both orderings really happened.
    console.info("accept vs withdraw outcomes:", [...outcomes]);
  });

  it("a host blocking dates while accepting a stay on them: never both", async () => {
    for (let round = 0; round < ROUNDS * 2; round++) {
      const host = await createUser("Host");
      const guest = await createUser("Guest", 1000);
      const listing = await createListing(host.id);
      const { exchangeId } = await ask(guest.id, listing.id, 30, 44);

      const result = await settle<unknown>([
        acceptExchange(db, { exchangeId, memberId: host.id, now: NOW }),
        blockDates(db, {
          ownerId: host.id,
          listingId: listing.id,
          checkIn: day(35),
          checkOut: day(36),
        }),
      ]);
      expect(result.ok).toHaveLength(1);
      expect(result.codes).toEqual(["DATES_UNAVAILABLE"]);
      expect(await noOverlaps(listing.id)).toBe(true);
    }
  });

  it("cancel twice at once (both members) releases the points once", async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const host = await createUser("Host");
      const guest = await createUser("Guest", 1000);
      const listing = await createListing(host.id);
      const { exchangeId } = await ask(guest.id, listing.id, 30, 44);
      await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });

      const result = await settle([
        cancelExchange(db, {
          exchangeId,
          actorId: host.id,
          reason: "a",
          today: day(1),
        }),
        cancelExchange(db, {
          exchangeId,
          actorId: guest.id,
          reason: "b",
          today: day(1),
        }),
      ]);
      expect(result.ok).toHaveLength(1);
      expect(result.codes).toEqual(["STATE_CHANGED"]);
      expect(await getBalance(db, guest.id)).toEqual({
        available: 1000,
        held: 0,
      });
    }
  });

  it("a message resent from three devices at once is stored once", async () => {
    const host = await createUser("Host");
    const guest = await createUser("Guest", 1000);
    const listing = await createListing(host.id);
    const { conversationId } = await ask(guest.id, listing.id, 30, 44);

    const send = () =>
      sendMessage(db, {
        conversationId,
        senderId: guest.id,
        clientId: "same-client-id-1",
        body: "Hi!",
      });
    const result = await settle([send(), send(), send()]);
    expect(result.ok).toHaveLength(3);
    expect(result.ok.filter((r) => !r.value.duplicate)).toHaveLength(1);
    const stored = await db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversationId),
          eq(messages.body, "Hi!"),
        ),
      );
    expect(stored).toHaveLength(1);
  });

  it("messages sent at once by both members get one shared order", async () => {
    const host = await createUser("Host");
    const guest = await createUser("Guest", 1000);
    const listing = await createListing(host.id);
    const { conversationId } = await ask(guest.id, listing.id, 30, 44);

    await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        sendMessage(db, {
          conversationId,
          senderId: i % 2 ? host.id : guest.id,
          clientId: `burst-${conversationId}-${i}`,
          body: `burst ${i}`,
        }),
      ),
    );
    const { rows } = await db.execute<{ seq: string; last: string }>(sql`
      select m.seq, c.last_message_seq as last from messages m
      join conversations c on c.id = m.conversation_id
      where m.conversation_id = ${conversationId} order by m.seq
    `);
    expect(rows).toHaveLength(31);
    expect(new Set(rows.map((r) => r.seq)).size).toBe(31);
    expect(rows.at(-1)!.seq).toBe(rows[0]!.last);
  });

  it("two outbox workers deliver every event exactly once between them", async () => {
    // Drain what earlier tests queued, then queue a known batch.
    while ((await processOutbox(db, async () => {}, 500)).delivered > 0);
    const { rows } = await db.execute<{ id: number }>(sql`
      insert into outbox_events (topic, payload)
      select 'message.created', jsonb_build_object('n', g) from generate_series(1, 300) g
      returning id
    `);
    expect(rows).toHaveLength(300);

    const seen: number[] = [];
    const worker = async () => {
      let total = 0;
      for (;;) {
        const { delivered } = await processOutbox(
          db,
          async (event) => {
            seen.push(event.id);
            await new Promise((r) => setTimeout(r, 1));
          },
          20,
        );
        if (delivered === 0) return total;
        total += delivered;
      }
    };
    const totals = await Promise.all([worker(), worker(), worker()]);
    expect(seen).toHaveLength(300);
    expect(new Set(seen).size).toBe(300);
    expect(totals.reduce((a, b) => a + b, 0)).toBe(300);
    // Spread over the workers, not all done by one.
    expect(totals.filter((t) => t > 0).length).toBeGreaterThan(1);
  });

  it("a failing handler is retried later, and others still go out", async () => {
    while ((await processOutbox(db, async () => {}, 500)).delivered > 0);
    await db.execute(sql`
      insert into outbox_events (topic, payload) values
        ('exchange.confirmed', '{"fail": true}'), ('exchange.confirmed', '{"fail": false}')
    `);
    const result = await processOutbox(db, async (event) => {
      if (event.payload.fail) throw new Error("mail server down");
    });
    expect(result).toEqual({ delivered: 1, failed: 1 });
    // The failed one waits for its backoff, so it isn't picked up right away.
    expect(await processOutbox(db, async () => {})).toEqual({
      delivered: 0,
      failed: 0,
    });
    const { rows } = await db.execute<{
      attempts: number;
      last_error: string;
    }>(sql`
      select attempts, last_error from outbox_events where payload->>'fail' = 'true'
    `);
    expect(rows[0]).toMatchObject({
      attempts: 1,
      last_error: "mail server down",
    });
  });
});

describe("stress", () => {
  it("random requests, accepts, withdrawals and cancellations keep every invariant", async () => {
    const hosts = await Promise.all(
      Array.from({ length: 6 }, (_, i) => createUser(`H${i}`)),
    );
    const homes = await Promise.all(
      hosts.map((h) => createListing(h.id, { minNights: 1 })),
    );
    const guests = await Promise.all(
      Array.from({ length: 12 }, (_, i) => createUser(`G${i}`, 1500)),
    );

    const rand = (n: number) => Math.floor(Math.random() * n);
    const open: { exchangeId: string; hostId: string; guestId: string }[] = [];
    const ops: Promise<unknown>[] = [];
    const codes: unknown[] = [];

    for (let i = 0; i < 400; i++) {
      const roll = Math.random();
      if (roll < 0.45 || open.length === 0) {
        const home = homes[rand(homes.length)]!;
        const guest = guests[rand(guests.length)]!;
        const start = 20 + rand(60);
        ops.push(
          ask(guest.id, home.id, start, start + 1 + rand(10)).then((r) =>
            open.push({
              exchangeId: r.exchangeId,
              hostId: home.ownerId,
              guestId: guest.id,
            }),
          ),
        );
      } else {
        const pick = open[rand(open.length)]!;
        if (roll < 0.75)
          ops.push(
            acceptExchange(db, {
              exchangeId: pick.exchangeId,
              memberId: pick.hostId,
              now: NOW,
            }),
          );
        else if (roll < 0.9)
          ops.push(
            withdrawExchange(db, {
              exchangeId: pick.exchangeId,
              requesterId: pick.guestId,
            }),
          );
        else
          ops.push(
            cancelExchange(db, {
              exchangeId: pick.exchangeId,
              actorId: pick.hostId,
              reason: "r",
              today: day(1),
            }),
          );
      }
      if (i % 25 === 0) codes.push(...(await settle(ops.splice(0))).codes);
    }
    codes.push(...(await settle(ops)).codes);
    // Every failure must be one we expect, never a crash or a deadlock.
    for (const code of codes) {
      expect([
        "STATE_CHANGED",
        "DATES_UNAVAILABLE",
        "INSUFFICIENT_POINTS",
        "ALREADY_REQUESTED",
        "REQUEST_EXPIRED",
      ]).toContain(code);
    }

    for (const home of homes) expect(await noOverlaps(home.id)).toBe(true);
    expect(await auditPoints(db)).toEqual([]);
    const { rows } = await db.execute<{ n: number }>(sql`
      select count(*)::int as n from exchanges e
      cross join lateral (select exists (
        select 1 from calendar_entries c where c.exchange_id = e.id and c.status = 'confirmed'
      ) as taken) dates
      -- Other files share this database: a request there may be keeping its
      -- dates while the guest buys points.
      where taken <> (e.status in ('confirmed', 'completed'))
        and not (e.status = 'requested' and e.host_accepted_offer = e.offer_number)
    `);
    expect(rows[0]!.n).toBe(0);
  });
});
