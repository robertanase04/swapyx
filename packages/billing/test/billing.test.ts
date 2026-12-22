import {
  auditPoints,
  getBalance,
  grantPoints,
  inTransaction,
  postEntry,
} from "@swapyx/core";
import {
  billingCheckouts,
  pointsLedger,
  stripeEvents,
  subscriptions,
  users,
} from "@swapyx/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { beforeEach, describe, expect, it } from "vitest";
import {
  PRO_PRODUCT,
  confirmCheckout,
  endTrial,
  firstPayment,
  loadPrices,
  openPortal,
  startCheckout,
} from "../src";
import { FakeStripe, createMember, db } from "./helpers";

let stripe: FakeStripe;
beforeEach(() => {
  stripe = new FakeStripe();
});

const available = async (userId: string) =>
  (await getBalance(db, userId)).available;

async function checkoutOf(userId: string) {
  const rows = await db
    .select()
    .from(billingCheckouts)
    .where(eq(billingCheckouts.userId, userId))
    .orderBy(billingCheckouts.createdAt);
  return rows.at(-1)!;
}

async function planOf(userId: string) {
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  return row!;
}

describe("starting a purchase", () => {
  it("asks Stripe for tax, and grants nothing yet", async () => {
    const member = await createMember();
    await stripe.open(member, "pro_monthly");
    expect(stripe.created[0]).toMatchObject({
      mode: "subscription",
      automatic_tax: { enabled: true },
      line_items: [{ price: "price_pro_monthly", quantity: 1 }],
    });
    expect(stripe.created[0]).not.toHaveProperty("payment_method_types");
    expect(await checkoutOf(member.id)).toMatchObject({
      status: "pending",
      amount: 1900,
      immediateAccessAt: expect.any(Date),
    });
  });

  it("needs the request for immediate access", async () => {
    const member = await createMember();
    await expect(
      startCheckout(stripe.billing, {
        member,
        item: "pro_monthly",
        price: { priceId: "p", amount: 1900, currency: "eur" },
        immediateAccess: false,
        successUrl: () => "",
        cancelUrl: "",
      }),
    ).rejects.toMatchObject({ code: "INVALID" });
    expect(stripe.created).toHaveLength(0);
  });

  it("keeps one customer per member, also for two clicks at once", async () => {
    const member = await createMember();
    await Promise.allSettled([
      stripe.open(member, "pro_monthly"),
      stripe.open(member, "pro_yearly"),
    ]);
    await stripe.open(member, "pro_monthly");
    expect(stripe.created.length).toBeGreaterThan(1);
    expect(new Set(stripe.created.map((p) => p.customer)).size).toBe(1);
  });

  it("fails when a price is missing in Stripe", async () => {
    const empty = { prices: { list: async () => ({ data: [] }) } };
    await expect(loadPrices(empty as unknown as Stripe)).rejects.toThrow(
      "pro_monthly",
    );
  });
});

describe("points packs bought before they were dropped", () => {
  it("credits once, however often and through whichever door", async () => {
    const member = await createMember();
    const session = await stripe.openPack(member);
    stripe.pay(session);
    const { id } = await checkoutOf(member.id);
    const results = await Promise.all([
      stripe.send("checkout.session.completed", session, "evt_once"),
      stripe.send("checkout.session.completed", session, "evt_once"),
      stripe.send("checkout.session.completed", session),
      confirmCheckout(stripe.billing, member.id, id),
    ]);
    expect(results.filter((r) => r === true)).toHaveLength(2);
    expect(await available(member.id)).toBe(500);
    expect(await checkoutOf(member.id)).toMatchObject({ status: "paid" });
  });

  it("waits for a slow bank, and credits when the money arrives", async () => {
    const member = await createMember();
    const session = await stripe.openPack(member);
    session.status = "complete";
    await stripe.send("checkout.session.completed", session);
    expect(await checkoutOf(member.id)).toMatchObject({ status: "processing" });
    expect(await available(member.id)).toBe(0);
    stripe.pay(session);
    await stripe.send("checkout.session.async_payment_succeeded", session);
    expect(await available(member.id)).toBe(500);
  });

  it("records a failed bank payment and an abandoned page", async () => {
    const member = await createMember();
    const failed = await stripe.openPack(member);
    failed.status = "complete";
    await stripe.send("checkout.session.async_payment_failed", failed);
    expect(await checkoutOf(member.id)).toMatchObject({ status: "failed" });
    const left = await stripe.openPack(member);
    left.status = "expired";
    await stripe.send("checkout.session.expired", left);
    expect(await checkoutOf(member.id)).toMatchObject({ status: "expired" });
    expect(await available(member.id)).toBe(0);
  });

  it("refuses another amount, and leaves the event for the next delivery", async () => {
    const member = await createMember();
    const session = await stripe.openPack(member);
    stripe.pay(session);
    session.amount_total = 100;
    await expect(
      stripe.send("checkout.session.completed", session, "evt_amount"),
    ).rejects.toThrow("another amount");
    expect(await available(member.id)).toBe(0);
    const seen = await db
      .select()
      .from(stripeEvents)
      .where(eq(stripeEvents.id, "evt_amount"));
    expect(seen).toHaveLength(0);
  });

  it("skips sessions that are not ours", async () => {
    for (const reference of [null, "order-7", crypto.randomUUID()]) {
      const foreign = { id: "cs_other", client_reference_id: reference };
      expect(await stripe.send("checkout.session.completed", foreign)).toBe(
        true,
      );
    }
  });

  it("shows a checkout only to the member who started it", async () => {
    const member = await createMember();
    const stranger = await createMember();
    const session = await stripe.openPack(member);
    stripe.pay(session);
    const { id } = await checkoutOf(member.id);
    expect(await confirmCheckout(stripe.billing, stranger.id, id)).toBeNull();
    expect(await confirmCheckout(stripe.billing, member.id, "nope")).toBeNull();
    expect(await available(member.id)).toBe(0);
  });
});

