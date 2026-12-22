/**
 * Where to go after signing in, from a ?next= in the address. Only pages of
 * this site: anything a browser could read as another site ("//evil.com",
 * "/\evil.com", "https://…") falls back to the search page.
 */
export function safeNext(next: unknown, fallback = "/explore"): string {
  if (typeof next !== "string" || !next.startsWith("/")) return fallback;
  try {
    const base = "http://swapyx.invalid";
    const url = new URL(next, base);
    return url.origin === base
      ? url.pathname + url.search + url.hash
      : fallback;
  } catch {
    return fallback;
  }
}
