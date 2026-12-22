import "server-only";

import {
  listListingReviews,
  searchListings,
  searchMap,
  suggestPlaces,
  takenSql,
  type SearchViewer,
} from "@swapyx/core";
import { getDb, listingPhotos } from "@swapyx/db";
import type {
  Amenity,
  ListingSearch,
  MapSearch,
  PhotoRoom,
} from "@swapyx/validation";
import { eq, sql } from "drizzle-orm";
import { ago } from "@/lib/format";
import { getMember } from "@/modules/auth/server";
import { PHOTO_ROOM_LABELS } from "@/modules/hosting";
import type { Listing } from "@/modules/listings";
import {
  AMENITY_LABELS,
  countryName,
  coverFor,
  galleryFor,
  HOME_TYPE_LABELS,
  initialsOf,
  toneFor,
} from "@/modules/search";

/**
 * The signed-in member, if any. Search works signed out too: only the
 * "wants my city" filter and the two-way-match boost need a member.
 */
export async function getViewer(): Promise<SearchViewer> {
  const member = await getMember();
  return member ? { userId: member.id } : null;
}

export function databaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export async function findListings(search: ListingSearch) {
  return searchListings(getDb(), search, await getViewer());
}

export async function findOnMap(search: MapSearch) {
  return searchMap(getDb(), search, await getViewer());
}

export function findPlaces(query: string) {
  return suggestPlaces(getDb(), query);
}

/** The cities with the most homes, to suggest before anything is typed. */
export async function findPopularCities(limit = 10): Promise<string[]> {
  const { rows } = await getDb().execute<{ city: string }>(sql`
    select l.city from listings l join users u on u.id = l.owner_id
    where l.status = 'published' and u.status = 'active'
    group by l.city
    order by count(*) desc, sum(l.review_count) desc, l.city
    limit ${limit}
  `);
  return rows.map((row) => row.city);
}

// ── One home ────────────────────────────────────────────────────────────

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const WORK_EXTRAS: Partial<Record<Amenity, string>> = {
  monitor: "External monitor",
  ergonomic_chair: "Ergonomic chair",
  standing_desk: "Standing desk",
  fiber_internet: "Fibre internet",
  backup_internet: "Backup internet",
};

function utcOffset(timeZone: string): string {
  try {
    const part = new Intl.DateTimeFormat("en", {
      timeZone,
      timeZoneName: "shortOffset",
    })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName")?.value;
    return part === "GMT" ? "UTC+0" : (part ?? "").replace("GMT", "UTC");
  } catch {
    return timeZone;
  }
}

const monthYear = new Intl.DateTimeFormat("en", {
  month: "long",
  year: "numeric",
});

/**
 * A home from the database in the shape the home page was designed with
 * (the sample data's Listing). Null if there's no such home, or if it isn't
 * public and the viewer isn't its owner. Fields the database doesn't have yet (coworking nearby)
 * come back empty and the page leaves them out.
 */
