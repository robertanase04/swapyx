import { getDb, waitlistSignups } from "@swapyx/db";
import type { WaitlistSignup } from "@swapyx/validation";

/**
 * Idempotent on email: a repeat signup keeps the first answers. Overwriting
 * them would let anyone who knows an address change someone else's entry.
 */
export async function joinWaitlist(
  signup: WaitlistSignup,
): Promise<{ created: boolean }> {
  const inserted = await getDb()
    .insert(waitlistSignups)
    .values(signup)
    .onConflictDoNothing({ target: waitlistSignups.email })
    .returning({ id: waitlistSignups.id });

  return { created: inserted.length > 0 };
}
