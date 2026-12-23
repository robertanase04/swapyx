import {
  acceptExchange,
  auditPoints,
  boughtNights,
  cancelExchange,
  expireRequests,
  getBalance,
  proposeDates,
  requestExchange,
  withdrawExchange,
} from "@swapyx/core";
import { billingCheckouts, exchanges, outboxEvents, users } from "@swapyx/db";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { confirmCheckout, sendDueRefunds } from "../src";
import {
  FakeStripe,
  awaitingPayment,
  createHome,
  createMember,
  day,
  db,
} from "./helpers";

let stripe: FakeStripe;
beforeEach(() => {
  stripe = new FakeStripe();
});

/** 10 nights at 500 points plus the fee, bought in full. */
const TOTAL = 5500;
const FULL_PRICE = 1100 * 5 + 4400 * 8;

const statusOf = async (exchangeId: string) => {
  const [row] = await db
    .select()
    .from(exchanges)
    .where(eq(exchanges.id, exchangeId));
  return row!.status;
};
const checkoutsOf = (exchangeId: string) =>
  db
    .select()
    .from(billingCheckouts)
    .where(eq(billingCheckouts.exchangeId, exchangeId))
    .orderBy(billingCheckouts.createdAt);
const topicsOf = async (exchangeId: string) => {
  const rows = await db
    .select()
    .from(outboxEvents)
    .where(sql`${outboxEvents.payload}->>'exchangeId' = ${exchangeId}`);
  return rows.map(({ topic }) => topic);
};
/** Pays, and tells us so. */
const pay = async (session: Parameters<FakeStripe["pay"]>[0]) => {
  const charge = stripe.pay(session);
  await stripe.send("checkout.session.completed", session);
  return charge;
};