export async function getHomeDetail(
  id: string,
  viewerId: string | null,
): Promise<(Listing & { isPublic: boolean }) | null> {
  if (!databaseConfigured() || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = getDb();
  const { rows } = await db.execute<{
    id: string;
    owner_id: string;
    status: string;
    title: string;
    description: string;
    home_type: keyof typeof HOME_TYPE_LABELS;
    city: string;
    country_code: string;
    neighborhood: string | null;
    time_zone: string;
    bedrooms: number;
    beds: number | null;
    sleeps: number;
    size_m2: number | null;
    wifi_mbps: number | null;
    wifi_tested_at: string | null;
    workspace_note: string | null;
    has_workspace: boolean;
    has_office_with_door: boolean;
    amenities: string[];
    house_rules: string[];
    accepts_swaps: boolean;
    accepts_points: boolean;
    points_per_night: number;
    min_nights: number;
    max_nights: number;
    rating_avg: number | null;
    review_count: number;
    display_name: string;
    work: string | null;
    languages: string[];
    wants_to_visit: string[];
    member_since: string;
    verified: boolean;
    swaps: number;
  }>(sql`
    select l.*, p.display_name, p.work, p.languages, p.wants_to_visit,
           u.created_at as member_since,
           exists (select 1 from identity_verifications v where v.user_id = l.owner_id
                   and v.kind = 'identity' and v.status = 'verified') as verified,
           (select count(*)::int from exchanges e where e.status = 'completed'
              and (e.host_id = l.owner_id or e.requester_id = l.owner_id)) as swaps
    from listings l
    join users u on u.id = l.owner_id
    join user_profiles p on p.user_id = l.owner_id
    where l.id = ${id}::uuid
      and ((l.status = 'published' and u.status = 'active')
           or (l.owner_id = ${viewerId}::uuid and l.status <> 'archived')
           -- Hidden or paused, but part of a swap this member still has.
           or (l.status = 'paused' and exists (
             select 1 from exchanges e
             where ${viewerId}::uuid in (e.host_id, e.requester_id)
               and l.id in (e.host_listing_id, e.requester_listing_id)
               and (e.status = 'confirmed'
                    or (e.status = 'requested' and e.expires_at > now())))))
  `);
  const row = rows[0];
  if (!row) return null;

  // Free months in the next year: under half the month taken.
  const { rows: busy } = await db.execute<{
    month: string;
    nights: number;
  }>(sql`
    select to_char(m, 'YYYY-MM') as month,
           coalesce(sum(upper(r) - lower(r)), 0)::int as nights
    from generate_series(date_trunc('month', now())::date, (date_trunc('month', now()) + interval '11 months')::date, interval '1 month') m
    left join lateral (
      select c.period * daterange(m::date, (m + interval '1 month')::date) as r
      from calendar_entries c
      where c.listing_id = ${id}::uuid and ${takenSql("c")}
        and c.period && daterange(m::date, (m + interval '1 month')::date)
    ) taken on true
    group by m order by m
  `);
  const available = busy
    .filter((month) => month.nights < 14)
    .map((month) => MONTHS[Number(month.month.slice(5)) - 1]!);

  const [{ reviews }, photos] = await Promise.all([
    listListingReviews(db, { listingId: id, limit: 6 }),
    db
      .select()
      .from(listingPhotos)
      .where(eq(listingPhotos.listingId, id))
      .orderBy(listingPhotos.position, listingPhotos.id),
  ]);
  const amenityWords = row.amenities.filter(
    (a): a is Amenity => a in AMENITY_LABELS,
  );
  const name = row.display_name;

  return {
    id: row.id,
    ownerId: row.owner_id,
    city: row.city,
    country: countryName(row.country_code),
    neighborhood: row.neighborhood ?? "",
    title: row.title,
    kind: HOME_TYPE_LABELS[row.home_type],
    bedrooms: row.bedrooms,
    beds: row.beds ?? Math.max(1, row.bedrooms),
    guests: row.sleeps,
    sizeM2: row.size_m2 ?? 0,
    wifiMbps: row.wifi_mbps,
    wifiTested: row.wifi_tested_at && ago(row.wifi_tested_at),
    workspace:
      row.workspace_note ??
      (row.has_office_with_door
        ? "Room with a door"
        : row.has_workspace
          ? "A desk"
          : "No dedicated desk"),
    workExtras: amenityWords.flatMap((a) =>
      WORK_EXTRAS[a] ? [WORK_EXTRAS[a]!] : [],
    ),
    timezone: utcOffset(row.time_zone),
    coworking: { name: "", walkMinutes: 0, count: 0 },
    stay: {
      minWeeks: Math.max(1, Math.round(row.min_nights / 7)),
      maxWeeks: Math.max(1, Math.round(row.max_nights / 7)),
    },
    available,
    swapTypes: [
      ...(row.accepts_swaps ? (["swap"] as const) : []),
      ...(row.accepts_points ? (["points"] as const) : []),
    ],
    pointsPerNight: row.points_per_night,
    wantsToVisit: row.wants_to_visit,
    rating: row.rating_avg === null ? 0 : Number(row.rating_avg),
    reviewCount: row.review_count,
    amenities: amenityWords
      .filter((a) => !WORK_EXTRAS[a])
      .map((a) => AMENITY_LABELS[a]),
    rules: row.house_rules,
    description: row.description,
    host: {
      name,
      initials: initialsOf(name),
      tone: toneFor(row.owner_id),
      work: row.work ?? "Member",
      languages: row.languages,
      swaps: row.swaps,
      verified: row.verified,
      memberSince: String(new Date(row.member_since).getUTCFullYear()),
    },
    reviews: reviews.map((review) => ({
      author: review.authorName,
      initials: initialsOf(review.authorName),
      tone: toneFor(review.authorId),
      from: "Swapyx",
      when: monthYear.format(review.publishedAt),
      stay: "",
      body: review.body,
    })),
    cover: coverFor(row.id, photos[0]?.cardUrl),
    gallery: galleryFor(row.id),
    photos: photos.map((photo) => ({
      url: photo.largeUrl,
      thumbnail: photo.cardUrl,
      width: photo.width,
      height: photo.height,
      label: PHOTO_ROOM_LABELS[photo.room as PhotoRoom] ?? null,
    })),
    isPublic: row.status === "published",
  };
}
