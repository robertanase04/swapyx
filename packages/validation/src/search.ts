import { z } from "zod";
import { AMENITIES } from "./amenities";

/**
 * The query string of GET /api/v1/listings and of the explore page, so a
 * search can be shared as a link. Every field is optional; values that
 * don't parse are rejected rather than ignored, so a typo in a link shows
 * up instead of silently widening the search.
 */

export const HOME_TYPES = ["apartment", "house", "studio"] as const;
export const SEARCH_SORTS = [
  "recommended",
  "newest",
  "points_asc",
  "points_desc",
  "wifi",
  "rating",
  "distance",
] as const;
export const SEARCH_PAGE_MAX = 48;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), {
    message: "Not a real date.",
  });

const bool = z
  .enum(["1", "0", "true", "false"])
  .transform((value) => value === "1" || value === "true");

/** "a,b,c" or repeated keys, read as a list without blanks or repeats. */
function splitList(value: unknown): unknown {
  if (typeof value !== "string" && !Array.isArray(value)) return value;
  const parts = (Array.isArray(value) ? value : value.split(","))
    .map((part) => String(part).trim())
    .filter(Boolean);
  return [...new Set(parts)];
}
const list = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(splitList, z.array(z.enum(values)).max(30));

const numbers = (count: number) =>
  z
    .string()
    .transform((value) => value.split(",").map(Number))
    .refine((parts) => parts.length === count && parts.every(Number.isFinite), {
      message: `Expected ${count} numbers separated by commas.`,
    });

const int = (min: number, max: number) =>
  z.coerce.number().int().min(min).max(max);

export const listingSearchSchema = z
  .object({
    /** City, country, neighbourhood or words from the title. */
    q: z.string().trim().max(100).optional(),
    /** Visible map area: west,south,east,north in degrees. */
    bbox: numbers(4)
      .refine(
        ([w, s, e, n]) =>
          s! >= -90 && n! <= 90 && s! < n! && w! >= -180 && e! <= 180,
        { message: "Not a valid map area." },
      )
      .transform(([west, south, east, north]) => ({
        west: west!,
        south: south!,
        east: east!,
        north: north!,
      }))
      .optional(),
    /** Centre for "within N km": lat,lng. */
    near: numbers(2)
      .refine(([lat, lng]) => Math.abs(lat!) <= 90 && Math.abs(lng!) <= 180, {
        message: "Not a valid place.",
      })
      .transform(([lat, lng]) => ({ lat: lat!, lng: lng! }))
      .optional(),
    radiusKm: int(1, 500).default(25),
    checkIn: isoDate.optional(),
    checkOut: isoDate.optional(),
    /** Without dates: homes that take a stay this long. */
    nights: int(1, 365).optional(),
    guests: int(1, 16).optional(),
    bedrooms: int(0, 10).optional(),
    types: list(HOME_TYPES).optional(),
    /** How the member wants to pay: a two-way swap or points. */
    swap: z.enum(["swap", "points"]).optional(),
    maxPoints: int(1, 100_000).optional(),
    wifi: int(1, 10_000).optional(),
    workspace: bool.optional(),
    office: bool.optional(),
    amenities: list(AMENITIES).optional(),
    rating: z.coerce.number().min(1).max(5).optional(),
    /** Only hosts with a verified ID. */
    verified: bool.optional(),
    /** Only hosts who want to visit the member's own city. */
    wantsMyCity: bool.optional(),
    sort: z.enum(SEARCH_SORTS).default("recommended"),
    cursor: z.string().max(500).optional(),
    limit: int(1, SEARCH_PAGE_MAX).default(24),
  })
  .superRefine((value, ctx) => {
    if (Boolean(value.checkIn) !== Boolean(value.checkOut)) {
      ctx.addIssue({
        code: "custom",
        path: [value.checkIn ? "checkOut" : "checkIn"],
        message: "Choose both dates.",
      });
    } else if (value.checkIn && value.checkOut) {
      const nights =
        (Date.parse(value.checkOut) - Date.parse(value.checkIn)) / 86_400_000;
      if (nights < 1 || nights > 365) {
        ctx.addIssue({
          code: "custom",
          path: ["checkOut"],
          message: "Check-out must be 1 to 365 nights after check-in.",
        });
      }
    }
    if (value.sort === "distance" && !value.near) {
      ctx.addIssue({
        code: "custom",
        path: ["sort"],
        message: "Sorting by distance needs a place (near).",
      });
    }
  });

export type ListingSearchInput = z.input<typeof listingSearchSchema>;
export type ListingSearch = z.output<typeof listingSearchSchema>;

/** For the map: the same filters, plus the zoom level for clustering. */
export const mapSearchSchema = z.intersection(
  listingSearchSchema,
  z.object({ zoom: z.coerce.number().min(0).max(22).default(4) }),
);
export type MapSearch = z.output<typeof mapSearchSchema>;

/**
 * Turns URLSearchParams into the plain object the schemas read: a key that
 * appears more than once becomes a list, empty values are dropped.
 */
export function searchParamsToObject(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  const entries =
    params instanceof URLSearchParams
      ? [...params.entries()]
      : Object.entries(params).flatMap(([key, value]) =>
          value === undefined
            ? []
            : Array.isArray(value)
              ? value.map((v) => [key, v] as [string, string])
              : [[key, value] as [string, string]],
        );
  for (const [key, value] of entries) {
    if (value === "") continue;
    const existing = out[key];
    if (existing === undefined) out[key] = value;
    else
      out[key] = Array.isArray(existing)
        ? [...existing, value]
        : [existing, value];
  }
  return out;
}
