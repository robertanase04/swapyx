import {
  contentReports,
  listings,
  pointsLedger,
  users,
  type Database,
} from "@swapyx/db";
import type { ReportCategory } from "@swapyx/validation";
import { and, desc, eq, sql } from "drizzle-orm";
import { DomainError } from "./errors";
import { getBalance, postEntry } from "./points";
import { pointsCoverage, type PointsCoverage } from "./points-coverage";
import { requireStaff } from "./staff";
import { inTransaction, type Executor } from "./tx";

/** What the team sees and does about members and the whole site. */

// ── The whole site ──────────────────────────────────────────────────────

export type SiteNumbers = {
  members: number;
  /** Of them, joined in the last 7 days. */
  newMembers: number;
  publicHomes: number;
  verifiedHomes: number;
  /** Requests waiting for an answer. */
  openRequests: number;
  /** Agreed stays that haven't ended. */
  agreedStays: number;
  finishedSwaps: number;
  memberships: { paid: number; trial: number; free: number };
  coverage: PointsCoverage;
};

export async function siteNumbers(
  db: Executor,
  now: Date = new Date(),
): Promise<SiteNumbers> {
  const at = now.toISOString();
  const { rows } = await db.execute<{
    members: number;
    new_members: number;
    public_homes: number;
    verified_homes: number;
    open_requests: number;
    agreed: number;
    finished: number;
    paid: number;
    trial: number;
    free: number;
  }>(sql`
    select m.members, m.new_members, h.public_homes, h.verified_homes,
           e.open_requests, e.agreed, e.finished, s.paid, s.trial, s.free
    from (
      select count(*)::int as members,
             count(*) filter (where created_at > ${at}::timestamptz - interval '7 days')::int as new_members
      from users where status = 'active' and not is_staff
    ) m, (
      select count(*)::int as public_homes,
             count(*) filter (where l.verified_at is not null)::int as verified_homes
      from listings l join users u on u.id = l.owner_id
      where l.status = 'published' and u.status = 'active'
    ) h, (
      select count(*) filter (where status = 'requested' and expires_at > ${at}::timestamptz)::int as open_requests,
             count(*) filter (where status = 'confirmed')::int as agreed,
             count(*) filter (where status = 'completed')::int as finished
      from exchanges
    ) e, (
      select count(*) filter (where s.plan = 'pro' and s.status in ('active', 'past_due'))::int as paid,
             count(*) filter (where s.plan = 'pro' and s.status = 'trialing')::int as trial,
             count(*) filter (where s.free_until > ${at}::timestamptz
               and not (s.plan = 'pro' and s.status <> 'canceled'))::int as free
      from subscriptions s join users u on u.id = s.user_id
      where u.status = 'active'
    ) s
  `);
  const row = rows[0]!;
  return {
    members: row.members,
    newMembers: row.new_members,
    publicHomes: row.public_homes,
    verifiedHomes: row.verified_homes,
    openRequests: row.open_requests,
    agreedStays: row.agreed,
    finishedSwaps: row.finished,
    memberships: { paid: row.paid, trial: row.trial, free: row.free },
    coverage: await pointsCoverage(db, now),
  };
}

// ── Members ─────────────────────────────────────────────────────────────

export type MemberSummary = {
  id: string;
  name: string;
  email: string;
  status: "active" | "suspended" | "pending_deletion";
  isStaff: boolean;
  joinedAt: Date;
  homes: number;
};

/** By name or e-mail; everyone, newest first, without a search. */
export async function findMembers(
  db: Executor,
  search: string,
  limit = 50,
): Promise<MemberSummary[]> {
  const words = search
    .trim()
    .toLowerCase()
    .replace(/[\\%_]/g, "\\$&");
  const pattern = `%${words}%`;
  const { rows } = await db.execute<{
    id: string;
    name: string;
    email: string;
    status: MemberSummary["status"];
    is_staff: boolean;
    created_at: string;
    homes: number;
  }>(sql`
    select u.id, u.email, u.status, u.is_staff, u.created_at,
           coalesce(p.display_name, split_part(u.email, '@', 1)) as name,
           (select count(*)::int from listings l
             where l.owner_id = u.id and l.status <> 'archived') as homes
    from users u left join user_profiles p on p.user_id = u.id
    -- As text: what is left of an erased account isn't a member.
    where u.status::text <> 'erased'
      ${
        words
          ? sql`and (u.email like ${pattern}
              or swapyx_unaccent(lower(p.display_name)) like swapyx_unaccent(${pattern}))`
          : sql``
      }
    order by u.created_at desc, u.id desc
    limit ${limit}
  `);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    status: row.status,
    isStaff: row.is_staff,
    joinedAt: new Date(row.created_at),
    homes: row.homes,
  }));
}

