import { authClient } from "@swapyx/auth/client";

/**
 * The address waiting for its confirmation, remembered in this tab only, so
 * the "check your inbox" page can name it without putting it in the link.
 */
const KEY = "swapyx.confirm_email";

export function rememberAddress(email: string) {
  try {
    sessionStorage.setItem(KEY, email);
  } catch {
    // Storage is blocked: the page asks for the address instead.
  }
}

export function rememberedAddress(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** A page of the sign-up flow that keeps where the member was going. */
export function withNext(path: string, next: string | null): string {
  return next ? `${path}?${new URLSearchParams({ next })}` : path;
}

/** The first steps, unless that is already where they were going. */
export function firstSteps(next: string | null): string {
  return next && /^\/welcome(?:\?|$)/.test(next)
    ? next
    : withNext("/welcome", next);
}

/** Signing in for the first time, which goes on to the first steps. */
export function firstSignIn(next: string | null): string {
  return withNext("/sign-in", firstSteps(next));
}

/** The "check your inbox" page, saying what went wrong. */
export function confirmAgain(
  problem: "link" | "unconfirmed",
  next: string | null,
): string {
  return `/verify-email?${new URLSearchParams({ problem, ...(next && { next }) })}`;
}

export function sendConfirmation(email: string, next: string | null) {
  return authClient.sendVerificationEmail({
    email,
    callbackURL: withNext("/email-confirmed", next),
  });
}