describe("buying the points missing for a stay", () => {
  it("sells only what is missing, and the payment confirms the stay", async () => {
    const { guest, exchangeId } = await awaitingPayment(5000);
    expect(await statusOf(exchangeId)).toBe("requested");
    // 500 missing, all within the cheaper first fifth.
    const session = await stripe.openBooking(guest, exchangeId, 2500);
    expect(stripe.created[0]).toMatchObject({
      mode: "payment",
      automatic_tax: { enabled: true },
      invoice_creation: { enabled: true },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "eur",
            unit_amount: 2500,
            tax_behavior: "inclusive",
          },
        },
      ],
    });
    expect(await getBalance(db, guest.id)).toMatchObject({ available: 5000 });

    await pay(session);
    expect(await statusOf(exchangeId)).toBe("confirmed");
    expect(await getBalance(db, guest.id)).toEqual({
      available: 0,
      held: TOTAL,
    });
    expect(await boughtNights(db, guest.id)).toBeCloseTo(10 / 11);
    expect(await topicsOf(exchangeId)).toContain("exchange.confirmed");
    expect(await sendDueRefunds(stripe.billing)).toBe(0);
    expect(await auditPoints(db)).toEqual([]);
  });

  it("confirms once, through whichever door the news comes", async () => {
    const { guest, exchangeId } = await awaitingPayment();
    const session = await stripe.openBooking(guest, exchangeId, FULL_PRICE);
    stripe.pay(session);
    const { id } = (await checkoutsOf(exchangeId))[0]!;
    await Promise.all([
      stripe.send("checkout.session.completed", session),
      stripe.send("checkout.session.completed", session),
      confirmCheckout(stripe.billing, guest.id, id),
    ]);
    expect(await statusOf(exchangeId)).toBe("confirmed");
    expect(await getBalance(db, guest.id)).toEqual({
      available: 0,
      held: TOTAL,
    });
  });

  it("works when the webhook arrives before the session is saved", async () => {
    const { guest, exchangeId } = await awaitingPayment();
    stripe.onSessionCreated = async (session) => {
      await pay(session as never);
    };
    await stripe.openBooking(guest, exchangeId, FULL_PRICE);
    expect(await statusOf(exchangeId)).toBe("confirmed");
  });

  it("lets a guest pay at once for dates the host suggested", async () => {
    const { guest, host, exchangeId } = await awaitingPayment();
    await proposeDates(db, {
      exchangeId,
      memberId: host.id,
      offerNumber: 1,
      checkIn: day(60),
      checkOut: day(70),
      note: "",
      mayBuyPoints: true,
    });
    await pay(await stripe.openBooking(guest, exchangeId, FULL_PRICE));
    expect(await statusOf(exchangeId)).toBe("confirmed");
  });

  it("lets a host pay the difference in a swap, and refunds it", async () => {
    // Ten nights each: the guest's home is worth 700, the host's 500.
    const { host: guest, home: guestHome } = await createHome(700);
    const { host, home } = await createHome(500);
    const { exchangeId } = await requestExchange(db, {
      kind: "reciprocal",
      requesterId: guest.id,
      hostListingId: home.id,
      requesterListingId: guestHome.id,
      settleDifference: true,
      checkIn: day(30),
      checkOut: day(40),
      message: "Hi! I would love to swap homes for a while.",
      mayBuyPoints: true,
    });
    await pay(await stripe.openBooking(host, exchangeId, 440 * 5 + 1760 * 8));
    expect(await statusOf(exchangeId)).toBe("confirmed");
    expect(await getBalance(db, host.id)).toEqual({ available: 0, held: 2200 });
    // 2,000 points at 700 a night.
    expect(await boughtNights(db, host.id)).toBeCloseTo(2000 / 700, 4);

    await cancelExchange(db, {
      exchangeId,
      actorId: guest.id,
      reason: "Plans changed",
    });
    expect(await getBalance(db, host.id)).toEqual({ available: 0, held: 0 });
    expect(await sendDueRefunds(stripe.billing)).toBe(1);
    expect(await auditPoints(db)).toEqual([]);
  });

  it("sells nothing before the host agrees, to others, or at an old price", async () => {
    const { guest, host, home, exchangeId } = await awaitingPayment();
    await expect(
      stripe.openBooking(guest, exchangeId, 100),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });
    await expect(
      stripe.openBooking(host, exchangeId, FULL_PRICE),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });
    const other = await createMember();
    await expect(
      stripe.openBooking(other, exchangeId, FULL_PRICE),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const early = await requestExchange(db, {
      kind: "points",
      requesterId: other.id,
      hostListingId: home.id,
      checkIn: day(100),
      checkOut: day(110),
      message: "Hi! I would love to stay for a while.",
      mayBuyPoints: true,
    });
    await expect(
      stripe.openBooking(other, early.exchangeId, FULL_PRICE),
    ).rejects.toThrow("hasn't agreed");
    expect(stripe.created).toHaveLength(0);
  });

  it("closes the page left open when a new one starts", async () => {
    const { guest, exchangeId } = await awaitingPayment();
    const first = await stripe.openBooking(guest, exchangeId, FULL_PRICE);
    await stripe.openBooking(guest, exchangeId, FULL_PRICE);
    expect(first.status).toBe("expired");
  });

  it("stops at 30 bought nights in 12 months", async () => {
    const { guest, exchangeId } = await awaitingPayment(0, 25);
    await pay(
      await stripe.openBooking(guest, exchangeId, 2750 * 5 + 11000 * 8),
    );
    const { home } = await awaitingPayment();
    const ask = (nights: number) =>
      requestExchange(db, {
        kind: "points",
        requesterId: guest.id,
        hostListingId: home.id,
        checkIn: day(200),
        checkOut: day(200 + nights),
        message: "Hi! I would love to stay for a while.",
        mayBuyPoints: true,
      });
    await expect(ask(6)).rejects.toThrow("at most 30 nights");
    await ask(5);
  });
});

