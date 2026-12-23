import { auditPoints, getBalance } from "@swapyx/core";
import {
  contractWithdrawals,
  exchanges,
  outboxEvents,
  subscriptions,
  users,
} from "@swapyx/db";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  closeWithdrawal,
  matchWithdrawal,
  openWithdrawals,
  sendDueRefunds,
  sendWithdrawal,
  settleWithdrawals,
  withdrawFromContract,
  withdrawableContracts,
} from "../src";
import { FakeStripe, awaitingPayment, createMember, db } from "./helpers";

let stripe: FakeStripe;
beforeEach(() => {
  stripe = new FakeStripe();
});

const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);
const seconds = (date: Date) => Math.floor(date.getTime() / 1000);
/** 10 nights at 500 points plus the fee, bought in full. */
const FULL_PRICE = 1100 * 5 + 4400 * 8;

const statement = (email = "ana@example.com") => ({
  name: "Ana Pop",
  email,
  locale: "ro",
});

/** A member with a plan whose first payment was `paid` days ago. */
async function subscriber(paid: number | null) {
  const user = await createMember();
  const session = await stripe.open(user, "pro_monthly");
  const subscription = stripe.subscribe(
    session,
    paid === null ? {} : { status: "active" },
  );
  if (paid !== null) {
    const start = seconds(daysAgo(paid));
    Object.assign((subscription.items as { data: object[] }).data[0]!, {
      current_period_start: start,
      current_period_end: start + 30 * 86_400,
    });
  }
  await stripe.send("checkout.session.completed", session);
  const payment =
    paid === null
      ? null
      : await stripe.payInvoice(subscription, 900, daysAgo(paid));
  return { user, subscription, payment };
}

async function paidStay() {
  const { guest, exchangeId } = await awaitingPayment();
  const session = await stripe.openBooking(guest, exchangeId, FULL_PRICE);
  stripe.pay(session);
  await stripe.send("checkout.session.completed", session);
  return { guest, exchangeId, session };
}

const statusOf = async (exchangeId: string) =>
  (await db.select().from(exchanges).where(eq(exchanges.id, exchangeId)))[0]!
    .status;
const withdrawalsOf = (userId: string) =>
  db
    .select()
    .from(contractWithdrawals)
    .where(eq(contractWithdrawals.userId, userId));
const planOf = async (userId: string) =>
  (
    await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
  )[0]!.status;
const topicsOf = async (withdrawalId: string) =>
  (
    await db
      .select()
      .from(outboxEvents)
      .where(sql`${outboxEvents.payload}->>'withdrawalId' = ${withdrawalId}`)
  ).map(({ topic }) => topic);

