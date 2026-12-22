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

export function sendConfirmation(email: string, next: string | null) {
  return authClient.sendVerificationEmail({
    email,
    callbackURL: withNext("/welcome", next),
  });
}
