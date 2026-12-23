import { locales } from "@swapyx/i18n";
import type { Database } from "@swapyx/db";
import type { ListingSearch, MapSearch } from "@swapyx/validation";
import { sql, type SQL } from "drizzle-orm";
import { takenSql } from "./calendar";
import { DomainError } from "./errors";
import { coverPhotoSql } from "./hosting";
import { shortestStaySql } from "./swap-rules";

/**
 * Finding homes: the explore list, the map and the place suggestions.
 *
 * Everything runs in Postgres, on indexes made for it in migration 0005:
 *  - the map box and "within N km" use PostGIS (GiST on listings.location);
 *  - the search box uses a full-text document without accents (GIN), with
 *    trigram similarity on the city name as a fallback for typos;
 *  - free dates use the same GiST index as the no-double-booking rule.
 *
 * Pages use keyset cursors (the last row's sort value and id), not
 * offsets, so page 40 costs what page 1 costs and a home published while
 * someone scrolls doesn't shift the next page.
 */

export type SearchViewer = { userId: string } | null;

export type ListingSummary = {
  id: string;
  title: string;
  city: string;
  countryCode: string;
  neighborhood: string | null;
  homeType: "apartment" | "house" | "studio";
  bedrooms: number;
  beds: number | null;
  sleeps: number;
  sizeM2: number | null;
  wifiMbps: number | null;
  hasWorkspace: boolean;
  hasOfficeWithDoor: boolean;
  /** The first photo, or null while the home has none. */
  photoUrl: string | null;
  homeVerified: boolean;
  acceptsSwaps: boolean;
  acceptsPoints: boolean;
  pointsPerNight: number;
  minNights: number;
  maxNights: number;
  ratingAvg: number | null;
  reviewCount: number;
  amenities: string[];
  /** About 100 m off the real place: the exact address stays private. */
  lat: number | null;
  lng: number | null;
  /** Only when searching near a place. */
  distanceKm: number | null;
  host: {
    id: string;
    displayName: string;
    avatarUrl: string | null;
    /** Their ID; whether the home is, is homeVerified. */
    verified: boolean;
    wantsToVisit: string[];
  };
  /** The host wants to visit the viewer's city: a two-way swap is likely. */
  wantsViewerCity: boolean;
};

export type SearchPage = {
  items: ListingSummary[];
  nextCursor: string | null;
  /** On the first page only; capped at TOTAL_CAP (shown as "1,000+"). */
  total: number | null;
};

export const TOTAL_CAP = 1000;
/** Above this many homes in view, the map gets clusters instead of pins. */
export const MAP_PIN_LIMIT = 400;
/** Zoomed out further than this (a region, a country), nearby homes are
 *  grouped even when there are few, so pins don't pile up on each other. */
export const MAP_CLUSTER_BELOW_ZOOM = 9;

// ── Text ────────────────────────────────────────────────────────────────

/** Lowercase, without accents: "Brașov" → "brasov". */
export function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** "lisb alf" → "lisb:* & alf:*", safe to pass to to_tsquery. */
export function prefixQuery(value: string): string | null {
  const words = foldText(value)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0)
    .slice(0, 8);
  return words.length ? words.map((word) => `${word}:*`).join(" & ") : null;
}

/** Today's code for a country: DE for DD, GB for UK. */
function currentCountryCode(code: string): string {
  return new Intl.Locale("und", { region: code }).region ?? code;
}

let countryNames: Map<string, string> | undefined;

/** Country names in every language of the site, folded, to their ISO code. */
function countryIndex(): Map<string, string> {
  if (countryNames) return countryNames;
  countryNames = new Map();
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const names = locales.map(
    (locale) => new Intl.DisplayNames([locale], { type: "region" }),
  );
  for (const a of letters) {
    for (const b of letters) {
      const code = a + b;
      // Retired codes share a name with today's: DD is "Germany" too.
      if (currentCountryCode(code) !== code) continue;
      for (const display of names) {
        const name = display.of(code);
        // Unknown codes come back unchanged.
        if (!name || name === code) continue;
        // The first language to use a name keeps it.
        const folded = foldText(name);
        if (!countryNames.has(folded)) countryNames.set(folded, code);
      }
    }
  }
  return countryNames;
}

/** "Portugal", "portugalia", "PT" → "PT"; anything else → null. */
export function countryCodeFor(value: string): string | null {
  const folded = foldText(value.trim());
  if (/^[a-z]{2}$/.test(folded)) {
    const code = currentCountryCode(folded.toUpperCase());
    return [...countryIndex().values()].includes(code) ? code : null;
  }
  return countryIndex().get(folded) ?? null;
}

