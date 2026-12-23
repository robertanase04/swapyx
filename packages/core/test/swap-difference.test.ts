import { exchanges, listings } from "@swapyx/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  acceptExchange,
  auditPoints,
  cancelExchange,
  captureStartedStays,
  completeFinishedExchanges,
  getBalance,
  proposeDates,
  quoteBooking,
  requestExchange,
} from "../src";
import { createListing, createUser, day, db, NOTE, NOW } from "./helpers";

/** Ana asks Ben: 10 nights each. Ben's home is worth `ben` a night. */
async function pair(prices: {
  ana: number;
  ben: number;
  anaHas?: number;
  benHas?: number;
}) {
  const ana = await createUser("Ana", prices.anaHas ?? 0);
  const ben = await createUser("Ben", prices.benHas ?? 0);
  const anaHome = await createListing(ana.id, { pointsPerNight: prices.ana });
  const benHome = await createListing(ben.id, { pointsPerNight: prices.ben });
  const ask = (change = {}) =>
    requestExchange(db, {
      requesterId: ana.id,
      hostListingId: benHome.id,
      requesterListingId: anaHome.id,
      kind: "reciprocal",
      settleDifference: true,
      checkIn: day(10),
      checkOut: day(20),
      message: NOTE,
      now: NOW,
      ...change,
    });
  return { ana, ben, anaHome, benHome, ask };
}
const row = async (id: string) =>
  (await db.select().from(exchanges).where(eq(exchanges.id, id)))[0]!;
const DATES = { checkIn: day(10), checkOut: day(20), now: NOW };

