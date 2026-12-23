import {
  BONUS_POINTS,
  DomainError,
  acceptExchangeIn,
  bonusExpiry,
  enqueue,
  getBalance,
  inTransaction,
  isDomainError,
  postEntry,
  returnBoughtPoints,
  showHomesAgain,
  type Tx,
} from "@swapyx/core";
import {
  billingCheckouts,
  membershipBonuses,
  pointsAccounts,
  stripeEvents,
  subscriptions,
} from "@swapyx/db";
import { and, eq, isNull } from "drizzle-orm";
import Stripe from "stripe";
import { validate as isUuid } from "uuid";
import { PRO_PRODUCT } from "./catalog";
import type { Billing } from "./checkout";

/**
 * Brings our records in line with Stripe.
 *
 * Events arrive late, twice and out of order, so an event only says what to
 * look at. Each function locks our row first and then reads the object from
 * Stripe, so what is saved last is also what was read last.
 *
 * The Stripe account may sell other things: objects without a record here
 * are skipped.
 */

const idOf = (ref: string | { id: string } | null | undefined) =>
  typeof ref === "string" ? ref : (ref?.id ?? null);

const toDate = (seconds: number | null | undefined) =>
  seconds ? new Date(seconds * 1000) : null;

function log(event: string, details: Record<string, unknown>) {
  console.error(JSON.stringify({ event: `billing.${event}`, ...details }));
}

type SubscriptionStatus = (typeof subscriptions.$inferSelect)["status"];

/** Every status that gives no access counts as canceled. */
function toStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case "active":
    case "trialing":
    case "past_due":
      return status as SubscriptionStatus;
    default:
      return "canceled";
  }
}

export async function syncSubscription(
  tx: Tx,
  stripe: Stripe,
  customerId: string,
  subscriptionId: string,
): Promise<void> {
  const [row] = await tx
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.stripeCustomerId, customerId))
    .for("update");
  if (!row) return;

  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const item = subscription.items.data.find(
    ({ price }) => idOf(price.product) === PRO_PRODUCT,
  );
  if (!item) return;

  const status = toStatus(subscription.status);
  const other =
    row.stripeSubscriptionId !== null &&
    row.stripeSubscriptionId !== subscription.id;
  if (other && row.status !== "canceled") {
    // News about an older one changes nothing. Two live ones need a person:
    // the member is paying twice.
    if (status !== "canceled") {
      log("two_subscriptions", {
        userId: row.userId,
        kept: row.stripeSubscriptionId,
        extra: subscription.id,
      });
    }
    return;
  }
  // An old, ended subscription must not replace the record of a newer one.
  if (other && status === "canceled") return;

  await tx
    .update(subscriptions)
    .set({
      plan: "pro",
      status,
      stripeSubscriptionId: subscription.id,
      // Cancelling in the portal may set a date instead of the flag.
      currentPeriodEnd: toDate(
        subscription.cancel_at ?? item.current_period_end,
      ),
      cancelAtPeriodEnd:
        subscription.cancel_at_period_end || subscription.cancel_at !== null,
      trialUsedAt: row.trialUsedAt ?? toDate(subscription.trial_start),
    })
    .where(eq(subscriptions.userId, row.userId));
  // Homes hidden when an earlier membership ended. Hiding is a timed job.
  if (status !== "canceled") await showHomesAgain(tx, row.userId);
}

/**
 * Points for the first real payment, and for the first yearly one. A trial's
 * invoice is for nothing, so it gives nothing.
 */
async function grantMembershipBonuses(
  tx: Tx,
  stripe: Stripe,
  customerId: string,
  subscriptionId: string,
  invoiceId: string,
): Promise<void> {
  // The lock makes two invoices of one member wait for each other.
  const [row] = await tx
    .select({ userId: subscriptions.userId })
    .from(subscriptions)
    .where(eq(subscriptions.stripeCustomerId, customerId))
    .for("update");
  if (!row) return;
  const [invoice, subscription] = await Promise.all([
    stripe.invoices.retrieve(invoiceId),
    stripe.subscriptions.retrieve(subscriptionId, {
      expand: ["default_payment_method"],
    }),
  ]);
  const item = subscription.items.data.find(
    ({ price }) => idOf(price.product) === PRO_PRODUCT,
  );
  if (!item || invoice.status !== "paid" || invoice.amount_paid <= 0) return;

  const method =
    subscription.default_payment_method as Stripe.PaymentMethod | null;
  const card =
    method?.card?.fingerprint ?? method?.sepa_debit?.fingerprint ?? null;

  const bonuses = [
    { kind: "first_payment", description: "Bonus for your first payment" },
    ...(item.price.recurring?.interval === "year"
      ? [{ kind: "yearly", description: "Bonus for the yearly plan" } as const]
      : []),
  ] as const;
  for (const { kind, description } of bonuses) {
    const [bonus] = await tx
      .insert(membershipBonuses)
      .values({
        userId: row.userId,
        kind,
        card,
        invoiceId,
        points: BONUS_POINTS,
      })
      .onConflictDoNothing()
      .returning({ id: membershipBonuses.id });
    if (!bonus) continue;
    await postEntry(tx, {
      userId: row.userId,
      kind: "membership_bonus",
      amount: BONUS_POINTS,
      description,
      idempotencyKey: `membership_bonus:${bonus.id}`,
      expiresAt: bonusExpiry(new Date()),
    });
  }
}