// ── Filters ─────────────────────────────────────────────────────────────

type Filters = Omit<ListingSearch, "sort" | "cursor" | "limit">;

/** Every WHERE condition for these filters, on listings l / profile p. */
function conditions(filters: Filters, viewer: SearchViewer): SQL[] {
  const where: SQL[] = [sql`l.status = 'published'`, sql`u.status = 'active'`];

  if (viewer) {
    where.push(sql`l.owner_id <> ${viewer.userId}::uuid`);
    where.push(sql`not exists (
      select 1 from user_blocks b
      where (b.blocker_id = ${viewer.userId}::uuid and b.blocked_id = l.owner_id)
         or (b.blocker_id = l.owner_id and b.blocked_id = ${viewer.userId}::uuid)
    )`);
  }

  if (filters.q) {
    const text: SQL[] = [];
    const tsquery = prefixQuery(filters.q);
    if (tsquery) {
      text.push(
        sql`l.search_document @@ to_tsquery('simple', ${tsquery})`,
        sql`swapyx_unaccent(lower(l.city)) % ${foldText(filters.q)}`,
      );
    }
    const country = countryCodeFor(filters.q);
    if (country) text.push(sql`l.country_code = ${country}`);
    where.push(text.length ? sql`(${sql.join(text, sql` or `)})` : sql`false`);
  }

  if (filters.bbox) {
    const { west, south, east, north } = filters.bbox;
    const box = (w: number, e: number) =>
      sql`l.location && st_makeenvelope(${w}::float8, ${south}::float8, ${e}::float8, ${north}::float8, 4326)`;
    // A map can show the date line in the middle (west > east): two boxes.
    where.push(
      west <= east
        ? box(west, east)
        : sql`(${box(west, 180)} or ${box(-180, east)})`,
    );
  }

  if (filters.near) {
    where.push(sql`st_dwithin(
      l.location::geography,
      st_setsrid(st_makepoint(${filters.near.lng}::float8, ${filters.near.lat}::float8), 4326)::geography,
      ${filters.radiusKm * 1000}::float8
    )`);
  }

  if (filters.checkIn && filters.checkOut) {
    const nights = Math.round(
      (Date.parse(filters.checkOut) - Date.parse(filters.checkIn)) / 86_400_000,
    );
    where.push(
      sql`${shortestStaySql("l")} <= ${nights}::int and l.max_nights >= ${nights}::int`,
    );
    where.push(sql`not exists (
      select 1 from calendar_entries c
      where c.listing_id = l.id and ${takenSql("c")}
        and c.period && daterange(${filters.checkIn}::date, ${filters.checkOut}::date, '[)')
    )`);
  } else if (filters.nights) {
    where.push(
      sql`${shortestStaySql("l")} <= ${filters.nights}::int and l.max_nights >= ${filters.nights}::int`,
    );
  }

  if (filters.guests) where.push(sql`l.sleeps >= ${filters.guests}::int`);
  if (filters.bedrooms) where.push(sql`l.bedrooms >= ${filters.bedrooms}::int`);
  if (filters.types?.length) {
    where.push(
      sql`l.home_type in (${sql.join(
        filters.types.map((type: string) => sql`${type}::home_type`),
        sql`, `,
      )})`,
    );
  }
  if (filters.swap === "swap") where.push(sql`l.accepts_swaps`);
  if (filters.swap === "points" || filters.maxPoints) {
    where.push(sql`l.accepts_points`);
  }
  if (filters.maxPoints) {
    where.push(sql`l.points_per_night <= ${filters.maxPoints}::int`);
  }
  if (filters.wifi) where.push(sql`l.wifi_mbps >= ${filters.wifi}::int`);
  if (filters.workspace) where.push(sql`l.has_workspace`);
  if (filters.office) where.push(sql`l.has_office_with_door`);
  if (filters.amenities?.length) {
    where.push(
      sql`l.amenities @> ${`{${filters.amenities.join(",")}}`}::text[]`,
    );
  }
  if (filters.rating) where.push(sql`l.rating_avg >= ${filters.rating}::real`);
  if (filters.verified) where.push(hostVerified);
  if (filters.wantsMyCity) {
    where.push(viewer ? wantsViewerCity(viewer) : sql`false`);
  }
  return where;
}

