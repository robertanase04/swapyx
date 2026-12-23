import "server-only";

import { membershipLevel } from "@swapyx/core";
import {
  confirmCheckout,
  firstPayment,
  handleStripeEvent,
  loadPrices,
  sendDueRefunds,
  settleWithdrawals,
  stopClosedSubscriptions,
  type Billing,
  type Prices,
} from "@swapyx/billing";
import { getDb } from "@swapyx/db";
import { after } from "next/server";
import type Stripe from "stripe";
import { applyIdentityEvent } from "@/modules/identity/server";
import { getStripe } from "@/lib/stripe";

/** Null until STRIPE_SECRET_KEY is set: then nothing is for sale. */
export function getBilling(): Billing | null {
  const stripe = getStripe();
  return stripe && { db: getDb(), stripe };
}

/**
 * Whether publishing, asking and confirming need a membership. Off until
 * someone turns it on, and never while there is no way to buy one.
 */
export function membershipIsRequired(): boolean {
  return process.env.MEMBERSHIP_REQUIRED === "true" && getBilling() !== null;
}

/** What the member's membership still lacks; null when nothing does. */
export async function missingMembership(
  userId: string,
  need: "trial" | "full",
): Promise<"start" | "pay" | null> {
  if (!membershipIsRequired()) return null;
  const level = await membershipLevel(getDb(), userId);
  if (level === "full" || level === need) return null;
  return level === "none" ? "start" : "pay";
}

/** For a member in their trial: the payment they can make now. */
export async function getFirstPayment(userId: string) {
  const billing = getBilling();
  if (!billing) return null;
  try {
    return await firstPayment(billing, userId);
  } catch (error) {
    console.error("Could not read a trial", error);
    return null;
  }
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
    const purchase = await confirmCheckout(billing, userId, checkoutId);
    if (purchase?.refundDueAt) after(settleRefunds);
    return purchase;
  } catch (error) {
    console.error("Could not confirm a purchase", error);
    return null;
  }
}

/**
 * Sends back the money of stays that won't happen. Never throws: what fails
 * now is sent by the next call or by the scheduled jobs.
 */
export async function settleRefunds(): Promise<number> {
  const billing = getBilling();
  if (!billing) return 0;
  try {
    return await sendDueRefunds(billing);
  } catch (error) {
    console.error("Could not send refunds", error);
    return 0;
  }
}

/**
 * Ends the contracts members withdrew from and returns their money. Never
 * throws: the scheduled jobs try again.
 */
export async function settleWithdrawn(): Promise<number> {
  const billing = getBilling();
  if (!billing) return 0;
  try {
    return await settleWithdrawals(billing);
  } catch (error) {
    console.error("Could not settle withdrawals", error);
    return 0;
  }
}

/**
 * Stops the payments of a member whose account is closing or suspended, or
 * of all of them. Never throws: the scheduled jobs try again.
 */
export async function settleClosedSubscriptions(
  userId?: string,
): Promise<number> {
  const billing = getBilling();
  if (!billing) return 0;
  try {
    return await stopClosedSubscriptions(billing, userId);
  } catch (error) {
    console.error("Could not stop subscriptions of closing accounts", error);
    return 0;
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
  const applied = await handleStripeEvent(billing, event);
  // A payment may have come too late for its stay.
  if (event.type.startsWith("checkout.")) after(settleRefunds);
  return applied ? "applied" : "duplicate";
}