export type MemberDetail = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  status: MemberSummary["status"];
  isStaff: boolean;
  joinedAt: Date;
  lastSeenAt: Date | null;
  idVerified: boolean;
  membership: {
    plan: "free" | "pro";
    status: string;
    until: Date | null;
    endsThen: boolean;
    freeUntil: Date | null;
  } | null;
  homes: {
    id: string;
    title: string;
    city: string;
    status: string;
    hidden: boolean;
    verifiedAt: Date | null;
  }[];
  swaps: { open: number; agreed: number; finished: number; cancelled: number };
  points: { available: number; held: number };
  ledger: {
    id: string;
    amount: number;
    description: string;
    createdAt: Date;
  }[];
  reports: {
    id: string;
    category: ReportCategory;
    status: string;
    createdAt: Date;
  }[];
  reportsSent: number;
};

/** Nothing here opens their messages: that takes a report. */
export async function getMemberDetail(
  db: Executor,
  memberId: string,
): Promise<MemberDetail | null> {
  const { rows } = await db.execute<{
    id: string;
    name: string;
    email: string;
    email_verified: boolean;
    status: MemberSummary["status"];
    is_staff: boolean;
    created_at: string;
    last_seen: string | null;
    id_verified: boolean;
    plan: "free" | "pro" | null;
    plan_status: string | null;
    current_period_end: string | null;
    cancel_at_period_end: boolean | null;
    free_until: string | null;
    open: number;
    agreed: number;
    finished: number;
    cancelled: number;
    reports_sent: number;
  }>(sql`
    select u.id, u.email, u.email_verified, u.status, u.is_staff, u.created_at,
           coalesce(p.display_name, split_part(u.email, '@', 1)) as name,
           (select max(s.updated_at) from sessions s where s.user_id = u.id) as last_seen,
           exists (select 1 from identity_verifications v
             where v.user_id = u.id and v.kind = 'identity'
               and v.status = 'verified') as id_verified,
           b.plan, b.status as plan_status, b.current_period_end,
           b.cancel_at_period_end, b.free_until,
           e.open, e.agreed, e.finished, e.cancelled,
           (select count(*)::int from content_reports c
             where c.reporter_id = u.id) as reports_sent
    from users u
    left join user_profiles p on p.user_id = u.id
    left join subscriptions b on b.user_id = u.id
    cross join lateral (
      select count(*) filter (where x.status = 'requested' and x.expires_at > now())::int as open,
             count(*) filter (where x.status = 'confirmed')::int as agreed,
             count(*) filter (where x.status = 'completed')::int as finished,
             count(*) filter (where x.status = 'cancelled')::int as cancelled
      from exchanges x where u.id in (x.host_id, x.requester_id)
    ) e
    where u.id = ${memberId}::uuid and u.status::text <> 'erased'
  `);
  const row = rows[0];
  if (!row) return null;
  const date = (value: string | null) => (value ? new Date(value) : null);
  const [homes, points, ledger, reports] = await Promise.all([
    db
      .select()
      .from(listings)
      .where(
        and(
          eq(listings.ownerId, memberId),
          sql`${listings.status} <> 'archived'`,
        ),
      )
      .orderBy(listings.createdAt, listings.id),
    getBalance(db, memberId),
    db
      .select()
      .from(pointsLedger)
      .where(eq(pointsLedger.userId, memberId))
      .orderBy(desc(pointsLedger.createdAt), desc(pointsLedger.id))
      .limit(12),
    db
      .select()
      .from(contentReports)
      .where(eq(contentReports.reportedId, memberId))
      .orderBy(desc(contentReports.createdAt))
      .limit(20),
  ]);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.email_verified,
    status: row.status,
    isStaff: row.is_staff,
    joinedAt: new Date(row.created_at),
    lastSeenAt: date(row.last_seen),
    idVerified: row.id_verified,
    membership: row.plan && {
      plan: row.plan,
      status: row.plan_status!,
      until: date(row.current_period_end),
      endsThen: row.cancel_at_period_end!,
      freeUntil: date(row.free_until),
    },
    homes: homes.map((home) => ({
      id: home.id,
      title: home.title || `A home in ${home.city}`,
      city: home.city,
      status: home.status,
      hidden: home.moderationHiddenAt !== null,
      verifiedAt: home.verifiedAt,
    })),
    swaps: {
      open: row.open,
      agreed: row.agreed,
      finished: row.finished,
      cancelled: row.cancelled,
    },
    points,
    ledger: ledger.map(({ id, amount, description, createdAt }) => ({
      id,
      amount,
      description,
      createdAt,
    })),
    reports: reports.map(({ id, category, status, createdAt }) => ({
      id,
      category,
      status,
      createdAt,
    })),
    reportsSent: row.reports_sent,
  };
}