/** Takes back the bonuses of a membership payment that was returned. */
async function reverseMembershipBonuses(
  tx: Tx,
  stripe: Stripe,
  charge: Stripe.Charge,
): Promise<void> {
  const paymentIntentId = idOf(charge.payment_intent);
  if (!paymentIntentId) return;
  if (!charge.refunded) {
    const { data } = await stripe.disputes.list({
      charge: charge.id,
      limit: 10,
    });
    if (!data.some(({ status }) => moneyWithdrawn(status))) return;
  }
  const { data: payments } = await stripe.invoicePayments.list({
    payment: { type: "payment_intent", payment_intent: paymentIntentId },
  });
  for (const payment of payments) {
    await returnBonusesOf(tx, idOf(payment.invoice)!);
  }
}

/** Takes back the bonuses an invoice brought, up to what is left of them. */
export async function returnBonusesOf(
  tx: Tx,
  invoiceId: string,
): Promise<void> {
  const returned = await tx
    .update(membershipBonuses)
    .set({ reversedAt: new Date() })
    .where(
      and(
        eq(membershipBonuses.invoiceId, invoiceId),
        isNull(membershipBonuses.reversedAt),
      ),
    )
    .returning();
  for (const { id, userId, points } of returned) {
    if (!userId) continue;
    await tx
      .select({ userId: pointsAccounts.userId })
      .from(pointsAccounts)
      .where(eq(pointsAccounts.userId, userId))
      .for("update");
    const { available } = await getBalance(tx, userId);
    const amount = Math.min(points, available);
    if (amount < points) {
      log("returned_bonus_already_spent", {
        userId,
        missing: points - amount,
      });
    }
    if (amount === 0) continue;
    await postEntry(tx, {
      userId,
      kind: "adjustment",
      amount: -amount,
      description: "Membership bonus returned with a refund",
      idempotencyKey: `membership_bonus:${id}:returned`,
    });
  }
}

/**
 * The points for a stay are paid: confirm it. If it can't happen any more
 * (the dates went to someone else, or the time ran out), the points leave
 * the wallet again and the money goes back.
 */
