import "server-only";

import { DomainError, isDomainError } from "@swapyx/core";
import { createAuth, type Auth } from "@swapyx/auth";
import { updateCustomerEmail } from "@swapyx/billing";
import { getDb } from "@swapyx/db";
import { nextCookies } from "better-auth/next-js";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { cache } from "react";
import type { ActionResult } from "@/lib/action-result";
import { signUpIsOpen } from "@/lib/email-mode";
import { getKnown } from "@/lib/known-server";
import { siteUrl } from "@/lib/site-url";
import { getStripe } from "@/lib/stripe";
import { turnstileKeys } from "@/lib/turnstile";
import type { Member } from "@/modules/account";
import { loadMember } from "@/modules/account/server";
import { sendAccountMail } from "@/modules/notifications/server";

const globalForAuth = globalThis as typeof globalThis & { swapyxAuth?: Auth };

function pair(id?: string, secret?: string) {
  return id && secret ? { clientId: id, clientSecret: secret } : undefined;
}

/** Built on first use, so pages that don't sign anyone in need no secrets. */
export function getAuth(): Auth {
  if (globalForAuth.swapyxAuth) return globalForAuth.swapyxAuth;

  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error(
      "BETTER_AUTH_SECRET is not set. See apps/web/.env.example.",
    );
  }
  const env = process.env;
  globalForAuth.swapyxAuth = createAuth({
    db: getDb(),
    secret,
    baseURL: siteUrl(),
    sendMail: sendAccountMail,
    afterResponse: (work) => after(work),
    onEmailChanged: async (id, email) => {
      const stripe = getStripe();
      if (!stripe) return;
      // The address has changed whether or not Stripe answers.
      await updateCustomerEmail({ db: getDb(), stripe }, { id, email }).catch(
        (error: unknown) => {
          console.error("Could not update the address at Stripe", error);
        },
      );
    },
    signUp: signUpIsOpen(),
    turnstileSecret: turnstileKeys()?.secretKey,
    social: {
      google: pair(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET),
      apple: pair(env.APPLE_CLIENT_ID, env.APPLE_CLIENT_SECRET),
      linkedin: pair(env.LINKEDIN_CLIENT_ID, env.LINKEDIN_CLIENT_SECRET),
    },
    plugins: [nextCookies()],
  });
  return globalForAuth.swapyxAuth;
}

/** The signed-in member on the server, or null. */
export async function getSession() {
  return getAuth().api.getSession({ headers: await headers() });
}

/**
 * The signed-in member with what every page shows about them, or null.
 * Read once per request, however many components ask. A suspended member
 * counts as signed out, even with a session from before the suspension.
 */
export const getMember = cache(async (): Promise<Member | null> => {
  // Read first, so that Next renders these pages per request even in a
  // build that has no secrets.
  const requestHeaders = await headers();
  if (!process.env.BETTER_AUTH_SECRET || !process.env.DATABASE_URL) return null;
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const member = await loadMember(getDb(), session.user.id);
  return member && member.status !== "suspended" ? member : null;
});

/**
 * For pages that need a member: sends everyone else to sign in first, and
 * a member who hasn't accepted the Terms in force to those.
 */
export async function requireMember(path: string): Promise<Member> {
  const member = await getMember();
  if (!member) redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  if (!member.acceptedTerms) {
    redirect(`/legal/accept?next=${encodeURIComponent(path)}`);
  }
  return member;
}

/** For /admin. To everyone else those pages don't exist. */
export async function requireStaff(path: string): Promise<Member> {
  const member = await requireMember(path);
  if (!member.isStaff) notFound();
  return member;
}

/**
 * Runs a change on behalf of the signed-in member and redraws the page.
 * Rules the member ran into come back as text to show; anything else is a
 * bug, so it is logged and the member gets a general message.
 */
export async function asMember(
  change: (member: Member) => Promise<unknown>,
): Promise<ActionResult> {
  const member = await getMember();
  const failed = async (error: string): Promise<ActionResult> => ({
    ok: false,
    error: (await getKnown())(error),
  });
  if (!member) return failed("Sign in again to do this.");
  if (!member.acceptedTerms) {
    return failed("Accept our terms first: open your account to read them.");
  }
  try {
    await change(member);
  } catch (error) {
    if (isDomainError(error)) {
      // Such as an answer already given in another tab: show what is true now.
      if (error.code === "STATE_CHANGED") refresh();
      return failed(error.message);
    }
    console.error("Member action failed", error);
    return failed("Something went wrong. Try again.");
  }
  refresh();
  return { ok: true };
}

/** asMember for what commits them to something new: not while closing. */
export function asStayingMember(
  change: (member: Member) => Promise<unknown>,
): Promise<ActionResult> {
  return asMember((member) => {
    if (member.status === "pending_deletion") {
      throw new DomainError(
        "FORBIDDEN",
        "Your account is closing. To do this, keep it first under Account, Privacy.",
      );
    }
    return change(member);
  });
}

/** asMember for what only the Swapyx team may do. */
export function asStaff(
  change: (member: Member) => Promise<unknown>,
): Promise<ActionResult> {
  return asMember((member) => {
    if (!member.isStaff) {
      throw new DomainError("FORBIDDEN", "Only the Swapyx team can do this.");
    }
    return change(member);
  });
}
