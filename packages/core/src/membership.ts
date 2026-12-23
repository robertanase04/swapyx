import { subscriptions, type Database } from "@swapyx/db";
import { count, eq, isNotNull, sql } from "drizzle-orm";
import { DomainError } from "./errors";
import { enqueue } from "./outbox";
import { inTransaction, type Executor, type Tx } from "./tx";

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

// ── When it ends ────────────────────────────────────────────────────────

/** membershipLevel other than "none", in SQL for a subscriptions row `s`. */
const hasMembership = (now: Date) => sql`(
  coalesce(s.free_until > ${now.toISOString()}::timestamptz, false)
  or (s.plan = 'pro' and s.status <> 'canceled')
)`;

/**
 * Makes the homes public again that were hidden when their owner's
 * membership ended. Homes the owner paused stay paused.
 */
export async function showHomesAgain(
  tx: Executor,
  /** Only this owner's, and only if they have a membership; null for
   *  everyone's while none is required. */
  ownerId: string | null,
  now: Date = new Date(),
): Promise<number> {
  const { rowCount } = await tx.execute(sql`
    update listings l
    set status = 'published', membership_paused_at = null,
        version = version + 1, updated_at = now()
    where l.membership_paused_at is not null
      ${
        ownerId === null
          ? sql``
          : sql`and l.owner_id = ${ownerId}::uuid and exists (
              select 1 from subscriptions s
              where s.user_id = l.owner_id and ${hasMembership(now)}
            )`
      }
  `);
  return rowCount ?? 0;
}

/**
 * Hides the public homes of members whose membership ended, and tells them.
 * Agreed stays go ahead. A member who never had one is left alone: their
 * home was public before memberships were required. Run every few minutes;
 * it also brings back homes that should be public again, in case that was
 * missed when the membership started.
 */
export async function matchHomesToMemberships(
  db: Database,
  required: boolean,
  now: Date = new Date(),
): Promise<number> {
  if (!required) return showHomesAgain(db, null, now);
  return inTransaction(db, async (tx) => {
    const { rows: back } = await tx.execute<{ owner_id: string }>(sql`
      select distinct l.owner_id
      from listings l join subscriptions s on s.user_id = l.owner_id
      where l.membership_paused_at is not null and ${hasMembership(now)}
    `);
    let changed = 0;
    for (const { owner_id } of back) {
      changed += await showHomesAgain(tx, owner_id, now);
    }

    const { rows: hidden } = await tx.execute<{ owner_id: string }>(sql`
      update listings l
      set status = 'paused', membership_paused_at = ${now.toISOString()}::timestamptz,
          version = version + 1, updated_at = now()
      from subscriptions s
      where s.user_id = l.owner_id and l.status = 'published'
        and (s.free_until is not null or s.plan = 'pro')
        and not ${hasMembership(now)}
      returning l.owner_id
    `);
    for (const userId of new Set(hidden.map((row) => row.owner_id))) {
      await enqueue(tx, "membership.homes_hidden", { userId });
    }
    return changed + hidden.length;
  });
}

export type EndingMembership = {
  userId: string;
  endsAt: Date;
  /** The free months of one of the first homes, not a plan they cancelled. */
  free: boolean;
  /** Homes that will be hidden. */
  publicHomes: number;
};

/** Memberships that end by `until` and won't renew by themselves. */
export async function endingMemberships(
  db: Executor,
  until: Date,
  now: Date = new Date(),
): Promise<EndingMembership[]> {
  const { rows } = await db.execute<{
    user_id: string;
    ends_at: string;
    free: boolean;
    homes: number;
  }>(sql`
    select e.*, (select count(*)::int from listings l
                 where l.owner_id = e.user_id and l.status = 'published') as homes
    from (
      select s.user_id,
             greatest(s.free_until, p.ends_at) as ends_at,
             p.ends_at is null or coalesce(s.free_until > p.ends_at, false) as free
      from subscriptions s
      join users u on u.id = s.user_id and u.status = 'active'
      -- A plan that is running, and when it stops if it was cancelled.
      cross join lateral (
        select s.plan = 'pro' and s.status <> 'canceled' as running,
               case when s.plan = 'pro' and s.status <> 'canceled'
                      and s.cancel_at_period_end
                    then s.current_period_end end as ends_at
      ) p
      where not (p.running and p.ends_at is null)
    ) e
    where e.ends_at > ${now.toISOString()}::timestamptz
      and e.ends_at <= ${until.toISOString()}::timestamptz
    order by e.ends_at
  `);
  return rows.map((row) => ({
    userId: row.user_id,
    endsAt: new Date(row.ends_at),
    free: row.free,
    publicHomes: row.homes,
  }));
}