describe("a swap with a difference in points", () => {
  it("moves the difference from the guest to the host, less the fee", async () => {
    const { ana, ben, ask } = await pair({ ana: 500, ben: 700, anaHas: 5000 });
    const { exchangeId, pointsTotal } = await ask();
    expect(pointsTotal).toBe(2200);
    await acceptExchange(db, { exchangeId, memberId: ben.id, now: NOW });
    expect(await getBalance(db, ana.id)).toEqual({
      available: 2800,
      held: 2200,
    });
    await captureStartedStays(db, day(10));
    await captureStartedStays(db, day(11));
    expect(await getBalance(db, ana.id)).toEqual({ available: 2800, held: 0 });
    expect((await getBalance(db, ben.id)).available).toBe(2000);
    expect(await auditPoints(db)).toEqual([]);
  });

  it("moves it from the host when the host gets the better stay", async () => {
    const { ana, ben, ask } = await pair({ ana: 700, ben: 500, benHas: 2200 });
    const { exchangeId } = await ask();
    expect(await row(exchangeId)).toMatchObject({
      pointsTotal: 2200,
      pointsFee: 200,
      pointsFromHost: true,
    });
    await acceptExchange(db, { exchangeId, memberId: ben.id, now: NOW });
    expect(await getBalance(db, ben.id)).toEqual({ available: 0, held: 2200 });
    await completeFinishedExchanges(db, day(20));
    expect((await getBalance(db, ana.id)).available).toBe(2000);
    expect((await getBalance(db, ben.id)).held).toBe(0);
    expect(await auditPoints(db)).toEqual([]);
  });

  it("gives the points back when the swap is cancelled", async () => {
    const { ana, ben, ask } = await pair({ ana: 700, ben: 500, benHas: 2200 });
    const { exchangeId } = await ask();
    await acceptExchange(db, { exchangeId, memberId: ben.id, now: NOW });
    await cancelExchange(db, {
      exchangeId,
      actorId: ana.id,
      reason: "Plans changed",
      today: day(0),
    });
    expect(await getBalance(db, ben.id)).toEqual({ available: 2200, held: 0 });
  });

  it("counts the nights of each stay, and nothing for equal ones", async () => {
    const { ask, ana, ben } = await pair({ ana: 500, ben: 500, anaHas: 9000 });
    const { exchangeId, pointsTotal } = await ask({
      hostCheckIn: day(10),
      hostCheckOut: day(17),
    });
    expect(pointsTotal).toBe(1650);
    // Ben would rather stay as long as Ana: nothing left to settle.
    const offer = await proposeDates(db, {
      exchangeId,
      memberId: ben.id,
      offerNumber: 1,
      ...DATES,
    });
    expect(offer.pointsTotal).toBe(0);
    await acceptExchange(db, { exchangeId, memberId: ana.id, now: NOW });
    expect((await getBalance(db, ana.id)).held).toBe(0);
  });

  it("is waived when one offers that and the other accepts", async () => {
    const { ana, ben, ask } = await pair({ ana: 500, ben: 700, anaHas: 5000 });
    const { exchangeId } = await ask();
    const waive = { exchangeId, memberId: ben.id, offerNumber: 1, ...DATES };
    await expect(proposeDates(db, waive)).rejects.toMatchObject({
      code: "INVALID",
    });
    await proposeDates(db, { ...waive, settleDifference: false });
    // Ben can't settle his own offer.
    await expect(
      acceptExchange(db, { exchangeId, memberId: ben.id, now: NOW }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await acceptExchange(db, { exchangeId, memberId: ana.id, now: NOW });
    expect(await getBalance(db, ana.id)).toEqual({ available: 5000, held: 0 });
  });

  it("can be asked for in a straight swap, at the prices of the request", async () => {
    const { ana, ben, benHome, ask } = await pair({
      ana: 500,
      ben: 700,
      anaHas: 5000,
    });
    const { exchangeId, pointsTotal } = await ask({ settleDifference: false });
    expect(pointsTotal).toBe(0);
    await db
      .update(listings)
      .set({ pointsPerNight: 900 })
      .where(eq(listings.id, benHome.id));
    const offer = await proposeDates(db, {
      exchangeId,
      memberId: ben.id,
      offerNumber: 1,
      settleDifference: true,
      ...DATES,
    });
    expect(offer.pointsTotal).toBe(2200);
    await acceptExchange(db, { exchangeId, memberId: ana.id, now: NOW });
    expect((await getBalance(db, ana.id)).held).toBe(2200);
  });

  it("refuses a payer who is short when points aren't for sale", async () => {
    const guest = await pair({ ana: 500, ben: 700, anaHas: 2199 });
    await expect(guest.ask()).rejects.toMatchObject({
      code: "INSUFFICIENT_POINTS",
    });
    const host = await pair({ ana: 700, ben: 500, benHas: 2199 });
    const { exchangeId } = await host.ask();
    await expect(
      acceptExchange(db, { exchangeId, memberId: host.ben.id, now: NOW }),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_POINTS" });
    expect((await row(exchangeId)).status).toBe("requested");
  });

  it("keeps both homes while a guest who is short pays", async () => {
    const { ana, ben, anaHome, ask } = await pair({ ana: 500, ben: 700 });
    const { exchangeId } = await ask({ mayBuyPoints: true });
    const accepted = await acceptExchange(db, {
      exchangeId,
      memberId: ben.id,
      mayBuyPoints: true,
      now: NOW,
    });
    expect(accepted.awaitingPayment).toBe(true);
    const quote = await quoteBooking(db, {
      exchangeId,
      memberId: ana.id,
      now: NOW,
    });
    // 2,000 points at 700 a night; the fee doesn't count as nights.
    expect(quote.points).toBe(2200);
    expect(quote.nights).toBeCloseTo(2000 / 700, 5);
    expect(quote.amount).toBe(440 * 5 + 1760 * 8);
    // Nobody else gets Ana's home meanwhile.
    const other = await createUser("Cleo", 99_999);
    await expect(
      requestExchange(db, {
        requesterId: other.id,
        hostListingId: anaHome.id,
        kind: "points",
        checkIn: day(12),
        checkOut: day(19),
        message: NOTE,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "DATES_UNAVAILABLE" });
  });

  it("lets a host who is short buy what is missing, but not offer it", async () => {
    const { ana, ben, ask } = await pair({ ana: 700, ben: 500, benHas: 200 });
    const { exchangeId } = await ask({ mayBuyPoints: true });
    const quote = (memberId: string, membershipRequired = false) =>
      quoteBooking(db, { exchangeId, memberId, membershipRequired, now: NOW });
    expect((await quote(ben.id)).points).toBe(2000);
    await expect(quote(ana.id)).rejects.toMatchObject({
      code: "STATE_CHANGED",
    });
    // The payment must confirm the swap, so Ana's membership comes first.
    await expect(quote(ben.id, true)).rejects.toMatchObject({
      code: "MEMBERSHIP_REQUIRED",
    });
    await expect(
      proposeDates(db, {
        exchangeId,
        memberId: ben.id,
        offerNumber: 1,
        checkIn: day(11),
        checkOut: day(21),
        mayBuyPoints: true,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_POINTS" });
  });
});