describe("refunds and disputes", () => {
  async function bought(welcome = 0) {
    const member = await createMember(welcome);
    const session = await stripe.openPack(member);
    const charge = stripe.pay(session);
    await stripe.send("checkout.session.completed", session);
    return { member, charge, session };
  }

  it("takes back points in proportion, across several refunds", async () => {
    const { member, charge } = await bought();
    charge.amount_refunded = 950;
    await stripe.send("charge.refunded", charge);
    expect(await available(member.id)).toBe(250);
    // The same state again changes nothing.
    await stripe.send("charge.refunded", charge);
    expect(await available(member.id)).toBe(250);
    charge.amount_refunded = 1900;
    await stripe.send("charge.refunded", charge);
    expect(await available(member.id)).toBe(0);
  });

  it("never takes more than the member still has", async () => {
    const { member, charge } = await bought();
    await inTransaction(db, (tx) =>
      postEntry(tx, {
        userId: member.id,
        kind: "adjustment",
        amount: -400,
        description: "Spent",
        idempotencyKey: `spent:${member.id}`,
      }),
    );
    charge.amount_refunded = 1900;
    await stripe.send("charge.refunded", charge);
    expect(await available(member.id)).toBe(0);
    expect(await checkoutOf(member.id)).toMatchObject({ pointsReversed: 100 });
  });

  it("takes points during a dispute and returns them if we win", async () => {
    const { member, charge } = await bought(200);
    const dispute = { id: "dp_1", charge: charge.id, status: "needs_response" };
    stripe.disputes.set(dispute.id, dispute);
    await stripe.send("charge.dispute.created", dispute);
    expect(await available(member.id)).toBe(200);
    dispute.status = "won";
    await stripe.send("charge.dispute.closed", dispute);
    expect(await available(member.id)).toBe(700);
    expect(await checkoutOf(member.id)).toMatchObject({ pointsReversed: 0 });
  });

  it("asks for the refund again when the purchase isn't recorded yet", async () => {
    const member = await createMember();
    const session = await stripe.openPack(member);
    const charge = stripe.pay(session);
    charge.amount_refunded = 1900;
    await expect(
      stripe.send("charge.refunded", charge, "evt_early"),
    ).rejects.toThrow("not paid yet");
    await stripe.send("checkout.session.completed", session);
    expect(await stripe.send("charge.refunded", charge, "evt_early")).toBe(
      true,
    );
    expect(await available(member.id)).toBe(0);
  });
});