/** A typing mistake shouldn't hand out a year of stays. */
export const ADJUSTMENT_MAX = 10_000;

/** Gives points to a member, or takes them, such as after a mistake. */
export async function adjustPoints(
  db: Database,
  input: {
    staffId: string;
    memberId: string;
    /** Negative takes points; only those they can still spend. */
    amount: number;
    /** The member reads it in their points history. */
    reason: string;
    /** Made once per form, so that a double click counts once. */
    requestId: string;
  },
): Promise<void> {
  const { amount } = input;
  const reason = input.reason.trim();
  if (
    !Number.isInteger(amount) ||
    amount === 0 ||
    Math.abs(amount) > ADJUSTMENT_MAX
  ) {
    throw new DomainError(
      "INVALID",
      `Give or take between 1 and ${ADJUSTMENT_MAX.toLocaleString("en")} points.`,
    );
  }
  if (reason.length < 5 || reason.length > 200) {
    throw new DomainError("INVALID", "Say why, in 5 to 200 characters.");
  }
  await inTransaction(db, async (tx) => {
    await requireStaff(tx, input.staffId);
    const [member] = await tx
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, input.memberId));
    if (!member) throw new DomainError("NOT_FOUND", "Member not found.");
    await postEntry(tx, {
      userId: input.memberId,
      kind: "adjustment",
      amount,
      description: reason,
      // Also says who did it.
      idempotencyKey: `adjustment:${input.staffId}:${input.requestId}`,
    });
  });
}

/**
 * Opens a report ourselves, about something nobody reported, so that a
 * warning, a hidden home or a suspension always goes the same way: with
 * reasons, an e-mail to the member and a way back.
 */
export async function openCase(
  db: Database,
  input: {
    staffId: string;
    memberId: string;
    listingId: string | null;
    category: ReportCategory;
    explanation: string;
    /** The page it is about. */
    targetUrl: string;
  },
): Promise<string> {
  const explanation = input.explanation.trim();
  if (explanation.length < 20 || explanation.length > 5000) {
    throw new DomainError(
      "INVALID",
      "Say what you found in 20 to 5,000 characters.",
    );
  }
  return inTransaction(db, async (tx) => {
    await requireStaff(tx, input.staffId);
    const [staff] = await tx
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, input.staffId));
    const [member] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, input.memberId));
    if (!member) throw new DomainError("NOT_FOUND", "Member not found.");
    if (member.id === input.staffId) {
      throw new DomainError("FORBIDDEN", "This would be about you.");
    }
    if (input.listingId) {
      const [home] = await tx
        .select({ ownerId: listings.ownerId })
        .from(listings)
        .where(eq(listings.id, input.listingId));
      if (home?.ownerId !== member.id) {
        throw new DomainError("INVALID", "That home isn't theirs.");
      }
    }
    // No event: nobody has to be told until it is decided.
    const [report] = await tx
      .insert(contentReports)
      .values({
        reporterId: input.staffId,
        reporterName: "The Swapyx team",
        reporterEmail: staff!.email,
        category: input.category,
        targetUrl: input.targetUrl,
        reportedId: member.id,
        listingId: input.listingId,
        explanation,
        goodFaith: true,
      })
      .returning({ id: contentReports.id });
    return report!.id;
  });
}