describe("withdrawing from a membership", () => {
  it("ends it at once and returns the days not used", async () => {
    const { user, subscription, payment } = await subscriber(6);
    expect(await getBalance(db, user.id)).toMatchObject({ available: 500 });
    const [contract] = await withdrawableContracts(stripe.billing, user.id);
    expect(contract).toMatchObject({
      item: "pro_monthly",
      paid: 900,
      refund: 720,
      stay: null,
    });
    await withdrawFromContract(stripe.billing, {
      ...statement(),
      userId: user.id,
      checkoutId: contract!.checkoutId,
    });
    expect(await settleWithdrawals(stripe.billing)).toBe(1);

    expect(subscription.status).toBe("canceled");
    expect(await planOf(user.id)).toBe("canceled");
    const [saved] = await withdrawalsOf(user.id);
    const key = `withdrawal:${saved!.id}`;
    expect(stripe.refunds.get(key)).toBe(payment!.charge.payment_intent.id);
    expect(stripe.refundAmounts.get(key)).toBe(720);
    expect(saved).toMatchObject({ name: "Ana Pop", refundAmount: 720 });
    expect(saved!.settledAt).not.toBeNull();
    // The bonus for that payment is gone too.
    expect(await getBalance(db, user.id)).toMatchObject({ available: 0 });
    expect(await topicsOf(saved!.id)).toEqual(["contract.withdrawn"]);
    expect(await auditPoints(db)).toEqual([]);

    // Nothing is left to withdraw from, or to pay twice.
    expect(await settleWithdrawals(stripe.billing)).toBe(0);
    expect(await withdrawableContracts(stripe.billing, user.id)).toEqual([]);
  });

  it("returns nothing in the trial, when nothing was paid", async () => {
    const { user, subscription } = await subscriber(null);
    const [contract] = await withdrawableContracts(stripe.billing, user.id);
    expect(contract).toMatchObject({ paid: 0, refund: 0, lastDay: null });
    await withdrawFromContract(stripe.billing, {
      ...statement(),
      userId: user.id,
      checkoutId: contract!.checkoutId,
    });
    await settleWithdrawals(stripe.billing);
    expect(subscription.status).toBe("canceled");
    expect(stripe.refunds.size).toBe(0);
  });

  it("is over after the 14 days, also when it renewed since", async () => {
    const { user, subscription } = await subscriber(31);
    await stripe.payInvoice(subscription, 900, daysAgo(1));
    expect(await withdrawableContracts(stripe.billing, user.id)).toEqual([]);
  });

  it("keeps the statement when Stripe is down, and settles it later", async () => {
    const { user, subscription } = await subscriber(0);
    const [contract] = await withdrawableContracts(stripe.billing, user.id);
    const input = {
      ...statement(),
      userId: user.id,
      checkoutId: contract!.checkoutId,
    };
    await withdrawFromContract(stripe.billing, input);
    stripe.down = true;
    expect(await settleWithdrawals(stripe.billing)).toBe(0);
    stripe.down = false;
    stripe.refundsFail = true;
    expect(await settleWithdrawals(stripe.billing)).toBe(0);
    stripe.refundsFail = false;
    // By now the subscription has ended, and only the money is missing.
    expect(subscription.status).toBe("canceled");
    expect(await settleWithdrawals(stripe.billing)).toBe(1);
    expect([...stripe.refundAmounts.values()]).toEqual([900]);
  });

  it("happens once when sent twice at the same moment", async () => {
    const { user } = await subscriber(2);
    const [contract] = await withdrawableContracts(stripe.billing, user.id);
    const input = {
      ...statement(),
      userId: user.id,
      checkoutId: contract!.checkoutId,
    };
    const results = await Promise.allSettled([
      withdrawFromContract(stripe.billing, input),
      withdrawFromContract(stripe.billing, input),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(await withdrawalsOf(user.id)).toHaveLength(1);
  });

  it("is refused for someone else's purchase", async () => {
    const { user } = await subscriber(2);
    const [contract] = await withdrawableContracts(stripe.billing, user.id);
    const other = await createMember();
    await expect(
      withdrawFromContract(stripe.billing, {
        ...statement(),
        userId: other.id,
        checkoutId: contract!.checkoutId,
      }),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });
    await settleWithdrawals(stripe.billing);
  });
});

describe("withdrawing from points bought for a stay", () => {
  it("cancels the stay and returns the full price", async () => {
    const { guest, exchangeId, session } = await paidStay();
    const [contract] = await withdrawableContracts(stripe.billing, guest.id);
    expect(contract).toMatchObject({
      item: "booking",
      paid: FULL_PRICE,
      refund: FULL_PRICE,
    });
    expect(contract!.stay!.city).toBeTruthy();
    await withdrawFromContract(stripe.billing, {
      ...statement(),
      userId: guest.id,
      checkoutId: contract!.checkoutId,
    });
    expect(await statusOf(exchangeId)).toBe("cancelled");
    expect(await settleWithdrawals(stripe.billing)).toBe(0);
    expect(await sendDueRefunds(stripe.billing)).toBe(1);
    expect([...stripe.refunds.values()]).toEqual([session.payment_intent]);
    expect(await getBalance(db, guest.id)).toEqual({ available: 0, held: 0 });
    expect(await auditPoints(db)).toEqual([]);
  });

  it("isn't possible once the first check-in is here", async () => {
    const { guest, exchangeId } = await paidStay();
    await db.execute(sql`
      update calendar_entries set check_in = current_date
      where exchange_id = ${exchangeId}::uuid
    `);
    expect(await withdrawableContracts(stripe.billing, guest.id)).toEqual([]);
  });

  it("isn't offered after the 14 days: cancelling still returns it all", async () => {
    const { guest } = await paidStay();
    expect(
      await withdrawableContracts(
        stripe.billing,
        guest.id,
        new Date(Date.now() + 25 * DAY),
      ),
    ).toEqual([]);
  });
});

describe("withdrawing without signing in", () => {
  const openFor = async (id: string) =>
    (await openWithdrawals(db)).find((one) => one.member?.id === id);

  it("waits for our team, then counts from when it was sent", async () => {
    const { user, subscription } = await subscriber(20);
    const staff = await createMember();
    // Sent on day 6, matched on day 20: past the 14 days, but in time.
    await sendWithdrawal(db, {
      ...statement(user.email),
      userId: null,
      details: "Swapyx Pro",
      now: daysAgo(14),
    });
    expect(await settleWithdrawals(stripe.billing)).toBe(0);
    const open = await openFor(user.id);
    expect(open).toMatchObject({
      details: "Swapyx Pro",
      member: { signedIn: false },
    });
    const [contract] = await withdrawableContracts(
      stripe.billing,
      user.id,
      open!.submittedAt,
    );
    const input = {
      withdrawalId: open!.id,
      checkoutId: contract!.checkoutId,
      staffId: staff.id,
    };
    await matchWithdrawal(stripe.billing, input);
    expect(await settleWithdrawals(stripe.billing)).toBe(1);
    expect(subscription.status).toBe("canceled");
    expect([...stripe.refundAmounts.values()]).toEqual([720]);
    expect(await topicsOf(open!.id)).toEqual([
      "contract.withdrawn",
      "contract.withdrawal_applied",
    ]);
    expect(await openFor(user.id)).toBeUndefined();
    await expect(matchWithdrawal(stripe.billing, input)).rejects.toMatchObject({
      code: "STATE_CHANGED",
    });
  });

  it("can be closed with a note, once", async () => {
    const user = await createMember();
    await sendWithdrawal(db, {
      ...statement(user.email),
      userId: null,
      details: "Something I never bought",
    });
    const { id: withdrawalId } = (await openFor(user.id))!;
    const close = (note: string) =>
      closeWithdrawal(db, { withdrawalId, staffId: user.id, note });
    await expect(close(" ")).rejects.toMatchObject({ code: "INVALID" });
    await close("No purchase; wrote back.");
    await expect(close("Again")).rejects.toMatchObject({
      code: "STATE_CHANGED",
    });
  });

  it("keeps the record when the account is erased", async () => {
    const user = await createMember();
    await sendWithdrawal(db, {
      ...statement(user.email),
      userId: user.id,
      details: "Swapyx Pro",
    });
    const [saved] = await withdrawalsOf(user.id);
    await db.delete(users).where(eq(users.id, user.id));
    const [kept] = await db
      .select()
      .from(contractWithdrawals)
      .where(eq(contractWithdrawals.id, saved!.id));
    expect(kept).toMatchObject({ userId: null, name: "Ana Pop" });
  });
});
