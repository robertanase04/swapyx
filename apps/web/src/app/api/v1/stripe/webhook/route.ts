import { apiError } from "@/lib/api-response";
import { receiveWebhook } from "@/modules/billing/server";

/**
 * Stripe tells us here about payments, subscriptions, refunds and disputes.
 * Any answer other than 2xx makes Stripe send the event again later, so a
 * failure (a 500 from an error thrown below) is safe to leave to it.
 */
export async function POST(request: Request) {
  // The signature covers the exact bytes, so the body is read as text.
  const outcome = await receiveWebhook(
    await request.text(),
    request.headers.get("stripe-signature"),
  );
  if (outcome === "off") {
    return apiError(503, "internal_error", "Payments are not set up.");
  }
  if (outcome === "bad_signature") {
    return apiError(400, "validation_failed", "Bad signature.");
  }
  return Response.json({ data: { outcome } });
}
