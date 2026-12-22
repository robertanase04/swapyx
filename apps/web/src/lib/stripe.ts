import "server-only";

import Stripe from "stripe";

let client: Stripe | null = null;

/** Null until STRIPE_SECRET_KEY is set. */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  client ??= new Stripe(key, { appInfo: { name: "Swapyx" } });
  return client;
}
