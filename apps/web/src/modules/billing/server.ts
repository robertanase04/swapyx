import "server-only";

import {
  confirmCheckout,
  handleStripeEvent,
  loadPrices,
  type Billing,
  type Prices,
} from "@swapyx/billing";
import { getDb } from "@swapyx/db";
import type Stripe from "stripe";
import { applyIdentityEvent } from "@/modules/identity/server";
import { getStripe } from "@/lib/stripe";

/** Null until STRIPE_SECRET_KEY is set: then nothing is for sale. */
export function getBilling(): Billing | null {
  const stripe = getStripe();
  return stripe && { db: getDb(), stripe };
}

const PRICES_FOR_MS = 5 * 60_000;
let cached: { prices: Prices; until: number } | null = null;

/** Prices from Stripe, kept for five minutes. Null while nothing is for sale. */
export async function getPrices(): Promise<Prices | null> {
  const billing = getBilling();
  if (!billing) return null;
  if (cached && cached.until > Date.now()) return cached.prices;
  try {
    const prices = await loadPrices(billing.stripe);
    cached = { prices, until: Date.now() + PRICES_FOR_MS };
    return prices;
  } catch (error) {
    // The wallet still works without the shop; old prices beat none.
    console.error("Could not load prices from Stripe", error);
    return cached?.prices ?? null;
  }
}

/**
 * The state of a purchase the member just came back from. If Stripe can't
 * be reached the webhook will finish the work.
 */
export async function getPurchase(userId: string, checkoutId: string) {
  const billing = getBilling();
  if (!billing) return null;
  try {
    return await confirmCheckout(billing, userId, checkoutId);
  } catch (error) {
    console.error("Could not confirm a purchase", error);
    return null;
  }
}

export type WebhookOutcome = "applied" | "duplicate" | "bad_signature" | "off";

export async function receiveWebhook(
  body: string,
  signature: string | null,
): Promise<WebhookOutcome> {
  const billing = getBilling();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!billing || !secret) return "off";
  let event: Stripe.Event;
  try {
    event = billing.stripe.webhooks.constructEvent(
      body,
      signature ?? "",
      secret,
    );
  } catch {
    return "bad_signature";
  }
  if (await applyIdentityEvent(event)) return "applied";
  return (await handleStripeEvent(billing, event)) ? "applied" : "duplicate";
}
