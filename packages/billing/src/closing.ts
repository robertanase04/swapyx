import { inTransaction } from "@swapyx/core";
import { subscriptions, users } from "@swapyx/db";
import {
  and,
  eq,
  inArray,
  isNotNull,
  lte,
  ne,
  or,
  type SQL,
} from "drizzle-orm";
import Stripe from "stripe";
import type { Billing } from "./checkout";
import { syncSubscription } from "./sync";

/**
 * Makes sure a member who closes their account, or whom we suspended, isn't
 * charged again: a suspended one can't sign in to cancel. The subscription
 * stops renewing, and is cancelled once the time to come back after closing
 * is over. One whose last payment failed is cancelled at once, because
 * Stripe would keep trying the card.
 *
 * Coming back doesn't turn renewing on again: that is the member's choice.
 * Runs when an account starts to close or is suspended, and again from the
 * scheduled jobs, so a failure is only a delay. Returns how many it changed.
 */
export async function stopClosedSubscriptions(
  { db, stripe }: Billing,
  userId?: string,
  now: Date = new Date(),
): Promise<number> {
  const live = [
    inArray(users.status, ["pending_deletion", "suspended"]),
    isNotNull(subscriptions.stripeCustomerId),
    isNotNull(subscriptions.stripeSubscriptionId),
    ne(subscriptions.status, "canceled"),
    or(
      eq(subscriptions.cancelAtPeriodEnd, false),
      eq(subscriptions.status, "past_due"),
      lte(users.deleteAfter, now),
    ),
  ] as SQL[];
  const find = (id?: string) =>
    db
      .select({
        userId: subscriptions.userId,
        customerId: subscriptions.stripeCustomerId,
        subscriptionId: subscriptions.stripeSubscriptionId,
        status: subscriptions.status,
        deleteAfter: users.deleteAfter,
      })
      .from(subscriptions)
      .innerJoin(users, eq(users.id, subscriptions.userId))
      .where(and(...live, id ? eq(subscriptions.userId, id) : undefined));

  let stopped = 0;
  for (const found of await find(userId)) {
    const customerId = found.customerId!;
    const subscriptionId = found.subscriptionId!;
    const sync = () =>
      inTransaction(db, (tx) =>
        syncSubscription(tx, stripe, customerId, subscriptionId),
      );
    try {
      // Our record may be behind: Stripe refuses to cancel what has ended.
      await sync();
      const [row] = await find(found.userId);
      if (!row) continue;
      const over = row.deleteAfter !== null && row.deleteAfter <= now;
      if (row.status === "past_due" || over) {
        await stripe.subscriptions.cancel(subscriptionId);
      } else {
        await stripe.subscriptions.update(subscriptionId, {
          cancel_at_period_end: true,
        });
      }
      await sync();
      stopped++;
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "billing.closing_not_stopped",
          userId: found.userId,
          message: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  }
  return stopped;
}

/**
 * Deletes a member's customer at Stripe, with their address and saved cards.
 * Invoices and payments stay there, for accounting. Fine to repeat.
 */
export async function deleteCustomer(
  stripe: Stripe,
  customerId: string,
): Promise<void> {
  try {
    await stripe.customers.del(customerId);
  } catch (error) {
    const gone =
      error instanceof Stripe.errors.StripeError &&
      error.code === "resource_missing";
    if (!gone) throw error;
  }
}