describe("Pro", () => {
  async function subscribed(overrides = {}) {
    const member = await createMember();
    const session = await stripe.open(member, "pro_monthly");
    const subscription = stripe.subscribe(session, overrides);
    await stripe.send("checkout.session.completed", session);
    return { member, session, subscription };
  }

  it("starts with one free trial per member", async () => {
    const { member, subscription } = await subscribed();
    expect(stripe.created[0]).toMatchObject({
      mode: "subscription",
      subscription_data: { trial_period_days: 30 },
    });
    expect(await planOf(member.id)).toMatchObject({
      plan: "pro",
      status: "trialing",
      stripeSubscriptionId: subscription.id,
      currentPeriodEnd: new Date(1_802_592_000 * 1000),
      trialUsedAt: expect.any(Date),
    });
    await expect(stripe.open(member, "pro_yearly")).rejects.toMatchObject({
      code: "STATE_CHANGED",
    });

    subscription.status = "canceled";
    await stripe.send("customer.subscription.deleted", subscription);
    expect(await planOf(member.id)).toMatchObject({ status: "canceled" });
    await stripe.open(member, "pro_yearly");
    expect(stripe.created.at(-1)!.subscription_data).toBeUndefined();
  });

  it("saves what Stripe says now, not what an old event says", async () => {
    const { member, subscription } = await subscribed();
    const old = structuredClone(subscription);
    subscription.status = "canceled";
    await stripe.send("customer.subscription.deleted", subscription);
    await stripe.send("customer.subscription.updated", old);
    expect(await planOf(member.id)).toMatchObject({ status: "canceled" });
  });

  it.each([
    ["past_due", "past_due"],
    ["unpaid", "canceled"],
    ["paused", "canceled"],
    ["incomplete", "canceled"],
  ])("treats %s as %s", async (theirs, ours) => {
    const { member, subscription } = await subscribed({ status: "active" });
    subscription.status = theirs;
    await stripe.send("invoice.payment_failed", {
      id: "in_1",
      customer: subscription.customer,
      parent: { subscription_details: { subscription: subscription.id } },
    });
    expect(await planOf(member.id)).toMatchObject({ status: ours });
  });

  it("shows a cancellation, whether a flag or a date", async () => {
    const { member, subscription } = await subscribed();
    Object.assign(subscription, { cancel_at: 1_801_000_000 });
    await stripe.send("customer.subscription.updated", subscription);
    expect(await planOf(member.id)).toMatchObject({
      cancelAtPeriodEnd: true,
      currentPeriodEnd: new Date(1_801_000_000 * 1000),
    });
    Object.assign(subscription, { cancel_at: null });
    await stripe.send("customer.subscription.updated", subscription);
    expect(await planOf(member.id)).toMatchObject({ cancelAtPeriodEnd: false });
  });

  it("closes the first page when a second one is opened", async () => {
    const member = await createMember();
    const first = await stripe.open(member, "pro_monthly");
    await stripe.open(member, "pro_yearly");
    expect(first.status).toBe("expired");
  });

  it("refuses a second page while the first payment is on its way", async () => {
    const member = await createMember();
    const first = await stripe.open(member, "pro_monthly");
    stripe.subscribe(first);
    await expect(stripe.open(member, "pro_yearly")).rejects.toMatchObject({
      code: "STATE_CHANGED",
    });
  });

  it("keeps the live subscription when an older one ends", async () => {
    const { member, subscription } = await subscribed();
    const older = stripe.subscribe(
      { id: "x", customer: subscription.customer },
      { status: "canceled" },
    );
    await stripe.send("customer.subscription.deleted", older);
    expect(await planOf(member.id)).toMatchObject({
      status: "trialing",
      stripeSubscriptionId: subscription.id,
    });
  });

  it("ignores other products and other customers", async () => {
    const { member, subscription } = await subscribed();
    const other = stripe.subscribe(
      { id: "x", customer: subscription.customer },
      { items: { data: [{ price: { product: "prod_other" } }] } },
    );
    await stripe.send("customer.subscription.created", other);
    const stranger = stripe.subscribe({ id: "y", customer: "cus_unknown" });
    await stripe.send("customer.subscription.created", stranger);
    expect(await planOf(member.id)).toMatchObject({
      stripeSubscriptionId: subscription.id,
    });
  });

  it("opens the portal only for members who paid before", async () => {
    const { member, subscription } = await subscribed();
    expect(await openPortal(stripe.billing, member.id, "/")).toContain(
      subscription.customer,
    );
    const stranger = await createMember();
    await expect(
      openPortal(stripe.billing, stranger.id, "/"),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("membership bonuses", () => {
  async function paying(card: string, interval = "month") {
    const member = await createMember();
    const session = await stripe.open(member, "pro_monthly");
    const subscription = stripe.subscribe(session, {
      status: "active",
      default_payment_method: { card: { fingerprint: card } },
      items: {
        data: [
          {
            price: { product: PRO_PRODUCT, recurring: { interval } },
            current_period_end: 1_802_592_000,
          },
        ],
      },
    });
    return { member, subscription };
  }
  const newCard = () => `card_${randomUUID()}`;

  it("gives nothing for a trial, then 500 once for real payments", async () => {
    const { member, subscription } = await paying(newCard());
    await stripe.payInvoice(subscription, 0);
    expect(await available(member.id)).toBe(0);
    const { invoice } = await stripe.payInvoice(subscription, 900);
    await stripe.send("invoice.paid", invoice);
    await stripe.payInvoice(subscription, 900);
    expect(await available(member.id)).toBe(500);
    const [entry] = await db
      .select()
      .from(pointsLedger)
      .where(eq(pointsLedger.userId, member.id));
    expect(entry!.expiresAt!.getTime()).toBeGreaterThan(
      Date.now() + 360 * 86_400_000,
    );
  });

  it("gives 500 more for the yearly plan, also after a monthly one", async () => {
    const yearly = await paying(newCard(), "year");
    await stripe.payInvoice(yearly.subscription, 7900);
    await stripe.payInvoice(yearly.subscription, 7900);
    expect(await available(yearly.member.id)).toBe(1000);

    const changed = await paying(newCard());
    await stripe.payInvoice(changed.subscription, 900);
    const items = changed.subscription.items as unknown as {
      data: { price: { recurring: { interval: string } } }[];
    };
    items.data[0]!.price.recurring.interval = "year";
    await stripe.payInvoice(changed.subscription, 7900);
    expect(await available(changed.member.id)).toBe(1000);
  });

  it("gives nothing to a second account on the same card, also at once or after the first is deleted", async () => {
    const card = newCard();
    const members = await Promise.all([paying(card), paying(card)]);
    await Promise.all(
      members.map(({ subscription }) => stripe.payInvoice(subscription, 900)),
    );
    const balances = await Promise.all(
      members.map(({ member }) => available(member.id)),
    );
    expect(balances.sort()).toEqual([0, 500]);

    for (const { member } of members) {
      await db.delete(users).where(eq(users.id, member.id));
    }
    const third = await paying(card);
    await stripe.payInvoice(third.subscription, 900);
    expect(await available(third.member.id)).toBe(0);
  });

  it("takes the bonus back once when its payment is refunded, not a later one's", async () => {
    const { member, subscription } = await paying(newCard());
    const first = await stripe.payInvoice(subscription, 900);
    const second = await stripe.payInvoice(subscription, 900);
    Object.assign(second.charge, { amount_refunded: 900, refunded: true });
    await stripe.send("charge.refunded", second.charge);
    expect(await available(member.id)).toBe(500);
    Object.assign(first.charge, { amount_refunded: 900, refunded: true });
    await stripe.send("charge.refunded", first.charge);
    await stripe.send("charge.refunded", first.charge);
    expect(await available(member.id)).toBe(0);
    await stripe.payInvoice(subscription, 900);
    expect(await available(member.id)).toBe(0);
  });
});

it("keeps the payment record of a deleted account", async () => {
  const member = await createMember();
  const session = await stripe.openPack(member);
  const { id } = await checkoutOf(member.id);
  await db.delete(users).where(eq(users.id, member.id));
  stripe.pay(session);
  await stripe.send("checkout.session.completed", session);
  const [row] = await db
    .select()
    .from(billingCheckouts)
    .where(eq(billingCheckouts.id, id));
  expect(row).toMatchObject({ userId: null, status: "paid" });
});

describe("paying before the trial ends", () => {
  async function inTrial() {
    const member = await createMember();
    const session = await stripe.open(member, "pro_monthly");
    stripe.subscribe(session);
    await stripe.send("checkout.session.completed", session);
    return member;
  }

  it("takes the first payment at the price shown", async () => {
    const member = await inTrial();
    expect(await firstPayment(stripe.billing, member.id)).toEqual({
      amount: 900,
      currency: "eur",
      yearly: false,
    });
    await expect(endTrial(stripe.billing, member.id, 700)).rejects.toThrow(
      "price has changed",
    );
    await endTrial(stripe.billing, member.id, 900);
    expect(await planOf(member.id)).toMatchObject({ status: "active" });
    await expect(
      endTrial(stripe.billing, member.id, 900),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });
  });

  it("leaves the trial alone when the card is refused", async () => {
    const member = await inTrial();
    stripe.cardDeclined = true;
    await expect(endTrial(stripe.billing, member.id, 900)).rejects.toThrow(
      "didn't accept",
    );
    expect(await planOf(member.id)).toMatchObject({ status: "trialing" });
  });
});

it("leaves every balance equal to its ledger", async () => {
  const member = await createMember();
  await grantPoints(db, {
    userId: member.id,
    kind: "welcome_bonus",
    amount: 5,
    description: "x",
    idempotencyKey: `x:${member.id}`,
  });
  expect(await auditPoints(db)).toEqual([]);
});
