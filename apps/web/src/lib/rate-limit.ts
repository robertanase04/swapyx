import "server-only";

export type RateLimitResult =
  { allowed: true } | { allowed: false; retryAfterSeconds: number };

/** Signups allowed per IP address, and per how long. */
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_TRACKED_KEYS = 10_000;

const attempts = new Map<string, { count: number; resetsAt: number }>();

/**
 * Counted in this server instance's memory, so an address that reaches
 * several instances gets more tries. That slows down a simple script; the
 * ceiling in modules/waitlist/service.ts is shared by all instances. The app
 * on `dev` counts in Postgres instead, in a table production doesn't have yet.
 */
export function checkRateLimit(key: string, now = Date.now()): RateLimitResult {
  if (attempts.size >= MAX_TRACKED_KEYS) {
    for (const [oldKey, entry] of attempts) {
      if (entry.resetsAt <= now) attempts.delete(oldKey);
    }
    // Still full of live entries: drop the oldest, so memory stays bounded.
    if (attempts.size >= MAX_TRACKED_KEYS) {
      attempts.delete(attempts.keys().next().value!);
    }
  }

  const entry = attempts.get(key);
  if (!entry || entry.resetsAt <= now) {
    attempts.delete(key);
    attempts.set(key, { count: 1, resetsAt: now + WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.resetsAt - now) / 1000),
    };
  }
  entry.count += 1;
  return { allowed: true };
}

/** Vercel sets x-forwarded-for itself, so clients cannot spoof it there. */
export function rateLimitKey(request: Request, action: string): string {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return `${action}:${ip || "unknown"}`;
}