describe("when a paid stay can't happen", () => {
  async function returned(guestId: string, exchangeId: string) {
    expect(await getBalance(db, guestId)).toEqual({ available: 0, held: 0 });
    const [row] = await checkoutsOf(exchangeId);
    expect(row).toMatchObject({
      status: "paid",
      refundDueAt: expect.any(Date),
      refundedAt: null,
    });
    await sendDueRefunds(stripe.billing);
    expect(stripe.refunds.get(`refund:${row!.id}`)).toBe(
      row!.stripePaymentIntentId,
    );
    expect(await boughtNights(db, guestId)).toBe(0);
    expect(await auditPoints(db)).toEqual([]);
  }

  it("returns the money if the dates went to someone else", async () => {
    const { guest, host, home, exchangeId } = await awaitingPayment();
    // Dates the host only suggested aren't kept.
    await proposeDates(db, {
      exchangeId,
      memberId: host.id,
      offerNumber: 1,
      checkIn: day(60),
      checkOut: day(70),
      note: "",
      mayBuyPoints: true,
    });
    const session = await stripe.openBooking(guest, exchangeId, FULL_PRICE);
    const quicker = await createMember(TOTAL);
    const other = await requestExchange(db, {
      kind: "points",
      requesterId: quicker.id,
      hostListingId: home.id,
      checkIn: day(60),
      checkOut: day(70),
      message: "Hi! I would love to stay for a while.",
    });
    await acceptExchange(db, {
      exchangeId: other.exchangeId,
      memberId: host.id,
    });
    await pay(session);
    expect(await statusOf(exchangeId)).toBe("declined");
    expect(await topicsOf(exchangeId)).toContain("exchange.payment_returned");
    await returned(guest.id, exchangeId);
  });

  it("returns the money if the dates changed, or the guest withdrew", async () => {
    const changed = await awaitingPayment();
    const first = await stripe.openBooking(
      changed.guest,
      changed.exchangeId,
      FULL_PRICE,
    );
    await proposeDates(db, {
      exchangeId: changed.exchangeId,
      memberId: changed.guest.id,
      offerNumber: 1,
      checkIn: day(50),
      checkOut: day(60),
      note: "",
      mayBuyPoints: true,
    });
    await pay(first);
    expect(await statusOf(changed.exchangeId)).toBe("requested");
    await returned(changed.guest.id, changed.exchangeId);

    const gone = await awaitingPayment();
    const second = await stripe.openBooking(
      gone.guest,
      gone.exchangeId,
      FULL_PRICE,
    );
    await withdrawExchange(db, {
      exchangeId: gone.exchangeId,
      requesterId: gone.guest.id,
    });
    await pay(second);
    await returned(gone.guest.id, gone.exchangeId);
  });

  it("closes the request a day after the host's yes, and returns a late payment", async () => {
    const { guest, exchangeId } = await awaitingPayment();
    const session = await stripe.openBooking(guest, exchangeId, FULL_PRICE);
    await expireRequests(db, new Date(Date.now() + 23 * 3_600_000));
    expect(await statusOf(exchangeId)).toBe("requested");
    await expireRequests(db, new Date(Date.now() + 25 * 3_600_000));
    expect(await statusOf(exchangeId)).toBe("expired");
    await pay(session);
    await returned(guest.id, exchangeId);
  });

  it("returns only the second of two payments for one stay", async () => {
    const { guest, exchangeId } = await awaitingPayment();
    const first = await stripe.openBooking(guest, exchangeId, FULL_PRICE);
    const second = await stripe.openBooking(guest, exchangeId, FULL_PRICE);
    await pay(first);
    await pay(second);
    expect(await statusOf(exchangeId)).toBe("confirmed");
    expect(await getBalance(db, guest.id)).toEqual({
      available: 0,
      held: TOTAL,
    });
    const rows = await checkoutsOf(exchangeId);
    expect(rows.map((row) => row.refundDueAt !== null)).toEqual([false, true]);
  });

  it("returns the money of a member who closed their account", async () => {
    const { guest, exchangeId } = await awaitingPayment();
    const session = await stripe.openBooking(guest, exchangeId, FULL_PRICE);
    const { id } = (await checkoutsOf(exchangeId))[0]!;
    await db
      .update(billingCheckouts)
      .set({ userId: null })
      .where(eq(billingCheckouts.id, id));
    await pay(session);
    await sendDueRefunds(stripe.billing);
    expect(stripe.refunds.has(`refund:${id}`)).toBe(true);
    expect(await db.$count(users, eq(users.id, guest.id))).toBe(1);
  });
});

describe("cancelling a stay with bought points", () => {
  it("returns earned points as points and bought ones as money", async () => {
    const { guest, host, exchangeId } = await awaitingPayment(5000);
    const charge = await pay(await stripe.openBooking(guest, exchangeId, 2500));
    expect(
      await cancelExchange(db, {
        exchangeId,
        actorId: host.id,
        reason: "Plans changed",
      }),
    ).toEqual({ pointsReleased: 5000, pointsRefunded: 500 });
    expect(await getBalance(db, guest.id)).toEqual({
      available: 5000,
      held: 0,
    });

    // Stripe is down: nothing is lost, the next run sends it, once.
    stripe.refundsFail = true;
    expect(await sendDueRefunds(stripe.billing)).toBe(0);
    stripe.refundsFail = false;
    await sendDueRefunds(stripe.billing);
    await sendDueRefunds(stripe.billing);
    expect([...stripe.refunds.values()]).toContain(charge.payment_intent.id);

    // Stripe's own news about that refund takes no more points.
    charge.amount_refunded = charge.amount;
    await stripe.send("charge.refunded", charge);
    expect(await getBalance(db, guest.id)).toMatchObject({ available: 5000 });
    expect(await auditPoints(db)).toEqual([]);
  });
});