const hostVerified = sql`exists (
  select 1 from identity_verifications v
  where v.user_id = l.owner_id and v.kind = 'identity' and v.status = 'verified'
)`;

/** The host lists the city of one of the viewer's published homes. */
function wantsViewerCity(viewer: { userId: string }): SQL {
  return sql`exists (
    select 1 from listings mine
    where mine.owner_id = ${viewer.userId}::uuid and mine.status = 'published'
      and swapyx_unaccent(lower(mine.city)) in (
        select swapyx_unaccent(lower(w)) from unnest(p.wants_to_visit) w
      )
  )`;
}

const FROM = sql`
  from listings l
  join users u on u.id = l.owner_id
  join user_profiles p on p.user_id = l.owner_id
`;

// ── Sorting and cursors ─────────────────────────────────────────────────

type Sort = ListingSearch["sort"];

/** Bayesian average: a home with one 5-star review doesn't beat one with
 *  forty 4.9s. Unreviewed homes count as 4.5 from 3 reviews. */
const weightedRating = sql`((coalesce(l.rating_avg, 0) * l.review_count + 4.5 * 3) / (l.review_count + 3))`;

function sortKey(
  sort: Sort,
  filters: Filters,
  viewer: SearchViewer,
): {
  expr: SQL;
  dir: "asc" | "desc";
} {
  switch (sort) {
    case "newest":
      return {
        expr: sql`extract(epoch from coalesce(l.published_at, l.created_at))::float8`,
        dir: "desc",
      };
    case "points_asc":
      return { expr: sql`l.points_per_night::float8`, dir: "asc" };
    case "points_desc":
      return { expr: sql`l.points_per_night::float8`, dir: "desc" };
    case "wifi":
      return { expr: sql`coalesce(l.wifi_mbps, 0)::float8`, dir: "desc" };
    case "rating":
      return { expr: sql`${weightedRating}::float8`, dir: "desc" };
    case "distance":
      return { expr: distanceExpr(filters), dir: "asc" };
    case "recommended":
    default:
      // Reviews first, then what makes a home good to live and work in.
      return {
        expr: sql`(
          ${weightedRating} * 20
          + least(coalesce(l.wifi_mbps, 0), 500) / 50.0
          + case when l.has_office_with_door then 6 when l.has_workspace then 4 else 0 end
          + case when l.accepts_swaps and l.accepts_points then 2 else 0 end
          -- A nudge: a quarter of a star. The Terms name it as a criterion.
          + case when ${hostVerified} then 5 else 0 end
          + ${viewer ? sql`case when ${wantsViewerCity(viewer)} then 15 else 0 end` : sql`0`}
        )::float8`,
        dir: "desc",
      };
  }
}

function distanceExpr(filters: Filters): SQL {
  if (!filters.near) return sql`null::float8`;
  return sql`(st_distance(
    l.location::geography,
    st_setsrid(st_makepoint(${filters.near.lng}::float8, ${filters.near.lat}::float8), 4326)::geography
  ) / 1000.0)::float8`;
}

type Cursor = { s: Sort; v: number; id: string };

function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

function decodeCursor(value: string, sort: Sort): Cursor {
  try {
    const cursor = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    ) as Cursor;
    if (
      cursor.s === sort &&
      typeof cursor.v === "number" &&
      Number.isFinite(cursor.v) &&
      /^[0-9a-f-]{36}$/.test(cursor.id)
    ) {
      return cursor;
    }
  } catch {
    // Falls through to the error below.
  }
  throw new DomainError("INVALID", "This page link is out of date.");
}

// ── Rows ────────────────────────────────────────────────────────────────

type Row = {
  id: string;
  title: string;
  city: string;
  country_code: string;
  neighborhood: string | null;
  home_type: ListingSummary["homeType"];
  bedrooms: number;
  beds: number | null;
  sleeps: number;
  size_m2: number | null;
  wifi_mbps: number | null;
  has_workspace: boolean;
  has_office_with_door: boolean;
  accepts_swaps: boolean;
  accepts_points: boolean;
  points_per_night: number;
  min_nights: number;
  max_nights: number;
  rating_avg: number | null;
  review_count: number;
  amenities: string[];
  lat: number | null;
  lng: number | null;
  distance_km: number | null;
  owner_id: string;
  display_name: string;
  avatar_url: string | null;
  verified: boolean;
  home_verified: boolean;
  wants_to_visit: string[];
  wants_viewer_city: boolean;
  photo_url: string | null;
  sort_value: number;
};

