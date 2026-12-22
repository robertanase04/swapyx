import { z } from "zod";
import { AMENITIES } from "./amenities";
import { HOME_TYPES } from "./search";

/**
 * What a member can write about their own home, one schema per section of
 * the home editor. A draft may be incomplete: these check that each value
 * makes sense, and publishBlockers in @swapyx/core checks what's missing
 * before a home goes public.
 */

export const TITLE_MIN = 10;
export const TITLE_MAX = 80;
export const DESCRIPTION_MIN = 80;
export const DESCRIPTION_MAX = 3000;
export const PHOTOS_MIN = 5;
export const PHOTOS_MAX = 20;
export const POINTS_MIN = 5;
export const POINTS_MAX = 200;
export const RULES_MAX = 10;

export const PHOTO_ROOMS = [
  "living_room",
  "bedroom",
  "workspace",
  "kitchen",
  "bathroom",
  "outside",
  "view",
] as const;
export type PhotoRoom = (typeof PHOTO_ROOMS)[number];
export const photoRoomSchema = z.enum(PHOTO_ROOMS).nullable();

/** Text on one line, with the ends trimmed. */
const line = (max: number, message: string) =>
  z
    .string()
    .transform((value) => value.replace(/\s+/g, " ").trim())
    .pipe(z.string().max(max, message));
const optionalLine = (max: number, message: string) =>
  line(max, message).transform((value) => value || null);

const count = (min: number, max: number, what: string) =>
  z
    .number({ error: `Enter ${what}.` })
    .int({ error: "Use a whole number." })
    .min(min, `At least ${min}.`)
    .max(max, `At most ${max}.`);

const rooms = {
  homeType: z.enum(HOME_TYPES),
  bedrooms: count(0, 20, "the number of bedrooms"),
  sleeps: count(1, 30, "how many people can sleep there"),
};

const place = {
  city: line(80, "Use at most 80 characters.").pipe(
    z.string().min(1, "Choose your town or city."),
  ),
  countryCode: z.string().regex(/^[A-Z]{2}$/, "Choose a country."),
};
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);

/** The coordinates here are the town's, only to find its time zone. */
export const homeStartSchema = z.object({
  ...rooms,
  ...place,
  latitude,
  longitude,
});
export type HomeStart = z.infer<typeof homeStartSchema>;

export const homeAboutSchema = z.object({
  ...rooms,
  title: line(TITLE_MAX, `Use at most ${TITLE_MAX} characters.`),
  description: z
    .string()
    .trim()
    .max(DESCRIPTION_MAX, `Use at most ${DESCRIPTION_MAX} characters.`),
  beds: count(1, 40, "the number of beds").nullable(),
  sizeM2: count(8, 2000, "the size").nullable(),
});

export const homePlaceSchema = z.object({
  ...place,
  /** Where the owner put the pin; null until they do. */
  pin: z.object({ latitude, longitude }).nullable(),
  neighborhood: optionalLine(60, "Use at most 60 characters."),
  streetAddress: optionalLine(160, "Use at most 160 characters."),
});

export const homeWorkSchema = z.object({
  hasWorkspace: z.boolean(),
  hasOfficeWithDoor: z.boolean(),
  workspaceNote: optionalLine(160, "Use at most 160 characters."),
  wifiMbps: count(1, 10_000, "the speed").nullable(),
  amenities: z.array(z.enum(AMENITIES)).max(AMENITIES.length),
});

export const homeComfortsSchema = z.object({
  amenities: z.array(z.enum(AMENITIES)).max(AMENITIES.length),
  houseRules: z
    .array(line(120, "Keep each rule under 120 characters."))
    .max(RULES_MAX, `Use at most ${RULES_MAX} rules.`)
    .transform((rules) => [...new Set(rules.filter(Boolean))]),
});

export const homeTermsSchema = z
  .object({
    acceptsSwaps: z.boolean(),
    acceptsPoints: z.boolean(),
    pointsPerNight: count(POINTS_MIN, POINTS_MAX, "points per night"),
    minNights: count(1, 365, "the shortest stay"),
    maxNights: count(1, 365, "the longest stay"),
  })
  .refine((terms) => terms.acceptsSwaps || terms.acceptsPoints, {
    path: ["acceptsSwaps"],
    message: "Choose at least one way to stay.",
  })
  .refine((terms) => terms.maxNights >= terms.minNights, {
    path: ["maxNights"],
    message: "The longest stay can't be shorter than the shortest.",
  });

/** The sections that save with updateHome, and what each accepts. */
export const homeSectionSchemas = {
  about: homeAboutSchema,
  place: homePlaceSchema,
  work: homeWorkSchema,
  comforts: homeComfortsSchema,
  terms: homeTermsSchema,
} as const;
export type HomeSection = keyof typeof homeSectionSchemas;
export type HomeSectionValues = {
  [S in HomeSection]: z.infer<(typeof homeSectionSchemas)[S]>;
};
/** The same before checking, as a form holds it: empty text is "". */
export type HomeSectionInput = {
  [S in HomeSection]: z.input<(typeof homeSectionSchemas)[S]>;
};

/** Amenities asked about in the "work" section; the rest are comforts. */
export const WORK_AMENITIES = [
  "monitor",
  "ergonomic_chair",
  "standing_desk",
  "fiber_internet",
  "backup_internet",
] as const satisfies readonly (typeof AMENITIES)[number][];
