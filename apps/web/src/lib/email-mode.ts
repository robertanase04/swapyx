import "server-only";

/**
 * True while account e-mails are shown on screen instead of being sent, so
 * that sign-up can be tried before an e-mail provider is connected.
 *
 * Only a Vercel preview or a development server can do this. There is no
 * setting that turns it on: production, and any other built server, never
 * shows a confirmation link to the person who typed the address, because
 * that would let anyone confirm an address that isn't theirs.
 */
export function emailIsSimulated(): boolean {
  const { NODE_ENV, VERCEL_ENV } = process.env;
  const testVersion = VERCEL_ENV
    ? VERCEL_ENV === "preview" || VERCEL_ENV === "development"
    : NODE_ENV !== "production";
  return testVersion && !emailIsSent();
}

/** A provider is connected, so e-mails reach real inboxes. */
function emailIsSent(): boolean {
  return (process.env.EMAIL_PROVIDER || "log").toLowerCase() !== "log";
}

/**
 * New accounts need a confirmed address. Where that can't happen, sign-up
 * stays closed rather than leaving people waiting for an e-mail.
 */
export function signUpIsOpen(): boolean {
  return emailIsSent() || emailIsSimulated();
}