function columns(filters: Filters, viewer: SearchViewer, sortExpr: SQL): SQL {
  return sql`
    l.id, l.title, l.city, l.country_code, l.neighborhood, l.home_type,
    l.bedrooms, l.beds, l.sleeps, l.size_m2, l.wifi_mbps, l.has_workspace,
    l.has_office_with_door, l.accepts_swaps, l.accepts_points,
    l.points_per_night, ${shortestStaySql("l")} as min_nights, l.max_nights,
    l.rating_avg,
    l.review_count, l.amenities,
    -- About 100 m of precision: enough for a map, not for a doorstep.
    round(l.latitude_e5 / 100.0) / 1000.0 as lat,
    round(l.longitude_e5 / 100.0) / 1000.0 as lng,
    ${filters.near ? distanceExpr(filters) : sql`null::float8`} as distance_km,
    l.owner_id, p.display_name, p.avatar_url,
    ${hostVerified} as verified, l.verified_at is not null as home_verified,
    p.wants_to_visit,
    ${viewer ? wantsViewerCity(viewer) : sql`false`} as wants_viewer_city,
    ${coverPhotoSql("l")} as photo_url,
    ${sortExpr} as sort_value
  `;
}

function toSummary(row: Row): ListingSummary {
  return {
    id: row.id,
    title: row.title,
    city: row.city,
    countryCode: row.country_code,
    neighborhood: row.neighborhood,
    homeType: row.home_type,
    bedrooms: row.bedrooms,
    beds: row.beds,
    sleeps: row.sleeps,
    sizeM2: row.size_m2,
    wifiMbps: row.wifi_mbps,
    hasWorkspace: row.has_workspace,
    hasOfficeWithDoor: row.has_office_with_door,
    photoUrl: row.photo_url,
    homeVerified: row.home_verified,
    acceptsSwaps: row.accepts_swaps,
    acceptsPoints: row.accepts_points,
    pointsPerNight: row.points_per_night,
    minNights: row.min_nights,
    maxNights: row.max_nights,
    ratingAvg: row.rating_avg === null ? null : Number(row.rating_avg),
    reviewCount: row.review_count,
    amenities: row.amenities,
    lat: row.lat === null ? null : Number(row.lat),
    lng: row.lng === null ? null : Number(row.lng),
    distanceKm:
      row.distance_km === null
        ? null
        : Math.round(Number(row.distance_km) * 10) / 10,
    host: {
      id: row.owner_id,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      verified: row.verified,
      wantsToVisit: row.wants_to_visit,
    },
    wantsViewerCity: row.wants_viewer_city,
  };
}

// ── Queries ─────────────────────────────────────────────────────────────

export async function searchListings(
  db: Database,
  search: ListingSearch,
  viewer: SearchViewer = null,
): Promise<SearchPage> {
  const { sort, cursor, limit, ...filters } = search;
  const where = conditions(filters, viewer);
  const key = sortKey(sort, filters, viewer);
  const after = cursor ? decodeCursor(cursor, sort) : null;
  const dir = key.dir === "asc" ? sql`asc` : sql`desc`;

  const page = after
    ? sql`where (sort_value, id) ${key.dir === "asc" ? sql`>` : sql`<`} (${after.v}::float8, ${after.id}::uuid)`
    : sql``;

  const { rows } = await db.execute<Row>(sql`
    select * from (
      select ${columns(filters, viewer, key.expr)}
      ${FROM}
      where ${sql.join(where, sql` and `)}
    ) ranked
    ${page}
    order by sort_value ${dir}, id ${dir}
    limit ${limit + 1}
  `);

  const items = rows.slice(0, limit).map(toSummary);
  const last = rows.length > limit ? rows[limit - 1] : undefined;
  const nextCursor = last
    ? encodeCursor({ s: sort, v: Number(last.sort_value), id: last.id })
    : null;

  let total: number | null = null;
  if (!after) {
    const { rows: counted } = await db.execute<{ n: number }>(sql`
      select count(*)::int as n from (
        select 1 ${FROM} where ${sql.join(where, sql` and `)} limit ${TOTAL_CAP}
      ) capped
    `);
    total = counted[0]?.n ?? 0;
  }
  return { items, nextCursor, total };
}

/** A stay someone could travel to: where it is and when. */
export type StayOption = {
  lat: number;
  lng: number;
  /** YYYY-MM-DD */
  checkIn: string;
  checkOut: string;
};

