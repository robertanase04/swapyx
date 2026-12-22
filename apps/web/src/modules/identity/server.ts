import "server-only";

import {
  currentCheck,
  deleteDuePhotos,
  identityEventRef,
  requireVerified,
  stripeIdentity,
  syncCheck,
  type Identity,
} from "@swapyx/identity";
import { getDb } from "@swapyx/db";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";

/**
 * Null without a provider. Works also while new checks are turned off, so
 * that results still arrive and photos are still deleted.
 */
export function getIdentity(): Identity | null {
  const stripe = getStripe();
  return stripe && { db: getDb(), providers: [stripeIdentity(stripe)] };
}

/**
 * Whether members can start a check. For real members someone has to turn
 * it on, after the legal steps; a test version with a test key needs nothing.
 */
export function identityIsOn(): boolean {
  const { IDENTITY_PROVIDER, NODE_ENV, STRIPE_SECRET_KEY, VERCEL_ENV } =
    process.env;
  if (!STRIPE_SECRET_KEY) return false;
  if (IDENTITY_PROVIDER) return IDENTITY_PROVIDER === "stripe";
  const testVersion = VERCEL_ENV
    ? VERCEL_ENV === "preview" || VERCEL_ENV === "development"
    : NODE_ENV !== "production";
  return testVersion && STRIPE_SECRET_KEY.includes("_test_");
}

/** Stops members who still have to verify, where that is required. */
export async function requireIdentity(memberId: string): Promise<void> {
  if (identityIsOn() && process.env.IDENTITY_REQUIRED === "true") {
    await requireVerified(getDb(), memberId);
  }
}

/** The member's check, with news from the provider if one is under way. */
export async function getIdentityCheck(memberId: string) {
  const db = getDb();
  const check = await currentCheck(db, memberId);
  const identity = getIdentity();
  // A failed check too: the member may be back from another try.
  const canChange =
    (check?.status === "pending" || check?.status === "rejected") &&
    !check.providerDataRequestedAt;
  if (!identity || !canChange) return check;
  try {
    await syncCheck(identity, check.provider, check.providerRef);
  } catch (error) {
    // The webhook will bring the result.
    console.error("Could not read an identity check", error);
    return check;
  }
  return currentCheck(db, memberId);
}

/** False for an event about something else. */
export async function applyIdentityEvent(
  event: Stripe.Event,
): Promise<boolean> {
  const ref = identityEventRef(event);
  const identity = getIdentity();
  if (!ref || !identity) return false;
  await syncCheck(identity, "stripe", ref);
  return true;
}

/** For the scheduler. */
export async function deletePhotosThatAreDue(): Promise<number> {
  const identity = getIdentity();
  return identity ? deleteDuePhotos(identity) : 0;
}
