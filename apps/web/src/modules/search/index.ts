import { listings as sampleHomes, type CoverScene } from "@/modules/listings";

export type {
  ListingSummary,
  MapCluster,
  MapPin,
  MapResult,
  PlaceSuggestion,
  SearchPage,
} from "@swapyx/core";

/**
 * A home without photos gets one of the illustrated covers, picked from
 * its id: the same home always has the same cover.
 */
function hash(id: string): number {
  // FNV-1a, then a final mix: ids made at the same moment differ in only a
  // few characters, and a plain sum gave most homes the same cover.
  let value = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    value = Math.imul(value ^ id.charCodeAt(i), 0x01000193);
  }
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return (value ^ (value >>> 16)) >>> 0;
}

/** The cover and two more views (dusk, night) for a home's gallery. */
export function galleryFor(id: string): CoverScene[] {
  return sampleHomes[hash(id) % sampleHomes.length]!.gallery;
}

/** A home's cover: its first photo if it has one, else its drawing. */
export function coverFor(id: string, photo?: string | null): CoverScene {
  const scene = galleryFor(id)[0]!;
  return photo ? { ...scene, photo } : scene;
}

const TONES = [
  "#2743dd",
  "#ff8660",
  "#2c6e5c",
  "#7a4fd6",
  "#b25c1d",
  "#0f7b8a",
  "#c2366b",
];

/** A steady avatar colour for a member. */
export function toneFor(id: string): string {
  return TONES[hash(id) % TONES.length]!;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

const regionNames = new Map<string, Intl.DisplayNames>();
/** The country's name, in English unless a language is given. */
export function countryName(code: string, locale = "en"): string {
  let names = regionNames.get(locale);
  if (!names) {
    names = new Intl.DisplayNames([locale], { type: "region" });
    regionNames.set(locale, names);
  }
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

/** Ratings with two decimals, for `format.number`. */
export const RATING = {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
} as const;
