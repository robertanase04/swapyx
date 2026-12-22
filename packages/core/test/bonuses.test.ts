import { describe, expect, it } from "vitest";
import {
  acceptExchange,
  auditPoints,
  bonusesLeft,
  bonusExpiry,
  cancelExchange,
  expireBonuses,
  getBalance,
  grantPoints,
  inTransaction,
  pointsExpiringBy,
  postEntry,
  requestExchange,
} from "../src";
import { createListing, createUser, day, db, NOTE, NOW } from "./helpers";

const at = (days: number) => new Date(NOW.getTime() + days * 86_400_000);
const available = async (id: string) => (await getBalance(db, id)).available;

/** `expiresIn` days, or undefined for points without an end. */
const give = (userId: string, amount: number, expiresIn?: number) =>
  grantPoints(db, {
    userId,
    kind: expiresIn === undefined ? "hosting_earned" : "membership_bonus",
    amount,
    description: "x",
    idempotencyKey: `${userId}:${amount}:${expiresIn}`,
    expiresAt: expiresIn === undefined ? undefined : at(expiresIn),
  });
const post = (userId: string, kind: "stay_spent" | "refund", amount: number) =>
  inTransaction(db, (tx) =>
    postEntry(tx, {
      userId,
      kind,
      amount,
      description: "x",
      idempotencyKey: `${userId}:${kind}:${amount}`,
    }),
  );

async function booked(guestId: string) {
  const host = await createUser("Host");
  const listing = await createListing(host.id, {
    pointsPerNight: 40,
    minNights: 1,
  });
  const { exchangeId } = await requestExchange(db, {
    requesterId: guestId,
    hostListingId: listing.id,
    kind: "points",
    checkIn: day(30),
    checkOut: day(40),
    message: NOTE,
    now: NOW,
  });
  await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
  return exchangeId; // 400 points + 40 fee held
}

describe("bonus points", () => {
  it("last 12 months", () => {
    expect(bonusExpiry(NOW).toISOString()).toBe("2028-01-10T10:00:00.000Z");
  });

  it("expire on their date, once, and leave earned points alone", async () => {
    const { id } = await createUser();
    await give(id, 300);
    await give(id, 500, 20);
    await expireBonuses(db, at(19));
    expect(await available(id)).toBe(800);
    await Promise.all([expireBonuses(db, at(20)), expireBonuses(db, at(20))]);
    await expireBonuses(db, at(21));
    expect(await available(id)).toBe(300);
    expect(await auditPoints(db)).toEqual([]);
  });

  it("are spent first, the soonest to expire before the others", async () => {
    const { id } = await createUser();
    await give(id, 300);
    await give(id, 500, 80);
    await give(id, 500, 20);
    await post(id, "stay_spent", -600);
    expect(await bonusesLeft(db, id)).toMatchObject([{ left: 400 }]);
    expect(await pointsExpiringBy(db, id, at(30), NOW)).toBe(0);
    expect(await pointsExpiringBy(db, id, at(90), NOW)).toBe(400);
    await expireBonuses(db, at(20));
    expect(await available(id)).toBe(700);
    await expireBonuses(db, at(80));
    expect(await available(id)).toBe(300);
  });

  it("don't shrink when bought points are refunded", async () => {
    const { id } = await createUser();
    await give(id, 300);
    await give(id, 500, 20);
    await post(id, "refund", -300);
    expect(await bonusesLeft(db, id)).toMatchObject([{ left: 500 }]);
  });

  it("don't expire while held for a stay, and come back if it's cancelled", async () => {
    const { id } = await createUser();
    await give(id, 500, 20);
    const exchangeId = await booked(id);
    await expireBonuses(db, at(20));
    expect(await getBalance(db, id)).toEqual({ available: 0, held: 440 });
    await cancelExchange(db, {
      exchangeId,
      actorId: id,
      reason: "x",
      today: day(21),
    });
    await expireBonuses(db, at(22));
    expect(await available(id)).toBe(440);
  });
});