async function confirmBooking(
  tx: Tx,
  booking: {
    checkoutId: string;
    exchangeId: string;
    payerId: string;
    offerNumber: number;
  },
): Promise<void> {
  try {
    // A savepoint: a refusal undoes the confirmation, not the payment.
    await tx.transaction((inner) =>
      acceptExchangeIn(inner, {
        exchangeId: booking.exchangeId,
        memberId: booking.payerId,
        offerNumber: booking.offerNumber,
      }),
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    log("booking_not_confirmed", {
      exchangeId: booking.exchangeId,
      reason: error.code,
    });
    await returnBoughtPoints(tx, booking.exchangeId, booking.checkoutId);
    await enqueue(tx, "exchange.payment_returned", {
      exchangeId: booking.exchangeId,
      checkoutId: booking.checkoutId,
    });
  }
}

async function syncCheckout(
  tx: Tx,
  stripe: Stripe,
  checkoutId: string | null,
  sessionId: string,
  paymentFailed = false,
): Promise<void> {
  if (!checkoutId || !isUuid(checkoutId)) return;
  const [row] = await tx
    .select()
    .from(billingCheckouts)
    .where(eq(billingCheckouts.id, checkoutId))
    .for("update");
  if (!row || row.status === "paid") return;

  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (
    session.client_reference_id !== row.id ||
    (row.stripeSessionId !== null && row.stripeSessionId !== session.id)
  ) {
    throw new Error(`Session ${session.id} is not for checkout ${row.id}.`);
  }
  const save = (change: Partial<typeof billingCheckouts.$inferInsert>) =>
    tx
      .update(billingCheckouts)
      .set({ stripeSessionId: session.id, ...change })
      .where(eq(billingCheckouts.id, row.id));

  if (session.status === "expired") {
    await save({ status: "expired" });
    return;
  }
  if (session.status !== "complete") return;
  if (session.payment_status === "unpaid") {
    await save({ status: paymentFailed ? "failed" : "processing" });
    return;
  }

  if (row.points > 0) {
    if (
      session.amount_total !== row.amount ||
      session.currency !== row.currency
    ) {
      throw new Error(`Session ${session.id} was paid with another amount.`);
    }
    if (row.userId) {
      await postEntry(tx, {
        userId: row.userId,
        kind: "purchase",
        amount: row.points,
        description: `Bought ${row.points.toLocaleString("en")} points`,
        idempotencyKey: `checkout:${row.id}`,
      });
    } else {
      log("paid_after_account_deleted", { checkoutId: row.id });
    }
  }
  await save({
    status: "paid",
    paidAt: new Date(),
    // Nobody is left to stay: the money goes back.
    refundDueAt: row.exchangeId && !row.userId ? new Date() : null,
    stripePaymentIntentId: idOf(session.payment_intent),
  });
  if (row.exchangeId && row.userId) {
    await confirmBooking(tx, {
      checkoutId: row.id,
      exchangeId: row.exchangeId,
      payerId: row.userId,
      offerNumber: row.offerNumber!,
    });
  }

  const customerId = idOf(session.customer);
  const subscriptionId = idOf(session.subscription);
  if (customerId && subscriptionId) {
    await syncSubscription(tx, stripe, customerId, subscriptionId);
  }
}

/** Whether the bank has taken the money back, at least for now. */
function moneyWithdrawn(status: Stripe.Dispute.Status): boolean {
  return (
    status !== "won" && status !== "prevented" && !status.startsWith("warning_")
  );
}

/**
 * Takes back points in proportion to the money returned. Points already
 * spent stay spent, so a balance never goes below zero; the difference is
 * logged for a person to look at.
 */
async function reversePoints(
  tx: Tx,
  stripe: Stripe,
  eventId: string,
  chargeId: string,
  dispute?: Stripe.Dispute,
): Promise<void> {
  // The payment never changes; how much of it was returned does.
  const first = await stripe.charges.retrieve(chargeId, {
    expand: ["payment_intent"],
  });
  const payment = first.payment_intent as Stripe.PaymentIntent | null;
  const checkoutId = payment?.metadata.checkoutId;
  if (!checkoutId || !isUuid(checkoutId)) {
    if (dispute) {
      log("dispute", { chargeId, dispute: dispute.id, status: dispute.status });
    }
    await reverseMembershipBonuses(tx, stripe, first);
    return;
  }
  const [row] = await tx
    .select()
    .from(billingCheckouts)
    .where(eq(billingCheckouts.id, checkoutId))
    .for("update");
  if (!row) return;
  if (row.status !== "paid" || row.stripePaymentIntentId !== payment.id) {
    // The purchase itself isn't recorded yet. Stripe sends this again.
    throw new Error(`Checkout ${row.id} is not paid yet.`);
  }

  const [charge, disputes] = await Promise.all([
    stripe.charges.retrieve(chargeId),
    stripe.disputes.list({ charge: chargeId, limit: 10 }),
  ]);
  const disputed = disputes.data.some(({ status }) => moneyWithdrawn(status));
  if (dispute) {
    log("dispute", {
      checkoutId: row.id,
      dispute: dispute.id,
      status: dispute.status,
    });
  }
  const target = disputed
    ? row.points
    : Math.round((row.points * charge.amount_refunded) / charge.amount);
  const change = target - row.pointsReversed;
  if (change === 0 || !row.userId) return;

  let reversed = change;
  if (change > 0) {
    await tx
      .select({ userId: pointsAccounts.userId })
      .from(pointsAccounts)
      .where(eq(pointsAccounts.userId, row.userId))
      .for("update");
    const { available } = await getBalance(tx, row.userId);
    reversed = Math.min(change, available);
    if (reversed < change) {
      log("refunded_points_already_spent", {
        checkoutId: row.id,
        missing: change - reversed,
      });
    }
  }
  if (reversed === 0) return;
  await postEntry(tx, {
    userId: row.userId,
    kind: reversed > 0 ? "refund" : "adjustment",
    amount: -reversed,
    description:
      reversed > 0
        ? "Points returned with a refund"
        : "Points given back after a payment dispute",
    idempotencyKey: `stripe:${eventId}`,
  });
  await tx
    .update(billingCheckouts)
    .set({ pointsReversed: row.pointsReversed + reversed })
    .where(eq(billingCheckouts.id, row.id));
}

/** What the first payment of a member in their trial would be. */
export async function firstPayment(
  { db, stripe }: Billing,
  userId: string,
): Promise<{ amount: number; currency: string; yearly: boolean } | null> {
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  if (row?.status !== "trialing" || !row.stripeSubscriptionId) return null;
  const subscription = await stripe.subscriptions.retrieve(
    row.stripeSubscriptionId,
  );
  const price = subscription.items.data[0]?.price;
  if (subscription.status !== "trialing" || !price?.unit_amount) return null;
  return {
    amount: price.unit_amount,
    currency: price.currency,
    yearly: price.recurring?.interval === "year",
  };
}

/**
 * Ends a trial now and takes the first payment from the saved card. If the
 * bank refuses, or wants the member to confirm it, nothing changes.
 */
export async function endTrial(
  billing: Billing,
  userId: string,
  /** The price on their screen, in cents. */
  amountShown: number,
): Promise<void> {
  const { db, stripe } = billing;
  const due = await firstPayment(billing, userId);
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  if (!due || !row?.stripeSubscriptionId || !row.stripeCustomerId) {
    throw new DomainError("STATE_CHANGED", "Your trial has already ended.");
  }
  if (due.amount !== amountShown) {
    throw new DomainError("STATE_CHANGED", "The price has changed.");
  }
  try {
    await stripe.subscriptions.update(row.stripeSubscriptionId, {
      trial_end: "now",
      payment_behavior: "error_if_incomplete",
      // They want to stay, also if they had cancelled during the trial.
      cancel_at_period_end: false,
    });
  } catch (error) {
    if (error instanceof Stripe.errors.StripeCardError) {
      throw new DomainError(
        "INVALID",
        "Your bank didn't accept the payment. Try another card under Manage or cancel plan.",
      );
    }
    throw error;
  }
  // The bonus comes with Stripe's news about the invoice.
  await inTransaction(db, (tx) =>
    syncSubscription(
      tx,
      stripe,
      row.stripeCustomerId!,
      row.stripeSubscriptionId!,
    ),
  );
}

/** The events the webhook endpoint in Stripe should send. */
export const webhookEvents = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.updated",
  "charge.dispute.closed",
] as const satisfies Stripe.WebhookEndpointCreateParams.EnabledEvent[];

