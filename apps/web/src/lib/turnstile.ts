import "server-only";

/**
 * Cloudflare Turnstile, the check at sign-up that keeps bots out. It is on
 * once both keys are set; the page and the server must agree, so one key
 * alone turns on neither.
 */
export function turnstileKeys() {
  const { TURNSTILE_SITE_KEY: siteKey, TURNSTILE_SECRET_KEY: secretKey } =
    process.env;
  return siteKey && secretKey ? { siteKey, secretKey } : null;
}
