import "server-only";

import { hitRateLimit } from "@swapyx/core";
import { getDb } from "@swapyx/db";

export type RateLimitResult =
  { allowed: true } | { allowed: false; retryAfterSeconds: number };

/** How many requests each action allows per IP address (or per member, where
 *  the caller passes one), and per how long. */
const limits = {
  waitlist: { max: 5, windowSeconds: 600 },
  report: { max: 5, windowSeconds: 3600 },
  legal: { max: 10, windowSeconds: 600 },
  // Typing in the "Where" box and panning the map send many requests.
  search: { max: 120, windowSeconds: 60 },
  map: { max: 240, windowSeconds: 60 },
  places: { max: 240, windowSeconds: 60 },
  // Per member.
  avatar: { max: 20, windowSeconds: 600 },
  // Reads everything there is about a member.
  dataExport: { max: 5, windowSeconds: 3600 },
  sendMessage: { max: 30, windowSeconds: 60 },
} as const;

export type RateLimitedAction = keyof typeof limits;

/**
 * Counted in Postgres, so every serverless instance sees the same numbers.
 * If the database can't be reached we let the request through: the
 * request itself will then fail on the database anyway.
 */
export async function checkRateLimit(
  request: Request,
  action: RateLimitedAction,
  memberId?: string,
): Promise<RateLimitResult> {
  const { max, windowSeconds } = limits[action];
  try {
    return await hitRateLimit(
      getDb(),
      memberId ? `${action}:member:${memberId}` : rateLimitKey(request, action),
      max,
      windowSeconds,
    );
  } catch {
    return { allowed: true };
  }
}

/** Vercel sets x-forwarded-for itself, so clients cannot spoof it there. */
function rateLimitKey(request: Request, action: string): string {
  return `${action}:${clientIp(request) ?? "unknown"}`;
}

export function clientIp(request: Request): string | null {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}