/**
 * Applies one verified event. The event is marked as done in the same
 * transaction, so a failure leaves nothing behind and Stripe's next
 * delivery starts over. Returns false for an event already applied.
 */
export function handleStripeEvent(
  { db, stripe }: Billing,
  event: Stripe.Event,
): Promise<boolean> {
  return inTransaction(db, async (tx) => {
    const fresh = await tx
      .insert(stripeEvents)
      .values({ id: event.id, type: event.type })
      .onConflictDoNothing()
      .returning({ id: stripeEvents.id });
    if (fresh.length === 0) return false;

    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
      case "checkout.session.async_payment_failed":
      case "checkout.session.expired": {
        const session = event.data.object;
        await syncCheckout(
          tx,
          stripe,
          session.client_reference_id,
          session.id,
          event.type === "checkout.session.async_payment_failed",
        );
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed": {
        const { id, customer } = event.data.object;
        await syncSubscription(tx, stripe, idOf(customer)!, id);
        break;
      }
      case "invoice.paid":
      case "invoice.payment_failed": {
        const { id, customer, parent } = event.data.object;
        const customerId = idOf(customer);
        const subscriptionId = idOf(parent?.subscription_details?.subscription);
        if (customerId && subscriptionId) {
          await syncSubscription(tx, stripe, customerId, subscriptionId);
          if (event.type === "invoice.paid") {
            await grantMembershipBonuses(
              tx,
              stripe,
              customerId,
              subscriptionId,
              id,
            );
          }
        }
        break;
      }
      case "charge.refunded":
        await reversePoints(tx, stripe, event.id, event.data.object.id);
        break;
      case "charge.dispute.created":
      case "charge.dispute.updated":
      case "charge.dispute.closed": {
        const dispute = event.data.object;
        const chargeId = idOf(dispute.charge)!;
        await reversePoints(tx, stripe, event.id, chargeId, dispute);
        break;
      }
    }
    return true;
  });
}

/**
 * For the page Stripe returns the member to, so they don't have to wait for
 * the webhook. Whichever comes second finds the work done. Only their own
 * checkouts; returns null for any other id.
 */
export async function confirmCheckout(
  { db, stripe }: Billing,
  userId: string,
  checkoutId: string,
): Promise<{
  status: string;
  item: string;
  /** Set when the stay couldn't be confirmed and the money goes back. */
  refundDueAt: Date | null;
} | null> {
  if (!isUuid(checkoutId)) return null;
  const read = async () => {
    const [row] = await db
      .select()
      .from(billingCheckouts)
      .where(eq(billingCheckouts.id, checkoutId));
    return row?.userId === userId ? row : null;
  };
  const row = await read();
  if (!row?.stripeSessionId) return row;
  if (row.status === "pending" || row.status === "processing") {
    await inTransaction(db, (tx) =>
      syncCheckout(tx, stripe, row.id, row.stripeSessionId!),
    );
  }
  return read();
}
