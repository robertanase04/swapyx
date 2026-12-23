import { countWaitlistSignupsSince, getDb, waitlistSignups } from "@swapyx/db";
import type { WaitlistSignup } from "@swapyx/validation";

/**
 * New signups accepted in ten minutes, from everyone together. Far above a
 * good launch day, and low enough that a script can't flood the list.
 */
const MAX_RECENT_SIGNUPS = 300;
const RECENT_MS = 10 * 60 * 1000;

/**
 * Idempotent on email: a repeat signup keeps the first answers. Overwriting
 * them would let anyone who knows an address change someone else's entry.
 */
export async function joinWaitlist(
  signup: WaitlistSignup,
): Promise<"created" | "already_joined" | "too_busy"> {
  const recent = await countWaitlistSignupsSince(
    new Date(Date.now() - RECENT_MS),
  );
  if (recent >= MAX_RECENT_SIGNUPS) return "too_busy";

  const inserted = await getDb()
    .insert(waitlistSignups)
    .values(signup)
    .onConflictDoNothing({ target: waitlistSignups.email })
    .returning({ id: waitlistSignups.id });

  return inserted.length > 0 ? "created" : "already_joined";
}
