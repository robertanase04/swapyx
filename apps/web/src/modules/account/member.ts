import "server-only";

import { coverPhotoSql } from "@swapyx/core";
import type { Database } from "@swapyx/db";
import { sql } from "drizzle-orm";
import type { Units } from "@/lib/units";
import { currentTermsVersion } from "@/modules/legal";
import { initialsOf, toneFor } from "@/modules/search";

export type MemberHome = {
  id: string;
  title: string;
  city: string;
  minNights: number;
  maxNights: number;
  pointsPerNight: number;
  photoUrl: string | null;
};

export type Member = {
  id: string;
  email: string;
  status: "active" | "suspended" | "pending_deletion";
  deleteAfter: string | null;
  joinedAt: string;
  /** Works for Swapyx: may open /admin. */
  isStaff: boolean;
  /** What waits for the team; always 0 for anyone but staff. */
  openReports: number;
  openHomeChecks: number;
  openCalls: number;
  openWithdrawals: number;
  /** Has accepted the Terms now in force. */
  acceptedTerms: boolean;
  name: string;
  initials: string;
  tone: string;
  /** Their picture, or null for initials. */
  photo: string | null;
  units: Units;
  /** Null until a preference is saved: then the browser's counts. */
  timeZone: string | null;
  /** The language saved in their account; null until something is saved. */
  locale: string | null;
  points: { available: number; held: number };
  /** Published homes, the ones they can offer in a swap. */
  homes: MemberHome[];
  /** Requests waiting for this member's answer. */
  waiting: number;
  /** Messages not read yet, in all conversations. */
  unread: number;
};

/** What the header and most pages need about the signed-in member. */
export async function loadMember(
  db: Database,
  userId: string,
): Promise<Member | null> {
  const { rows } = await db.execute<{
    id: string;
    email: string;
    status: Member["status"];
    delete_after: string | null;
    created_at: string;
    is_staff: boolean;
    open_reports: number;
    open_home_checks: number;
    open_calls: number;
    open_withdrawals: number;
    accepted_terms: boolean;
    display_name: string | null;
    avatar_url: string | null;
    locale: string | null;
    units: string | null;
    time_zone: string | null;
    available: number | null;
    held: number | null;
    homes: MemberHome[];
    waiting: number;
    unread: number;
  }>(sql`
    select u.id, u.email, u.status, u.delete_after, u.created_at, u.is_staff,
           case when u.is_staff then (select count(*)::int from content_reports c
             where c.status in ('received', 'reviewing')) else 0 end as open_reports,
           case when u.is_staff then (select count(*)::int from home_checks c
             where c.status = 'submitted') else 0 end as open_home_checks,
           case when u.is_staff then (select count(*)::int from identity_verifications v
             where v.provider = 'swapyx' and v.status = 'pending'
               and v.user_id is not null) else 0 end as open_calls,
           case when u.is_staff then (select count(*)::int from contract_withdrawals w
             where w.settled_at is null and w.checkout_id is null) else 0 end as open_withdrawals,
           p.display_name, p.avatar_url, pref.locale,
           pref.units, pref.time_zone, a.available, a.held,
           exists (select 1 from legal_acceptances t
             where t.user_id = u.id and t.document = 'terms'
               and t.version = ${currentTermsVersion}) as accepted_terms,
           (select coalesce(json_agg(json_build_object(
                     'id', l.id, 'title', l.title, 'city', l.city,
                     'minNights', l.min_nights, 'maxNights', l.max_nights,
                     'pointsPerNight', l.points_per_night,
                     'photoUrl', ${coverPhotoSql("l")})
                     order by l.published_at, l.id), '[]'::json)
              from listings l
             where l.owner_id = u.id and l.status = 'published') as homes,
           (select count(*)::int from exchanges e
              join exchange_offers o
                on o.exchange_id = e.id and o.number = e.offer_number
             where u.id in (e.host_id, e.requester_id)
               and o.proposer_id <> u.id and e.status = 'requested'
               and e.expires_at > now()) as waiting,
           (select count(*)::int
              from conversation_participants cp
              join messages msg on msg.conversation_id = cp.conversation_id
               and msg.seq > cp.last_read_seq
               and msg.sender_id is distinct from u.id
             where cp.user_id = u.id) as unread
    from users u
    left join user_profiles p on p.user_id = u.id
    left join user_preferences pref on pref.user_id = u.id
    left join points_accounts a on a.user_id = u.id
    where u.id = ${userId}::uuid
  `);
  const row = rows[0];
  if (!row) return null;
  const name = row.display_name || row.email.split("@")[0]!;
  return {
    id: row.id,
    email: row.email,
    status: row.status,
    deleteAfter: row.delete_after,
    joinedAt: row.created_at,
    isStaff: row.is_staff,
    openReports: row.open_reports,
    openHomeChecks: row.open_home_checks,
    openCalls: row.open_calls,
    openWithdrawals: row.open_withdrawals,
    acceptedTerms: row.accepted_terms,
    name,
    initials: initialsOf(name),
    tone: toneFor(row.id),
    photo: row.avatar_url,
    units: row.units === "imperial" ? "imperial" : "metric",
    timeZone: row.time_zone,
    locale: row.locale,
    points: { available: row.available ?? 0, held: row.held ?? 0 },
    homes: row.homes,
    waiting: row.waiting,
    unread: row.unread,
  };
}
