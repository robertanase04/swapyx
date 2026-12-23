import "server-only";

import {
  busyRanges,
  coverPhotoSql,
  nightsBetween,
  shortestStaySql,
  toDateString,
} from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { sql, type SQL } from "drizzle-orm";
import { missingPointsPrice } from "@swapyx/validation";
import { getKnown } from "@/lib/known-server";
import { getBilling, missingMembership } from "@/modules/billing/server";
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
  /** The stays this home takes. */
  minNights: number;
  maxNights: number;
  /** The dates before the last suggestion, when it changed them. */
  before: { checkIn: string; checkOut: string } | null;
};

/** An exchange as one of its two members sees it. */
export type Swap = {
  id: string;
  kind: "reciprocal" | "points";
  status: SwapStatus;
  conversationId: string;
  /** Which dates are on the table: 1 is the request itself. */
  offerNumber: number;
  /** An open request that waits for the viewer's answer. */
  myTurn: boolean;
  /** The host said yes; the guest still has to buy the missing points. */
  awaitingPayment: boolean;
  /**
   * What the viewer lacks to confirm a stay the host agreed to. The price,
   * in cents, is null while payments are off.
   */
  toPay: { points: number; amount: number | null } | null;
  /** The viewer's turn, but first their membership has to be paid for. */
  needsMembership: "start" | "pay" | null;
  /** True when the viewer sent the request. */
  sent: boolean;
  other: {
    id: string;
    name: string;
    initials: string;
    tone: string;
    photo: string | null;
  };
  /** Where the viewer stays; null when they only host. */
  myStay: Stay | null;
  /** Where the other member stays; null when they only host. */
  theirStay: Stay | null;
  /** True from the first check-in on. */
  started: boolean;
  /** What the viewer pays or gets; in a swap the difference, 0 if waived. */
  pointsTotal: number;
  /** The service fee inside pointsTotal; 0 for whoever gets the points. */
  pointsFee: number;
  /** The viewer is the one who pays them. */
  paying: boolean;
  /** Open swaps: the offer before this one, if its points were different. */
  pointsBefore: { paying: boolean; points: number } | null;
  /** Swaps: points a night of each home, to price other dates. */
  homePoints: { atHost: number; atRequester: number } | null;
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
  points_fee: number;
  points_from_host: boolean;
  before_total: number | null;
  before_fee: number | null;
  before_from_host: boolean | null;
  host_points: number;
  own_points: number | null;
  expires_at: string;
  updated_at: string;
  completed_at: string | null;
  conversation_id: string;
  offer_number: number;
  my_turn: boolean;
  awaiting_payment: boolean;
  available: number;
  other_id: string;
  other_name: string | null;
  other_photo: string | null;
  host_listing_id: string;
  host_title: string;
  host_city: string;
  host_photo: string | null;
  host_check_in: string | null;
  host_check_out: string | null;
  host_min: number;
  host_max: number;
  host_before_in: string | null;
  host_before_out: string | null;
  own_listing_id: string | null;
  own_title: string | null;
  own_city: string | null;
  own_photo: string | null;
  own_check_in: string | null;
  own_check_out: string | null;
  own_min: number | null;
  own_max: number | null;
  own_before_in: string | null;
  own_before_out: string | null;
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
  minNights: number | null,
  maxNights: number | null,
  beforeIn: string | null,
  beforeOut: string | null,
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
    minNights: minNights ?? 1,
    maxNights: maxNights ?? 365,
    before:
      beforeIn && beforeOut && (beforeIn !== checkIn || beforeOut !== checkOut)
        ? { checkIn: beforeIn, checkOut: beforeOut }
        : null,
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
           conv.id as conversation_id, e.offer_number,
           e.status = 'requested' and case
             when e.host_accepted_offer = e.offer_number then e.requester_id = ${userId}::uuid
             else o.proposer_id <> ${userId}::uuid end as my_turn,
           coalesce(e.status = 'requested' and e.host_accepted_offer = e.offer_number, false)
             as awaiting_payment,
           coalesce((select available from points_accounts where user_id = ${userId}::uuid), 0)::int
             as available,
           -- Each member may offer their own home for less than they accept.
           case when e.host_id = ${userId}::uuid then hl.min_nights
                else ${shortestStaySql("hl")} end as host_min, hl.max_nights as host_max,
           case when e.requester_id = ${userId}::uuid then ol.min_nights
                when ol.id is not null then ${shortestStaySql("ol")} end as own_min, ol.max_nights as own_max,
           before.check_in as host_before_in, before.check_out as host_before_out,
           before.host_check_in as own_before_in, before.host_check_out as own_before_out,
           e.points_total, e.points_fee, e.points_from_host,
           before.points_total as before_total, before.points_fee as before_fee,
           before.points_from_host as before_from_host,
           coalesce(e.host_home_points, hl.points_per_night) as host_points,
           coalesce(e.requester_home_points, ol.points_per_night) as own_points,
           e.expires_at, e.updated_at, e.completed_at,
           other.id as other_id, p.display_name as other_name, p.avatar_url as other_photo,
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
    join conversations conv on conv.exchange_id = e.id
    join exchange_offers o
      on o.exchange_id = e.id and o.number = e.offer_number
    left join exchange_offers before
      on before.exchange_id = e.id and before.number = e.offer_number - 1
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
      from messages msg
      where msg.conversation_id = conv.id and msg.kind = 'text'
      order by msg.seq desc limit 1
    ) m on true
    where (e.requester_id = ${userId}::uuid or e.host_id = ${userId}::uuid)
      and ${filter}
    order by ${order}
    limit ${limit}
  `);

  const membership = rows.some((row) => row.my_turn)
    ? await missingMembership(userId, "full")
    : null;
  const today = toDateString(new Date());
  const known = await getKnown();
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
      row.host_min,
      row.host_max,
      row.host_before_in,
      row.host_before_out,
    );
    const atRequester = stay(
      row.own_listing_id,
      row.own_title,
      row.own_city,
      row.own_photo,
      row.own_check_in,
      row.own_check_out,
      row.own_min,
      row.own_max,
      row.own_before_in,
      row.own_before_out,
    );
    const open = row.status === "requested";
    // In a swap the host pays when the host gets the better stay.
    const paying = row.points_total > 0 && row.sent !== row.points_from_host;
    const beforePaying = row.sent !== row.before_from_host;
    const beforePoints =
      (row.before_total ?? 0) - (beforePaying ? 0 : (row.before_fee ?? 0));
    const missing =
      open && row.my_turn && paying
        ? Math.max(0, row.points_total - row.available)
        : 0;
    const name = row.other_name ?? known("Swapyx member");
    return {
      id: row.id,
      kind: row.kind,
      status: row.status,
      conversationId: row.conversation_id,
      offerNumber: row.offer_number,
      myTurn: row.my_turn && open,
      needsMembership: row.my_turn && open ? membership : null,
      awaitingPayment: row.awaiting_payment && open,
      toPay:
        missing > 0
          ? {
              points: missing,
              amount: getBilling()
                ? missingPointsPrice(row.points_total, missing)
                : null,
            }
          : null,
      sent: row.sent,
      other: {
        id: row.other_id,
        name,
        initials: initialsOf(name),
        tone: toneFor(row.other_id),
        photo: row.other_photo,
      },
      myStay: row.sent ? atHost : atRequester,
      theirStay: row.sent ? atRequester : atHost,
      started: [atHost, atRequester].some((s) => s && s.checkIn <= today),
      pointsTotal: paying
        ? row.points_total
        : row.points_total - row.points_fee,
      pointsFee: paying ? row.points_fee : 0,
      paying,
      pointsBefore:
        open &&
        row.kind === "reciprocal" &&
        row.before_total !== null &&
        (row.before_total !== row.points_total ||
          row.before_from_host !== row.points_from_host)
          ? { paying: beforePaying, points: beforePoints }
          : null,
      homePoints:
        row.own_points === null
          ? null
          : { atHost: row.host_points, atRequester: row.own_points },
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

/** The swaps behind these conversations, whatever their state. */
export async function listSwapsByIds(
  userId: string,
  exchangeIds: string[],
): Promise<Map<string, Swap>> {
  if (exchangeIds.length === 0) return new Map();
  const swaps = await loadSwaps(
    userId,
    sql`e.id in (${sql.join(
      exchangeIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})`,
    sql`e.id`,
    exchangeIds.length,
  );
  return new Map(swaps.map((swap) => [swap.id, swap]));
}

export type BusyDates = {
  listingId: string;
  ranges: { checkIn: string; checkOut: string }[];
};

/**
 * When the homes of an open request are taken, over the next two years:
 * shown while choosing other dates. Null if it isn't the viewer's swap.
 */
export async function getBusyDates(
  userId: string,
  exchangeId: string,
): Promise<BusyDates[] | null> {
  const swap = (await listSwapsByIds(userId, [exchangeId])).get(exchangeId);
  if (!swap) return null;
  const from = toDateString(new Date());
  const to = toDateString(new Date(Date.now() + 730 * 86_400_000));
  return Promise.all(
    [swap.myStay, swap.theirStay]
      .filter((stay) => stay !== null)
      .map(async ({ listingId }) => ({
        listingId,
        ranges: await busyRanges(getDb(), listingId, from, to),
      })),
  );
}
