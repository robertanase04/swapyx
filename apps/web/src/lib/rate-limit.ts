import "server-only";

export type RateLimitResult =
  { allowed: true } | { allowed: false; retryAfterSeconds: number };

export interface RateLimiter {
  check(key: string): Promise<RateLimitResult>;
}

/**
 * Hook point: allows everything for now. Replace with a shared store such as
 * Upstash Redis before launch. An in-memory counter would not work, because
 * each serverless instance has its own memory.
 */
export const rateLimiter: RateLimiter = {
  async check() {
    return { allowed: true };
  },
};

/** Vercel sets x-forwarded-for itself, so clients cannot spoof it there. */
export function rateLimitKey(request: Request, action: string): string {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return `${action}:${ip || "unknown"}`;
}