/**
 * The best homes for each stay, within radiusKm of its place, free on its
 * dates and open to that many nights: the same rules as a search with those
 * dates, for hundreds of stays in one query. The answer has the homes of
 * options[i] at i, best first.
 */
export async function matchStays(
  db: Database,
  options: StayOption[],
  viewer: SearchViewer = null,
  { radiusKm = 100, perStay = 3 } = {},
): Promise<ListingSummary[][]> {
  const found: ListingSummary[][] = options.map(() => []);
  if (!options.length) return found;

  const filters: Filters = { radiusKm };
  const key = sortKey("recommended", filters, viewer);
  const where = conditions(filters, viewer);
  const stays = options.map((stay, at) => ({
    at,
    lat: stay.lat,
    lng: stay.lng,
    check_in: stay.checkIn,
    check_out: stay.checkOut,
  }));
  const { rows } = await db.execute<Row & { at: number }>(sql`
    select stay.at, home.*
    from jsonb_to_recordset(${JSON.stringify(stays)}::jsonb)
      as stay(at int, lat float8, lng float8, check_in date, check_out date)
    cross join lateral (
      select ${columns(filters, viewer, key.expr)}
      ${FROM}
      where ${sql.join(where, sql` and `)}
        and st_dwithin(
          l.location::geography,
          st_setsrid(st_makepoint(stay.lng, stay.lat), 4326)::geography,
          ${radiusKm * 1000}::float8
        )
        and stay.check_out - stay.check_in between ${shortestStaySql("l")} and l.max_nights
        and not exists (
          select 1 from calendar_entries c
          where c.listing_id = l.id and ${takenSql("c")}
            and c.period && daterange(stay.check_in, stay.check_out, '[)')
        )
      order by sort_value desc, l.id desc
      limit ${perStay}
    ) home
    order by stay.at, home.sort_value desc, home.id desc
  `);
  for (const row of rows) found[row.at]!.push(toSummary(row));
  return found;
}

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  city: string;
  title: string;
  pointsPerNight: number;
  acceptsSwaps: boolean;
  acceptsPoints: boolean;
  ratingAvg: number | null;
};

export type MapCluster = {
  lat: number;
  lng: number;
  count: number;
  /** Zoom to this box to split the cluster: west, south, east, north. */
  bounds: [number, number, number, number];
};

export type MapResult =
  | { kind: "pins"; pins: MapPin[]; total: number }
  | { kind: "clusters"; clusters: MapCluster[]; pins: MapPin[]; total: number };

/**
 * What the map shows for the visible area: every home as a pin when the
 * map is zoomed in on a city and there are few, otherwise clusters on a
 * grid that gets finer as the map zooms in (a cell is about 60 screen
 * pixels), so the answer stays small whether there are 50 homes in view
 * or 50,000. A cell with one home in it is sent as a pin.
 */
