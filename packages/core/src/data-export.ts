import { dataRequests, securityEvents, type Database } from "@swapyx/db";
import { sql, type SQL } from "drizzle-orm";
import { inTransaction } from "./tx";

/**
 * Everything we hold about a member, for "Download your data" (GDPR
 * art. 15 and 20). Each section is one query for one member.
 *
 * Left out on purpose:
 *  - what opens the account: the password's hash, sign-in tokens, the
 *    secrets behind two-step verification and passkeys;
 *  - a review they received that isn't out yet: reviews are double blind;
 *  - that someone reported or blocked them, which would point at who did.
 *
 * A new column that points to users makes test/data-export.test.ts fail
 * until it is decided here.
 */

/** A row without some of its columns, or without the empty ones. */
const row = (alias: string, ...without: string[]): SQL =>
  sql`jsonb_strip_nulls(to_jsonb(${sql.raw(alias)}) - ${`{${["user_id", ...without].join(",")}}`}::text[])`;

/** The name of the other member of an exchange e. */
const otherMember = (me: SQL) => sql`(
  select p.display_name from user_profiles p
  where p.user_id = case when e.host_id = ${me} then e.requester_id else e.host_id end
)`;

function sections(userId: string): Record<string, SQL> {
  const me = sql`${userId}::uuid`;
  const mine = sql`(e.host_id = ${me} or e.requester_id = ${me})`;
  const own = (table: string, ...without: string[]) => sql`
    select ${row("x", ...without)} as item
    from ${sql.raw(table)} x where x.user_id = ${me}
  `;
  return {
    account: sql`
      select jsonb_build_object(
        'id', u.id, 'email', u.email, 'emailVerified', u.email_verified,
        'name', u.name, 'status', u.status, 'closesAt', u.delete_after,
        'twoStepVerification', u.two_factor_enabled, 'createdAt', u.created_at
      ) as item from users u where u.id = ${me}`,
    profile: own("user_profiles"),
    personalInfo: own("user_private"),
    preferences: own("user_preferences"),
    notificationChoices: own("notification_preferences"),
    waysToSignIn: sql`
      select jsonb_build_object('type', a.provider_id, 'addedAt', a.created_at) as item
      from accounts a where a.user_id = ${me}
      union all
      select jsonb_build_object('type', 'passkey', 'name', k.name, 'addedAt', k.created_at)
      from passkeys k where k.user_id = ${me}`,
    devices: own("sessions", "id", "token"),
    securityActivity: own("security_events", "id"),
    identityChecks: own("identity_verifications", "id", "provider_ref"),
    acceptedTerms: own("legal_acceptances", "id"),
    dataRequests: own("data_requests", "id", "download_url"),
    homes: sql`
      select ${row("l", "owner_id", "search_document", "location")}
        || jsonb_build_object(
          'photos', (select coalesce(jsonb_agg(${row("p", "listing_id")} order by p.position), '[]')
                       from listing_photos p where p.listing_id = l.id),
          'closedDates', (select coalesce(jsonb_agg(jsonb_build_object(
                                  'from', c.check_in, 'to', c.check_out) order by c.check_in), '[]')
                            from calendar_entries c
                           where c.listing_id = l.id and c.exchange_id is null),
          'verifications', (select coalesce(jsonb_agg(${row("h", "id", "listing_id", "decided_by")}
                                    order by h.created_at), '[]')
                              from home_checks h where h.listing_id = l.id)
        ) as item
      from listings l where l.owner_id = ${me} order by l.created_at`,
    swaps: sql`
      select jsonb_build_object(
        'id', e.id, 'kind', e.kind, 'status', e.status,
        'youAre', case when e.host_id = ${me} then 'host' else 'guest' end,
        'with', ${otherMember(me)},
        'hostHome', (select jsonb_build_object('id', l.id, 'title', l.title, 'city', l.city)
                       from listings l where l.id = e.host_listing_id),
        'guestHome', (select jsonb_build_object('id', l.id, 'title', l.title, 'city', l.city)
                        from listings l where l.id = e.requester_listing_id),
        'points', e.points_total, 'pointsFee', e.points_fee,
        'closeReason', e.close_reason,
        'createdAt', e.created_at, 'decidedAt', e.decided_at, 'completedAt', e.completed_at,
        'offers', (select coalesce(jsonb_agg(
                     jsonb_build_object(
                       'byYou', o.proposer_id = ${me},
                       'checkIn', o.check_in, 'checkOut', o.check_out,
                       'hostCheckIn', o.host_check_in, 'hostCheckOut', o.host_check_out,
                       'points', o.points_total, 'createdAt', o.created_at)
                     order by o.number), '[]')
                     from exchange_offers o where o.exchange_id = e.id)
      ) as item
      from exchanges e where ${mine} order by e.created_at`,
    messages: sql`
      select jsonb_build_object(
        'swapId', c.exchange_id,
        'from', case when m.sender_id = ${me} then 'you'
                     when m.kind = 'system' then 'Swapyx'
                     else ${otherMember(me)} end,
        'text', m.body, 'sentAt', m.created_at
      ) as item
      from conversation_participants cp
      join conversations c on c.id = cp.conversation_id
      join messages m on m.conversation_id = c.id
      left join exchanges e on e.id = c.exchange_id
      where cp.user_id = ${me} order by c.id, m.seq`,
    reviewsWritten: sql`
      select ${row("r", "author_id", "subject_id")} as item
      from reviews r where r.author_id = ${me} order by r.created_at`,
    reviewsReceived: sql`
      select ${row("r", "author_id", "subject_id")} as item
      from reviews r
      where r.subject_id = ${me} and r.published_at is not null
      order by r.published_at`,
    points: sql`
      select jsonb_build_object('available', a.available, 'held', a.held) as item
      from points_accounts a where a.user_id = ${me}`,
    pointsHistory: sql`${own("points_ledger", "id", "idempotency_key")} order by x.created_at`,
    pointsHeld: own("points_holds", "id"),
    membership: own("subscriptions"),
    membershipBonuses: own("membership_bonuses", "id", "card"),
    purchases: sql`${own("billing_checkouts", "id")} order by x.created_at`,
    withdrawalsFromPurchases: own(
      "contract_withdrawals",
      "id",
      "handled_by",
      "note",
    ),
    reportsSent: sql`
      select jsonb_build_object(
        'about', r.target_url, 'category', r.category, 'explanation', r.explanation,
        'status', r.status, 'sentAt', r.created_at
      ) as item
      from content_reports r where r.reporter_id = ${me} order by r.created_at`,
    membersYouBlocked: sql`
      select jsonb_build_object('name', p.display_name, 'since', b.created_at) as item
      from user_blocks b left join user_profiles p on p.user_id = b.blocked_id
      where b.blocker_id = ${me}`,
    emailsWeSent: sql`
      select jsonb_build_object(
        'to', d.to_email, 'subject', d.subject, 'status', d.status, 'createdAt', d.created_at
      ) as item
      from email_deliveries d
      where d.user_id = ${me}
         or d.to_email = (select u.email from users u where u.id = ${me})
      order by d.created_at`,
  };
}

/** One thing about a member, not a list of them. */
const SINGLE = new Set([
  "account",
  "profile",
  "personalInfo",
  "preferences",
  "points",
  "membership",
]);

export type DataExport = Record<string, unknown>;

/** Reads the member's data and notes in their activity that it was asked. */
export async function exportMemberData(
  db: Database,
  input: { userId: string; userAgent?: string | null; now?: Date },
): Promise<DataExport> {
  const now = input.now ?? new Date();
  const { userId } = input;
  return inTransaction(db, async (tx) => {
    // The request first, so that the file lists it too.
    await tx.insert(dataRequests).values({
      userId,
      kind: "export",
      status: "completed",
      completedAt: now,
    });
    await tx.insert(securityEvents).values({
      userId,
      type: "data_export_requested",
      userAgent: input.userAgent ?? null,
    });
    const data: DataExport = { exportedAt: now.toISOString() };
    for (const [name, query] of Object.entries(sections(userId))) {
      const { rows } = await tx.execute<{ item: unknown }>(query);
      const items = rows.map((found) => found.item);
      data[name] = SINGLE.has(name) ? (items[0] ?? null) : items;
    }
    return data;
  });
}
