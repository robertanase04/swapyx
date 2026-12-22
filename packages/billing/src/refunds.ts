import { billingCheckouts } from "@swapyx/db";
import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import Stripe from "stripe";
import type { Billing } from "./checkout";

/**
 * Returns the money of bookings that won't happen. The points left the
 * wallet when refundDueAt was set. Runs right after a cancellation and again
 * from the scheduled jobs, so a failure is only a delay; the idempotency key
 * keeps two runs from paying twice.
 */
export async function sendDueRefunds(
  { db, stripe }: Billing,
  batch = 50,
): Promise<number> {
  const due = await db
    .select({
      id: billingCheckouts.id,
      paymentIntentId: billingCheckouts.stripePaymentIntentId,
    })
    .from(billingCheckouts)
    .where(
      and(
        isNotNull(billingCheckouts.refundDueAt),
        isNull(billingCheckouts.refundedAt),
        isNotNull(billingCheckouts.stripePaymentIntentId),
      ),
    )
    .orderBy(asc(billingCheckouts.refundDueAt))
    .limit(batch);

  let sent = 0;
  for (const { id, paymentIntentId } of due) {
    try {
      // No amount: whatever hasn't been returned yet.
      await stripe.refunds.create(
        { payment_intent: paymentIntentId!, metadata: { checkoutId: id } },
        { idempotencyKey: `refund:${id}` },
      );
    } catch (error) {
      const done =
        error instanceof Stripe.errors.StripeError &&
        error.code === "charge_already_refunded";
      if (!done) {
        console.error(
          JSON.stringify({
            event: "billing.refund_failed",
            checkoutId: id,
            message: error instanceof Error ? error.message : String(error),
          }),
        );
        continue;
      }
    }
    await db
      .update(billingCheckouts)
      .set({ refundedAt: new Date() })
      .where(eq(billingCheckouts.id, id));
    sent++;
  }
  return sent;
}
