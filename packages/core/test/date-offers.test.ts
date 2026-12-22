import {
  calendarEntries,
  exchangeOffers,
  exchanges,
  outboxEvents,
} from "@swapyx/db";
import { and, eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  acceptExchange,
  blockDates,
  blockMember,
  getBalance,
  HIDDEN,
  listMessages,
  proposeDates,
  requestExchange,
  unreadTotal,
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

const HOUR = 3_600_000;
const later = (hours: number) => new Date(NOW.getTime() + hours * HOUR);

async function pointsRequest(guestPoints = 2000) {
  const host = await createUser("Host");
  const guest = await createUser("Guest", guestPoints);
  const listing = await createListing(host.id);
  const made = await requestExchange(db, {
    requesterId: guest.id,
    hostListingId: listing.id,
    kind: "points",
    checkIn: day(30),
    checkOut: day(44),
    message: NOTE,
    now: NOW,
  });
  return { host, guest, listing, ...made };
}

async function swapRequest() {
  const host = await createUser("Host");
  const guest = await createUser("Guest");
  const hostHome = await createListing(host.id);
  const guestHome = await createListing(guest.id, { city: "Cluj-Napoca" });
  const made = await requestExchange(db, {
    requesterId: guest.id,
    hostListingId: hostHome.id,
    requesterListingId: guestHome.id,
    kind: "reciprocal",
    checkIn: day(30),
    checkOut: day(44),
    message: NOTE,
    now: NOW,
  });
  return { host, guest, hostHome, guestHome, ...made };
}

const load = async (id: string) =>
  (await db.select().from(exchanges).where(eq(exchanges.id, id)))[0]!;
const stays = (id: string) =>
  db.select().from(calendarEntries).where(eq(calendarEntries.exchangeId, id));

describe("suggesting other dates", () => {
  it("lets the host suggest and the guest confirm by accepting", async () => {
    const { host, guest, exchangeId } = await pointsRequest();
    const offer = await proposeDates(db, {
      exchangeId,
      memberId: host.id,
      offerNumber: 1,
      checkIn: day(60),
      checkOut: day(80),
      now: later(10),
    });
    expect(offer).toEqual({ offerNumber: 2, pointsTotal: 20 * 50 + 100 });
    expect(await load(exchangeId)).toMatchObject({
      status: "requested",
      offerNumber: 2,
      pointsTotal: 1100,
      pointsFee: 100,
      expiresAt: later(82),
    });

    await acceptExchange(db, {
      exchangeId,
      memberId: guest.id,
      offerNumber: 2,
      now: later(20),
    });
    expect((await load(exchangeId)).status).toBe("confirmed");
    expect(await stays(exchangeId)).toEqual([
      expect.objectContaining({
        status: "confirmed",
        checkIn: day(60),
        checkOut: day(80),
      }),
    ]);
    expect(await getBalance(db, guest.id)).toEqual({
      available: 900,
      held: 1100,
    });
  });

  it("goes back and forth, and only the other member can accept", async () => {
    const { host, guest, guestHome, exchangeId } = await swapRequest();
    await proposeDates(db, {
      exchangeId,
      memberId: host.id,
      offerNumber: 1,
      checkIn: day(60),
      checkOut: day(80),
      now: NOW,
    });
    await proposeDates(db, {
      exchangeId,
      memberId: guest.id,
      offerNumber: 2,
      checkIn: day(60),
      checkOut: day(75),
      hostCheckIn: day(90),
      hostCheckOut: day(100),
      now: NOW,
    });
    await expect(
      acceptExchange(db, { exchangeId, memberId: guest.id, now: NOW }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await load(exchangeId)).status).toBe("requested");

    await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
    expect(
      (await stays(exchangeId)).find((s) => s.listingId === guestHome.id),
    ).toMatchObject({
      status: "confirmed",
      checkIn: day(90),
      checkOut: day(100),
    });
    const offers = await db
      .select()
      .from(exchangeOffers)
      .where(eq(exchangeOffers.exchangeId, exchangeId));
    expect(offers.map((o) => o.proposerId)).toEqual([
      guest.id,
      host.id,
      guest.id,
    ]);
  });

  it("never confirms dates the member wasn't looking at", async () => {
    const { host, guest, exchangeId } = await pointsRequest();
    await proposeDates(db, {
      exchangeId,
      memberId: guest.id,
      offerNumber: 1,
      checkIn: day(60),
      checkOut: day(80),
      now: NOW,
    });
    await expect(
      acceptExchange(db, {
        exchangeId,
        memberId: host.id,
        offerNumber: 1,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });
    await expect(
      proposeDates(db, {
        exchangeId,
        memberId: host.id,
        offerNumber: 1,
        checkIn: day(90),
        checkOut: day(100),
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });
  });

  it("lets one of accept, suggest and withdraw win a race", async () => {
    for (let round = 0; round < 8; round++) {
      const { host, guest, exchangeId } = await pointsRequest();
      const { ok, codes } = await settle<unknown>([
        acceptExchange(db, {
          exchangeId,
          memberId: host.id,
          offerNumber: 1,
          now: NOW,
        }),
        proposeDates(db, {
          exchangeId,
          memberId: guest.id,
          offerNumber: 1,
          checkIn: day(60),
          checkOut: day(80),
          now: NOW,
        }),
      ]);
      expect(ok).toHaveLength(1);
      expect(codes).toEqual(["STATE_CHANGED"]);
      const { status, offerNumber } = await load(exchangeId);
      const [stay] = await stays(exchangeId);
      expect([status, offerNumber, stay!.status, stay!.checkIn]).toEqual(
        status === "confirmed"
          ? ["confirmed", 1, "confirmed", day(30)]
          : ["requested", 2, "tentative", day(60)],
      );
    }
  });

  it("gives new time to answer only when the turn changes", async () => {
    const { host, guest, exchangeId } = await pointsRequest();
    const first = (await load(exchangeId)).expiresAt;
    // The guest corrects their own request: the host's clock keeps running.
    await proposeDates(db, {
      exchangeId,
      memberId: guest.id,
      offerNumber: 1,
      checkIn: day(31),
      checkOut: day(44),
      now: later(48),
    });
    expect((await load(exchangeId)).expiresAt).toEqual(first);
    await proposeDates(db, {
      exchangeId,
      memberId: host.id,
      offerNumber: 2,
      checkIn: day(32),
      checkOut: day(44),
      now: later(48),
    });
    expect((await load(exchangeId)).expiresAt).toEqual(later(120));
    await expect(
      proposeDates(db, {
        exchangeId,
        memberId: guest.id,
        offerNumber: 3,
        checkIn: day(33),
        checkOut: day(44),
        now: later(121),
      }),
    ).rejects.toMatchObject({ code: "REQUEST_EXPIRED" });
  });

  it("keeps a request alive when only its old dates were taken", async () => {
    const { host, listing, exchangeId } = await pointsRequest();
    const rival = await createUser("Rival", 2000);
    const other = await requestExchange(db, {
      requesterId: rival.id,
      hostListingId: listing.id,
      kind: "points",
      checkIn: day(30),
      checkOut: day(44),
      message: NOTE,
      now: NOW,
    });
    await proposeDates(db, {
      exchangeId,
      memberId: host.id,
      offerNumber: 1,
      checkIn: day(60),
      checkOut: day(80),
      now: NOW,
    });
    const { declinedOverlapping } = await acceptExchange(db, {
      exchangeId: other.exchangeId,
      memberId: host.id,
      now: NOW,
    });
    expect(declinedOverlapping).toEqual([]);
    expect((await load(exchangeId)).status).toBe("requested");
  });

  it("keeps a request made before the service fee without one", async () => {
    const { host, exchangeId } = await pointsRequest();
    const old = { pointsTotal: 700, pointsFee: 0 };
    await db.update(exchanges).set(old).where(eq(exchanges.id, exchangeId));
    await db
      .update(exchangeOffers)
      .set(old)
      .where(eq(exchangeOffers.exchangeId, exchangeId));
    const offer = await proposeDates(db, {
      exchangeId,
      memberId: host.id,
      offerNumber: 1,
      checkIn: day(60),
      checkOut: day(80),
      now: NOW,
    });
    expect(offer.pointsTotal).toBe(1000);
  });

  it("checks the dates like a request does", async () => {
    const { host, guest, listing, exchangeId } = await pointsRequest(800);
    const suggest = (memberId: string, checkIn: string, checkOut: string) =>
      proposeDates(db, {
        exchangeId,
        memberId,
        offerNumber: 1,
        checkIn,
        checkOut,
        now: NOW,
      });
    await blockDates(db, {
      ownerId: host.id,
      listingId: listing.id,
      checkIn: day(100),
      checkOut: day(110),
    });
    for (const [checkIn, checkOut, code] of [
      [day(30), day(44), "INVALID"], // the same dates
      [day(-2), day(10), "INVALID"],
      [day(30), day(33), "INVALID"], // under the minimum stay
      [day(105), day(120), "DATES_UNAVAILABLE"],
    ] as const) {
      await expect(suggest(host.id, checkIn, checkOut)).rejects.toMatchObject({
        code,
      });
    }
    await expect(suggest(guest.id, day(60), day(80))).rejects.toMatchObject({
      code: "INSUFFICIENT_POINTS",
    });
    const stranger = await createUser();
    await expect(suggest(stranger.id, day(60), day(80))).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await blockMember(db, { blockerId: guest.id, blockedId: host.id });
    await expect(suggest(host.id, day(60), day(74))).rejects.toMatchObject({
      code: "BLOCKED",
    });
  });

  it("can't reopen a closed request", async () => {
    const { host, guest, exchangeId } = await pointsRequest();
    await withdrawExchange(db, { exchangeId, requesterId: guest.id });
    await expect(
      proposeDates(db, {
        exchangeId,
        memberId: host.id,
        offerNumber: 1,
        checkIn: day(60),
        checkOut: day(80),
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });
  });

  it("tells the conversation, with the note's contact details hidden", async () => {
    const { host, guest, exchangeId, conversationId } = await pointsRequest();
    await proposeDates(db, {
      exchangeId,
      memberId: guest.id,
      offerNumber: 1,
      checkIn: day(60),
      checkOut: day(80),
      note: "Later suits me better, call +40 744 123 456",
      now: NOW,
    });
    const { messages } = await listMessages(db, {
      conversationId,
      viewerId: host.id,
    });
    expect(messages.slice(1).map((m) => [m.kind, m.body])).toEqual([
      ["system", "Guest suggested other dates: 11 Mar 2027 – 31 Mar 2027."],
      ["text", `Later suits me better, call ${HIDDEN}`],
    ]);
    // News for the host only.
    expect(await unreadTotal(db, guest.id)).toBe(0);
    expect(await unreadTotal(db, host.id)).toBe(3);
    const queued = await db
      .select()
      .from(outboxEvents)
      .where(
        and(
          eq(outboxEvents.topic, "exchange.dates_proposed"),
          sql`payload->>'exchangeId' = ${exchangeId}`,
        ),
      );
    expect(queued).toHaveLength(1);
  });
});

describe("messages since the last one seen", () => {
  it("returns only newer messages, oldest first", async () => {
    const { host, exchangeId, conversationId } = await pointsRequest();
    const { messages: first } = await listMessages(db, {
      conversationId,
      viewerId: host.id,
    });
    await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
    const since = await listMessages(db, {
      conversationId,
      viewerId: host.id,
      afterSeq: first.at(-1)!.seq,
    });
    expect(since.messages.map((m) => m.kind)).toEqual(["system"]);
    expect(since.hasMore).toBe(false);
    // The host's own answer isn't unread, but the request before it still is.
    expect(await unreadTotal(db, host.id)).toBe(2);
  });
});
