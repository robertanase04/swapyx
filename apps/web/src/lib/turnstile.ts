import "server-only";

/**
 * Cloudflare Turnstile, the check that keeps bots out of the forms that send
 * e-mail to a typed address: sign-up and forgotten passwords. It is on
 * once both keys are set; the page and the server must agree, so one key
 * alone turns on neither.
 */
export function turnstileKeys() {
  const { TURNSTILE_SITE_KEY: siteKey, TURNSTILE_SECRET_KEY: secretKey } =
    process.env;
  return siteKey && secretKey ? { siteKey, secretKey } : null;
}