export async function searchMap(
  db: Database,
  search: MapSearch,
  viewer: SearchViewer = null,
  options: { pinLimit?: number } = {},
): Promise<MapResult> {
  const pinLimit = options.pinLimit ?? MAP_PIN_LIMIT;
  if (!search.bbox) {
    throw new DomainError("INVALID", "The map needs an area (bbox).");
  }
  const { zoom } = search;
  const filters: Filters = { ...search };
  const where = sql.join(conditions(filters, viewer), sql` and `);

  const { rows: counted } = await db.execute<{ n: number }>(sql`
    select count(*)::int as n from (
      select 1 ${FROM} where ${where} limit ${pinLimit + 1}
    ) capped
  `);
  const inView = counted[0]?.n ?? 0;

  const pinColumns = sql`
    l.id, l.city, l.title, l.points_per_night, l.accepts_swaps,
    l.accepts_points, l.rating_avg,
    round(l.latitude_e5 / 100.0) / 1000.0 as lat,
    round(l.longitude_e5 / 100.0) / 1000.0 as lng
  `;
  type PinRow = {
    id: string;
    city: string;
    title: string;
    points_per_night: number;
    accepts_swaps: boolean;
    accepts_points: boolean;
    rating_avg: number | null;
    lat: number;
    lng: number;
  };
  const toPin = (row: PinRow): MapPin => ({
    id: row.id,
    city: row.city,
    title: row.title,
    pointsPerNight: row.points_per_night,
    acceptsSwaps: row.accepts_swaps,
    acceptsPoints: row.accepts_points,
    ratingAvg: row.rating_avg === null ? null : Number(row.rating_avg),
    lat: Number(row.lat),
    lng: Number(row.lng),
  });

  if (inView <= pinLimit && zoom >= MAP_CLUSTER_BELOW_ZOOM) {
    const { rows } = await db.execute<PinRow>(sql`
      select ${pinColumns} ${FROM} where ${where} order by l.id
    `);
    return { kind: "pins", pins: rows.map(toPin), total: inView };
  }

  // 256 px tiles: a cell of 360 / 2^zoom / 4 degrees is about 64 px wide.
  const cell = 360 / 2 ** Math.floor(zoom) / 4;
  const { rows } = await db.execute<{
    lat: number;
    lng: number;
    n: number;
    west: number;
    south: number;
    east: number;
    north: number;
    one_id: string;
  }>(sql`
    select avg(st_y(l.location))::float8 as lat,
           avg(st_x(l.location))::float8 as lng,
           count(*)::int as n,
           min(st_x(l.location))::float8 as west,
           min(st_y(l.location))::float8 as south,
           max(st_x(l.location))::float8 as east,
           max(st_y(l.location))::float8 as north,
           (array_agg(l.id order by l.id))[1] as one_id
    ${FROM}
    where ${where}
    group by st_snaptogrid(l.location, ${cell}::float8)
  `);

  const singles = rows.filter((row) => row.n === 1).map((row) => row.one_id);
  let pins: MapPin[] = [];
  if (singles.length) {
    const { rows: pinRows } = await db.execute<PinRow>(sql`
      select ${pinColumns} from listings l
      where l.id in (${sql.join(
        singles.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
    `);
    pins = pinRows.map(toPin);
  }
  const clusters = rows
    .filter((row) => row.n > 1)
    .map((row) => ({
      lat: Math.round(Number(row.lat) * 1000) / 1000,
      lng: Math.round(Number(row.lng) * 1000) / 1000,
      count: row.n,
      bounds: [row.west, row.south, row.east, row.north].map(
        (v) => Math.round(Number(v) * 1000) / 1000,
      ) as MapCluster["bounds"],
    }));
  const total = rows.reduce((sum, row) => sum + row.n, 0);
  return { kind: "clusters", clusters, pins, total };
}

export type PlaceSuggestion = {
  kind: "city" | "country";
  label: string;
  city: string | null;
  countryCode: string;
  homes: number;
  lat: number | null;
  lng: number | null;
};

/** Places with homes, for the "Where" box as the member types. */
export async function suggestPlaces(
  db: Database,
  query: string,
  limit = 8,
): Promise<PlaceSuggestion[]> {
  const folded = foldText(query.trim()).slice(0, 60);
  if (folded.length < 2) return [];

  const { rows } = await db.execute<{
    city: string;
    country_code: string;
    homes: number;
    lat: number | null;
    lng: number | null;
  }>(sql`
    select l.city, l.country_code, count(*)::int as homes,
           round(avg(st_y(l.location))::numeric, 3)::float8 as lat,
           round(avg(st_x(l.location))::numeric, 3)::float8 as lng,
           max(similarity(swapyx_unaccent(lower(l.city)), ${folded})) as score
    from listings l join users u on u.id = l.owner_id
    where l.status = 'published' and u.status = 'active'
      and (swapyx_unaccent(lower(l.city)) like ${`${folded.replace(/[%_\\]/g, "\\$&")}%`}
           or swapyx_unaccent(lower(l.city)) % ${folded})
    group by l.city, l.country_code
    order by score desc, homes desc
    limit ${limit}
  `);
  const places: PlaceSuggestion[] = rows.map((row) => ({
    kind: "city",
    label: row.city,
    city: row.city,
    countryCode: row.country_code,
    homes: row.homes,
    lat: row.lat === null ? null : Number(row.lat),
    lng: row.lng === null ? null : Number(row.lng),
  }));

  const country = countryCodeFor(query);
  if (country) {
    const { rows: counted } = await db.execute<{ n: number }>(sql`
      select count(*)::int as n from listings l join users u on u.id = l.owner_id
      where l.status = 'published' and u.status = 'active' and l.country_code = ${country}
    `);
    const homes = counted[0]?.n ?? 0;
    if (homes > 0) {
      places.unshift({
        kind: "country",
        label:
          new Intl.DisplayNames(["en"], { type: "region" }).of(country) ??
          country,
        city: null,
        countryCode: country,
        homes,
        lat: null,
        lng: null,
      });
    }
  }
  return places.slice(0, limit);
}
