import { subscriptions } from "@swapyx/db";
import { count, eq, isNotNull, sql } from "drizzle-orm";
import { DomainError } from "./errors";
import type { Executor, Tx } from "./tx";

/**
 * What a membership allows. Looking around, an account and a draft of a home
 * need none. Making a home public and asking for a stay need one, also in
 * its trial. Confirming a swap needs one that is paid, or the free months of
 * the first homes. Whether this applies at all is the caller's choice
 * (membershipIsRequired in apps/web).
 */
export type MembershipLevel = "none" | "trial" | "full";

/** The first homes made public bring their owner this many free months. */
export const FOUNDING_HOMES = 100;
export const FOUNDING_MONTHS = 6;

export async function membershipLevel(
  db: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<MembershipLevel> {
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  if (!row) return "none";
  if (row.freeUntil && row.freeUntil > now) return "full";
  if (row.plan !== "pro") return "none";
  switch (row.status) {
    case "active":
      return "full";
    case "trialing":
    // It may be the very first payment that failed.
    case "past_due":
      return "trial";
    default:
      return "none";
  }
}

export async function requireMembership(
  db: Executor,
  userId: string,
  need: "trial" | "full",
  now?: Date,
): Promise<void> {
  const level = await membershipLevel(db, userId, now);
  if (level === "full" || level === need) return;
  throw new DomainError(
    "MEMBERSHIP_REQUIRED",
    level === "none"
      ? "You need a membership for this. Start one under Account, Membership."
      : "This needs your membership's first payment. You can make it now under Account, Membership.",
  );
}

/** How many of the first homes' free memberships are left. */
export async function foundingHomesLeft(db: Executor): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(subscriptions)
    .where(isNotNull(subscriptions.foundingAt));
  return Math.max(0, FOUNDING_HOMES - row!.n);
}

/** Whether making a home public would bring this member the free months. */
export async function hasFoundingOffer(
  db: Executor,
  userId: string,
): Promise<boolean> {
  if ((await membershipLevel(db, userId)) !== "none") return false;
  const [row] = await db
    .select({ foundingAt: subscriptions.foundingAt })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  return !row?.foundingAt && (await foundingHomesLeft(db)) > 0;
}

/**
 * For a member who makes a home public: lets them, or gives them the free
 * months if they have no membership and some are left. Once per member.
 */
export async function membershipForPublishing(
  tx: Tx,
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  if ((await membershipLevel(tx, userId, now)) !== "none") return;
  // One at a time, so that the last place isn't given twice.
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('founding_homes'))`,
  );
  if ((await foundingHomesLeft(tx)) > 0) {
    const freeUntil = new Date(now);
    freeUntil.setUTCMonth(freeUntil.getUTCMonth() + FOUNDING_MONTHS);
    const given = await tx
      .insert(subscriptions)
      .values({ userId, foundingAt: now, freeUntil })
      .onConflictDoUpdate({
        target: subscriptions.userId,
        set: { foundingAt: now, freeUntil },
        setWhere: sql`${subscriptions.foundingAt} is null`,
      })
      .returning({ userId: subscriptions.userId });
    if (given.length > 0) return;
  }
  await requireMembership(tx, userId, "trial", now);
}
