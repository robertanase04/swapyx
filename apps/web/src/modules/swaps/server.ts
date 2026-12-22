import "server-only";

import { coverPhotoSql, nightsBetween, toDateString } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { sql, type SQL } from "drizzle-orm";
import { initialsOf, toneFor } from "@/modules/search";

export type SwapStatus =
  | "requested"
  | "confirmed"
  | "declined"
  | "withdrawn"
  | "expired"
  | "cancelled"
  | "completed";

export type Stay = {
  listingId: string;
  title: string;
  city: string;
  photoUrl: string | null;
  checkIn: string;
  checkOut: string;
  nights: number;
};

/** An exchange as one of its two members sees it. */
export type Swap = {
  id: string;
  kind: "reciprocal" | "points";
  status: SwapStatus;
  /** True when the viewer sent the request. */
  sent: boolean;
  other: { id: string; name: string; initials: string; tone: string };
  /** Where the viewer stays; null when they only host. */
  myStay: Stay | null;
  /** Where the other member stays; null when they only host. */
  theirStay: Stay | null;
  /** True from the first check-in on. */
  started: boolean;
  pointsTotal: number;
  expiresAt: string;
  updatedAt: string;
  completedAt: string | null;
  /** The last thing either of them wrote. */
  lastMessage: { body: string; mine: boolean; sentAt: string } | null;
};

type Row = {
  id: string;
  kind: Swap["kind"];
  status: SwapStatus;
  sent: boolean;
  points_total: number;
  expires_at: string;
  updated_at: string;
  completed_at: string | null;
  other_id: string;
  other_name: string | null;
  host_listing_id: string;
  host_title: string;
  host_city: string;
  host_photo: string | null;
  host_check_in: string | null;
  host_check_out: string | null;
  own_listing_id: string | null;
  own_title: string | null;
  own_city: string | null;
  own_photo: string | null;
  own_check_in: string | null;
  own_check_out: string | null;
  message_body: string | null;
  message_mine: boolean | null;
  message_at: string | null;
};

function stay(
  listingId: string | null,
  title: string | null,
  city: string | null,
  photoUrl: string | null,
  checkIn: string | null,
  checkOut: string | null,
): Stay | null {
  if (!listingId || !checkIn || !checkOut) return null;
  return {
    listingId,
    title: title ?? "",
    city: city ?? "",
    photoUrl,
    checkIn,
    checkOut,
    nights: nightsBetween(checkIn, checkOut),
  };
}

async function loadSwaps(
  userId: string,
  filter: SQL,
  order: SQL,
  limit: number,
): Promise<Swap[]> {
  // An unanswered request counts as expired the moment its time is up, even
  // if the job that closes it hasn't run yet.
  const { rows } = await getDb().execute<Row>(sql`
    select e.id, e.kind,
           case when e.status = 'requested' and e.expires_at <= now()
                then 'expired' else e.status::text end as status,
           e.requester_id = ${userId}::uuid as sent,
           e.points_total, e.expires_at, e.updated_at, e.completed_at,
           other.id as other_id, p.display_name as other_name,
           hl.id as host_listing_id, hl.title as host_title, hl.city as host_city,
           ${coverPhotoSql("hl")} as host_photo,
           hs.check_in as host_check_in, hs.check_out as host_check_out,
           ol.id as own_listing_id, ol.title as own_title, ol.city as own_city,
           ${coverPhotoSql("ol")} as own_photo,
           os.check_in as own_check_in, os.check_out as own_check_out,
           m.body as message_body, m.sender_id = ${userId}::uuid as message_mine,
           m.created_at as message_at
    from exchanges e
    join users other on other.id =
      case when e.requester_id = ${userId}::uuid then e.host_id else e.requester_id end
    left join user_profiles p on p.user_id = other.id
    join listings hl on hl.id = e.host_listing_id
    left join listings ol on ol.id = e.requester_listing_id
    left join lateral (
      select check_in, check_out from calendar_entries
      where exchange_id = e.id and listing_id = hl.id limit 1
    ) hs on true
    left join lateral (
      select check_in, check_out from calendar_entries
      where exchange_id = e.id and listing_id = ol.id limit 1
    ) os on true
    left join lateral (
      select msg.body, msg.sender_id, msg.created_at
      from conversations c
      join messages msg on msg.conversation_id = c.id and msg.kind = 'text'
      where c.exchange_id = e.id
      order by msg.seq desc limit 1
    ) m on true
    where (e.requester_id = ${userId}::uuid or e.host_id = ${userId}::uuid)
      and ${filter}
    order by ${order}
    limit ${limit}
  `);

  const today = toDateString(new Date());
  return rows.map((row) => {
    // The requester stays at the host's home; in a swap of homes the host
    // stays at the requester's.
    const atHost = stay(
      row.host_listing_id,
      row.host_title,
      row.host_city,
      row.host_photo,
      row.host_check_in,
      row.host_check_out,
    );
    const atRequester = stay(
      row.own_listing_id,
      row.own_title,
      row.own_city,
      row.own_photo,
      row.own_check_in,
      row.own_check_out,
    );
    const name = row.other_name ?? "Swapyx member";
    return {
      id: row.id,
      kind: row.kind,
      status: row.status,
      sent: row.sent,
      other: {
        id: row.other_id,
        name,
        initials: initialsOf(name),
        tone: toneFor(row.other_id),
      },
      myStay: row.sent ? atHost : atRequester,
      theirStay: row.sent ? atRequester : atHost,
      started: [atHost, atRequester].some((s) => s && s.checkIn <= today),
      pointsTotal: row.points_total,
      expiresAt: row.expires_at,
      updatedAt: row.updated_at,
      completedAt: row.completed_at,
      lastMessage: row.message_body
        ? {
            body: row.message_body,
            mine: Boolean(row.message_mine),
            sentAt: row.message_at!,
          }
        : null,
    };
  });
}

/** Open and confirmed swaps, the soonest stay first. */
export function listCurrentSwaps(userId: string): Promise<Swap[]> {
  return loadSwaps(
    userId,
    sql`(e.status = 'confirmed' or (e.status = 'requested' and e.expires_at > now()))`,
    sql`least(hs.check_in, os.check_in), e.id`,
    100,
  );
}

/** Requests and swaps that never became a stay, newest first. */
export function listClosedSwaps(userId: string): Promise<Swap[]> {
  return loadSwaps(
    userId,
    sql`(e.status in ('declined', 'withdrawn', 'expired', 'cancelled')
         or (e.status = 'requested' and e.expires_at <= now()))`,
    sql`e.created_at desc, e.id`,
    10,
  );
}

/** Finished stays, newest first. */
export function listCompletedSwaps(userId: string): Promise<Swap[]> {
  return loadSwaps(
    userId,
    sql`e.status = 'completed'`,
    sql`e.completed_at desc, e.id`,
    100,
  );
}

export async function getCompletedSwap(
  userId: string,
  exchangeId: string,
): Promise<Swap | null> {
  const [swap] = await loadSwaps(
    userId,
    sql`e.status = 'completed' and e.id = ${exchangeId}::uuid`,
    sql`e.id`,
    1,
  );
  return swap ?? null;
}
