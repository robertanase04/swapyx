import {
  calendarEntries,
  exchangeEvents,
  exchanges,
  pointsLedger,
  userPrivate,
} from "@swapyx/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  acceptExchange,
  grantPoints,
  auditPoints,
  blockDates,
  blockMember,
  busyRanges,
  cancelExchange,
  captureStartedStays,
  completeFinishedExchanges,
  declineExchange,
  expireRequests,
  getBalance,
  getContactDetails,
  isAvailable,
  proposeDates,
  requestExchange,
  unblockDates,
  withdrawExchange,
} from "../src";
import { createListing, createUser, day, db, NOTE, NOW } from "./helpers";

async function pointsSetup(guestPoints = 2000) {
  const host = await createUser("Host");
  const guest = await createUser("Guest", guestPoints);
  const listing = await createListing(host.id);
  return { host, guest, listing };
}

const statusOf = async (id: string) =>
  (await db.select().from(exchanges).where(eq(exchanges.id, id)))[0]!.status;

const entriesOf = (id: string) =>
  db.select().from(calendarEntries).where(eq(calendarEntries.exchangeId, id));

describe("requesting", () => {
  it("prices a points stay on the server: nights × points per night, plus the fee", async () => {
    const { guest, listing } = await pointsSetup();
    const result = await requestExchange(db, {
      requesterId: guest.id,
      hostListingId: listing.id,
      kind: "points",
      checkIn: day(30),
      checkOut: day(44),
      message: NOTE,
      now: NOW,
    });
    expect(result.pointsTotal).toBe(14 * 50 + 70);
    expect(await statusOf(result.exchangeId)).toBe("requested");
    const [entry] = await entriesOf(result.exchangeId);
    expect(entry).toMatchObject({ status: "tentative", kind: "stay" });
    // Asking reserves nothing yet.
    expect(await getBalance(db, guest.id)).toEqual({
      available: 2000,
      held: 0,
    });
  });

  it("creates two tentative stays for a reciprocal swap, at different dates", async () => {
    const host = await createUser("Host");
    const guest = await createUser("Guest");
    const hostHome = await createListing(host.id);
    const guestHome = await createListing(guest.id, {
      city: "Cluj-Napoca",
      countryCode: "RO",
    });
    const { exchangeId } = await requestExchange(db, {
      requesterId: guest.id,
      hostListingId: hostHome.id,
      requesterListingId: guestHome.id,
      kind: "reciprocal",
      checkIn: day(30),
      checkOut: day(60),
      hostCheckIn: day(90),
      hostCheckOut: day(100),
      message: NOTE,
      now: NOW,
    });
    const entries = await entriesOf(exchangeId);
    expect(entries).toHaveLength(2);
    expect(entries.find((e) => e.listingId === guestHome.id)).toMatchObject({
      guestId: host.id,
      checkIn: day(90),
    });
  });

  it.each([
    [
      "own home",
      async () => {
        const owner = await createUser("Owner", 5000);
        const l = await createListing(owner.id);
        return { requesterId: owner.id, hostListingId: l.id };
      },
      "INVALID",
    ],
    [
      "too short",
      async () => {
        const { guest, listing } = await pointsSetup();
        return {
          requesterId: guest.id,
          hostListingId: listing.id,
          checkOut: day(33),
        };
      },
      "INVALID",
    ],
    [
      "not enough points",
      async () => {
        const { guest, listing } = await pointsSetup(100);
        return { requesterId: guest.id, hostListingId: listing.id };
      },
      "INSUFFICIENT_POINTS",
    ],
    [
      "unpublished home",
      async () => {
        const host = await createUser();
        const guest = await createUser("G", 5000);
        const l = await createListing(host.id, { status: "draft" });
        return { requesterId: guest.id, hostListingId: l.id };
      },
      "NOT_FOUND",
    ],
    [
      "date in the past",
      async () => {
        const { guest, listing } = await pointsSetup();
        return {
          requesterId: guest.id,
          hostListingId: listing.id,
          checkIn: day(-1),
          checkOut: day(10),
        };
      },
      "INVALID",
    ],
    [
      "impossible date",
      async () => {
        const { guest, listing } = await pointsSetup();
        return {
          requesterId: guest.id,
          hostListingId: listing.id,
          checkIn: "2027-02-30",
        };
      },
      "INVALID",
    ],
    [
      "points-only home asked for a swap",
      async () => {
        const host = await createUser();
        const guest = await createUser();
        const l = await createListing(host.id, { acceptsSwaps: false });
        const own = await createListing(guest.id);
        return {
          requesterId: guest.id,
          hostListingId: l.id,
          kind: "reciprocal" as const,
          requesterListingId: own.id,
        };
      },
      "INVALID",
    ],
  ])("refuses: %s", async (_name, build, code) => {
    const overrides = await build();
    await expect(
      requestExchange(db, {
        kind: "points",
        checkIn: day(30),
        checkOut: day(44),
        message: NOTE,
        now: NOW,
        ...overrides,
      }),
    ).rejects.toMatchObject({ code });
  });

  it("allows one open request per member per home", async () => {
    const { guest, listing } = await pointsSetup();
    const input = {
      requesterId: guest.id,
      hostListingId: listing.id,
      kind: "points" as const,
      checkIn: day(30),
      checkOut: day(44),
      message: NOTE,
      now: NOW,
    };
    await requestExchange(db, input);
    await expect(
      requestExchange(db, { ...input, checkIn: day(50), checkOut: day(60) }),
    ).rejects.toMatchObject({ code: "ALREADY_REQUESTED" });
  });

  it("refuses requests between members who blocked each other", async () => {
    const { host, guest, listing } = await pointsSetup();
    await blockMember(db, { blockerId: host.id, blockedId: guest.id });
    await expect(
      requestExchange(db, {
        requesterId: guest.id,
        hostListingId: listing.id,
        kind: "points",
        checkIn: day(30),
        checkOut: day(44),
        message: NOTE,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "BLOCKED" });
  });
});

describe("answering", () => {
  async function requested(guestPoints = 2000) {
    const s = await pointsSetup(guestPoints);
    const r = await requestExchange(db, {
      requesterId: s.guest.id,
      hostListingId: s.listing.id,
      kind: "points",
      checkIn: day(30),
      checkOut: day(44),
      message: NOTE,
      now: NOW,
    });
    return { ...s, ...r };
  }

  it("accepting confirms the dates and holds the guest's points", async () => {
    const { host, guest, exchangeId } = await requested();
    await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
    expect(await statusOf(exchangeId)).toBe("confirmed");
    expect((await entriesOf(exchangeId))[0]!.status).toBe("confirmed");
    expect(await getBalance(db, guest.id)).toEqual({
      available: 1230,
      held: 770,
    });
    const events = await db
      .select()
      .from(exchangeEvents)
      .where(eq(exchangeEvents.exchangeId, exchangeId));
    expect(events.map((e) => e.toStatus)).toEqual(["requested", "confirmed"]);
  });

  it("only the host can accept a request, and strangers get not found", async () => {
    const { guest, exchangeId } = await requested();
    const stranger = await createUser();
    for (const [who, code] of [
      [guest.id, "FORBIDDEN"],
      [stranger.id, "NOT_FOUND"],
    ] as const) {
      await expect(
        acceptExchange(db, { exchangeId, memberId: who, now: NOW }),
      ).rejects.toMatchObject({ code });
    }
  });

  it("fails acceptance cleanly if the guest spent the points meanwhile", async () => {
    const { host, guest, exchangeId } = await requested(770);
    // Spend 1 point elsewhere: 769 left, the stay costs 770.
    const other = await createListing((await createUser()).id, {
      pointsPerNight: 1,
      minNights: 1,
    });
    const second = await requestExchange(db, {
      requesterId: guest.id,
      hostListingId: other.id,
      kind: "points",
      checkIn: day(100),
      checkOut: day(101),
      message: NOTE,
      now: NOW,
    });
    await acceptExchange(db, {
      exchangeId: second.exchangeId,
      memberId: other.ownerId,
      now: NOW,
    });

    await expect(
      acceptExchange(db, { exchangeId, memberId: host.id, now: NOW }),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_POINTS" });
    // Nothing of the failed acceptance stuck.
    expect(await statusOf(exchangeId)).toBe("requested");
    expect((await entriesOf(exchangeId))[0]!.status).toBe("tentative");
  });

  it("declining and withdrawing free the dates; the other side can't act after", async () => {
    const a = await requested();
    await declineExchange(db, { exchangeId: a.exchangeId, hostId: a.host.id });
    expect(await statusOf(a.exchangeId)).toBe("declined");
    expect((await entriesOf(a.exchangeId))[0]!.status).toBe("cancelled");
    await expect(
      acceptExchange(db, {
        exchangeId: a.exchangeId,
        memberId: a.host.id,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });

    const b = await requested();
    await withdrawExchange(db, {
      exchangeId: b.exchangeId,
      requesterId: b.guest.id,
    });
    expect(await statusOf(b.exchangeId)).toBe("withdrawn");
    await expect(
      withdrawExchange(db, {
        exchangeId: b.exchangeId,
        requesterId: b.guest.id,
      }),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });
  });

  it("requests expire after 72 hours, and can't be accepted after", async () => {
    const { host, exchangeId } = await requested();
    const later = new Date(NOW.getTime() + 73 * 3_600_000);
    await expect(
      acceptExchange(db, { exchangeId, memberId: host.id, now: later }),
    ).rejects.toMatchObject({ code: "REQUEST_EXPIRED" });
    expect(await expireRequests(db, later)).toBeGreaterThanOrEqual(1);
    expect(await statusOf(exchangeId)).toBe("expired");
  });

  it("accepting one request closes the others for overlapping dates", async () => {
    const host = await createUser("Host");
    const listing = await createListing(host.id);
    const ask = async (from: number, to: number) => {
      const g = await createUser("Guest", 5000);
      return requestExchange(db, {
        requesterId: g.id,
        hostListingId: listing.id,
        kind: "points",
        checkIn: day(from),
        checkOut: day(to),
        message: NOTE,
        now: NOW,
      });
    };
    const winner = await ask(30, 44);
    const overlapping = await ask(40, 50);
    const separate = await ask(44, 60); // starts the day the first ends

    const { declinedOverlapping } = await acceptExchange(db, {
      exchangeId: winner.exchangeId,
      memberId: host.id,
      now: NOW,
    });
    expect(declinedOverlapping).toEqual([overlapping.exchangeId]);
    expect(await statusOf(overlapping.exchangeId)).toBe("declined");
    expect(await statusOf(separate.exchangeId)).toBe("requested");
    // Back-to-back stays are fine: check-out day is free for the next guest.
    await acceptExchange(db, {
      exchangeId: separate.exchangeId,
      memberId: host.id,
      now: NOW,
    });
    expect(await busyRanges(db, listing.id, day(0), day(100))).toEqual([
      { checkIn: day(30), checkOut: day(44) },
      { checkIn: day(44), checkOut: day(60) },
    ]);
  });
});

describe("a guest short of points", () => {
  const ask = async (points: number, mayBuyPoints = true) => {
    const host = await createUser("Host");
    const guest = await createUser("Guest", points);
    const home = await createListing(host.id);
    const { exchangeId } = await requestExchange(db, {
      kind: "points",
      requesterId: guest.id,
      hostListingId: home.id,
      checkIn: day(30),
      checkOut: day(40),
      message: NOTE,
      mayBuyPoints,
      now: NOW,
    });
    return { host, guest, home, exchangeId };
  };
  const accept = (exchangeId: string, memberId: string) =>
    acceptExchange(db, {
      exchangeId,
      memberId,
      offerNumber: 1,
      mayBuyPoints: true,
      now: NOW,
    });

  it("can ask only while points are for sale", async () => {
    await expect(ask(100, false)).rejects.toMatchObject({
      code: "INSUFFICIENT_POINTS",
    });
    await ask(100);
  });

  it("gets a day after the host's yes, and nothing is confirmed or held", async () => {
    const { host, guest, exchangeId } = await ask(100);
    expect(await accept(exchangeId, host.id)).toEqual({
      declinedOverlapping: [],
      awaitingPayment: true,
    });
    const [row] = await db
      .select()
      .from(exchanges)
      .where(eq(exchanges.id, exchangeId));
    expect(row).toMatchObject({
      status: "requested",
      hostAcceptedOffer: 1,
      expiresAt: new Date(NOW.getTime() + 86_400_000),
    });
    expect(await getBalance(db, guest.id)).toEqual({ available: 100, held: 0 });
    await expect(accept(exchangeId, host.id)).rejects.toThrow(
      "already accepted",
    );
    // Still short, so their own click can't confirm it.
    await expect(accept(exchangeId, guest.id)).rejects.toMatchObject({
      code: "INSUFFICIENT_POINTS",
    });
  });

  it("keeps the dates while they pay, and frees them after", async () => {
    const { host, guest, home, exchangeId } = await ask(100);
    const rival = await createUser("Rival", 5000);
    const other = await requestExchange(db, {
      kind: "points",
      requesterId: rival.id,
      hostListingId: home.id,
      checkIn: day(35),
      checkOut: day(45),
      message: NOTE,
      now: NOW,
    });
    await accept(exchangeId, host.id);
    expect(await isAvailable(db, home.id, day(30), day(40))).toBe(false);
    await expect(accept(other.exchangeId, host.id)).rejects.toMatchObject({
      code: "DATES_UNAVAILABLE",
    });
    // Moving by a day isn't blocked by their own dates, and frees them.
    await proposeDates(db, {
      exchangeId,
      memberId: guest.id,
      offerNumber: 1,
      checkIn: day(31),
      checkOut: day(41),
      mayBuyPoints: true,
      now: NOW,
    });
    expect(await isAvailable(db, home.id, day(30), day(41))).toBe(true);
    await acceptExchange(db, {
      exchangeId,
      memberId: host.id,
      mayBuyPoints: true,
      now: NOW,
    });
    expect(await isAvailable(db, home.id, day(31), day(41))).toBe(false);
    // Time is up, and the job that closes requests hasn't run.
    await db
      .update(exchanges)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(exchanges.id, exchangeId));
    expect(await isAvailable(db, home.id, day(31), day(41))).toBe(true);
    await acceptExchange(db, {
      exchangeId: other.exchangeId,
      memberId: host.id,
      now: NOW,
    });
    expect(await isAvailable(db, home.id, day(35), day(45))).toBe(false);
  });

  it("frees the dates when the request closes", async () => {
    const { host, home, exchangeId } = await ask(100);
    await accept(exchangeId, host.id);
    await declineExchange(db, { exchangeId, hostId: host.id });
    expect(await isAvailable(db, home.id, day(30), day(40))).toBe(true);
  });

  it("confirms with points earned meanwhile, but never before the host's yes", async () => {
    const { host, guest, exchangeId } = await ask(100);
    await grantPoints(db, {
      userId: guest.id,
      kind: "welcome_bonus",
      amount: 450,
      description: "Bonus",
      idempotencyKey: `more:${guest.id}`,
    });
    await expect(accept(exchangeId, guest.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(await accept(exchangeId, host.id)).toMatchObject({
      awaitingPayment: false,
    });
    expect(await getBalance(db, guest.id)).toEqual({ available: 0, held: 550 });
  });
});

describe("calendar blocks", () => {
  it("a host can't block confirmed dates, and a block stops an acceptance", async () => {
    const { host, guest, listing } = await pointsSetup();
    const r = await requestExchange(db, {
      requesterId: guest.id,
      hostListingId: listing.id,
      kind: "points",
      checkIn: day(30),
      checkOut: day(44),
      message: NOTE,
      now: NOW,
    });
    const blockId = await blockDates(db, {
      ownerId: host.id,
      listingId: listing.id,
      checkIn: day(40),
      checkOut: day(41),
    });
    await expect(
      acceptExchange(db, {
        exchangeId: r.exchangeId,
        memberId: host.id,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "DATES_UNAVAILABLE" });
    expect(await getBalance(db, guest.id)).toEqual({
      available: 2000,
      held: 0,
    });

    await unblockDates(db, { ownerId: host.id, entryId: blockId });
    await acceptExchange(db, {
      exchangeId: r.exchangeId,
      memberId: host.id,
      now: NOW,
    });
    await expect(
      blockDates(db, {
        ownerId: host.id,
        listingId: listing.id,
        checkIn: day(43),
        checkOut: day(50),
      }),
    ).rejects.toMatchObject({ code: "DATES_UNAVAILABLE" });
  });

  it("only the owner can block dates", async () => {
    const { guest, listing } = await pointsSetup();
    await expect(
      blockDates(db, {
        ownerId: guest.id,
        listingId: listing.id,
        checkIn: day(1),
        checkOut: day(2),
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("after confirmation", () => {
  async function confirmed() {
    const s = await pointsSetup();
    const r = await requestExchange(db, {
      requesterId: s.guest.id,
      hostListingId: s.listing.id,
      kind: "points",
      checkIn: day(30),
      checkOut: day(44),
      message: NOTE,
      now: NOW,
    });
    await acceptExchange(db, {
      exchangeId: r.exchangeId,
      memberId: s.host.id,
      now: NOW,
    });
    return { ...s, ...r };
  }

  it("cancelling before check-in gives the points back and frees the dates", async () => {
    const { host, guest, listing, exchangeId } = await confirmed();
    const { pointsReleased } = await cancelExchange(db, {
      exchangeId,
      actorId: host.id,
      reason: "Family emergency",
      today: day(10),
    });
    expect(pointsReleased).toBe(770);
    expect(await getBalance(db, guest.id)).toEqual({
      available: 2000,
      held: 0,
    });
    expect(await busyRanges(db, listing.id, day(0), day(100))).toEqual([]);
  });

  it("can't be cancelled once the stay started", async () => {
    const { guest, exchangeId } = await confirmed();
    await expect(
      cancelExchange(db, {
        exchangeId,
        actorId: guest.id,
        reason: "x",
        today: day(30),
      }),
    ).rejects.toMatchObject({ code: "STAY_STARTED" });
  });

  it("pays the host at check-in without the fee, once, then completes after check-out", async () => {
    const { host, guest, exchangeId } = await confirmed();
    // The jobs work on the whole database, so look at this swap's balances.
    await captureStartedStays(db, day(29));
    expect(await getBalance(db, guest.id)).toEqual({
      available: 1230,
      held: 770,
    });
    expect(await getBalance(db, host.id)).toEqual({ available: 0, held: 0 });

    await captureStartedStays(db, day(30));
    await captureStartedStays(db, day(31)); // a rerun pays nothing twice
    expect(await getBalance(db, guest.id)).toEqual({
      available: 1230,
      held: 0,
    });
    expect(await getBalance(db, host.id)).toEqual({ available: 700, held: 0 });
    const hostLedger = await db
      .select()
      .from(pointsLedger)
      .where(eq(pointsLedger.userId, host.id));
    expect(hostLedger).toMatchObject([{ kind: "hosting_earned", amount: 700 }]);

    await completeFinishedExchanges(db, day(43));
    expect(await statusOf(exchangeId)).toBe("confirmed");
    await completeFinishedExchanges(db, day(44));
    expect(await statusOf(exchangeId)).toBe("completed");
    expect(await auditPoints(db)).toEqual([]);
  });

  it("shows phone and address only to the two members, only once confirmed", async () => {
    const s = await pointsSetup();
    await db
      .insert(userPrivate)
      .values({ userId: s.host.id, phone: "+351 912 345 678" });
    const r = await requestExchange(db, {
      requesterId: s.guest.id,
      hostListingId: s.listing.id,
      kind: "points",
      checkIn: day(30),
      checkOut: day(44),
      message: NOTE,
      now: NOW,
    });
    await expect(
      getContactDetails(db, { exchangeId: r.exchangeId, viewerId: s.guest.id }),
    ).rejects.toMatchObject({ code: "CONTACT_LOCKED" });

    await acceptExchange(db, {
      exchangeId: r.exchangeId,
      memberId: s.host.id,
      now: NOW,
    });
    const details = await getContactDetails(db, {
      exchangeId: r.exchangeId,
      viewerId: s.guest.id,
    });
    expect(details).toEqual({
      phone: "+351 912 345 678",
      addresses: [
        {
          listingId: s.listing.id,
          title: s.listing.title,
          streetAddress: "Rua das Flores 12, 2E",
        },
      ],
    });
    const stranger = await createUser();
    await expect(
      getContactDetails(db, {
        exchangeId: r.exchangeId,
        viewerId: stranger.id,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
