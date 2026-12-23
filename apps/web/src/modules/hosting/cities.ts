import "server-only";

import { countryCodeFor, foldText } from "@swapyx/core";
import { getLocale } from "next-intl/server";
import { countryName } from "@/modules/search";

/**
 * Towns of 5,000 people and up, from GeoNames (CC BY 4.0, credited in the
 * home editor). Kept in the app, not asked of a geocoding service: no key,
 * no cost, and nobody outside learns where our members live.
 */

type City = {
  name: string;
  folded: string;
  countryCode: string;
  region: string;
  lat: number;
  lng: number;
  timeZone: string;
  /** Names in other languages, folded: "bucuresti", "lisboa". */
  others: string[];
};

export type CitySuggestion = {
  name: string;
  countryCode: string;
  /** In the member's language: "Romania", or "IL, United States". */
  area: string;
  latitude: number;
  longitude: number;
};

let loading: Promise<City[]> | undefined;

/** Read once per server, the largest towns first. */
function cities(): Promise<City[]> {
  loading ??= import("./cities.json").then(({ default: data }) =>
    data.rows.split("\n").map((row) => {
      const [name, countryCode, region, lat, lng, zone, others] = row.split(
        "|",
      ) as [string, string, string, string, string, string, string];
      return {
        name,
        folded: foldText(name),
        countryCode,
        region,
        lat: Number(lat),
        lng: Number(lng),
        timeZone: data.timeZones[Number(zone)]!,
        others: others ? others.split(",") : [],
      };
    }),
  );
  return loading;
}

const toSuggestion = (city: City, locale: string): CitySuggestion => ({
  name: city.name,
  countryCode: city.countryCode,
  area: [city.region, countryName(city.countryCode, locale)]
    .filter(Boolean)
    .join(", "),
  latitude: city.lat,
  longitude: city.lng,
});

/** "cluj", "Bucureşti" or "springfield, usa", the largest towns first. */
export async function searchCities(
  query: string,
  limit = 7,
): Promise<CitySuggestion[]> {
  const [first = "", ...rest] = query.split(",");
  const text = foldText(first).trim();
  if (text.length < 2) return [];
  const country = rest.length ? countryCodeFor(rest.at(-1)!) : null;

  // 0: that very name; 1: starts with it; 2: another language starts with it.
  const found: City[][] = [[], [], []];
  for (const city of await cities()) {
    if (country && city.countryCode !== country) continue;
    if (city.folded === text || city.others.includes(text)) {
      found[0]!.push(city);
    } else if (city.folded.startsWith(text)) found[1]!.push(city);
    else if (city.others.some((name) => name.startsWith(text))) {
      found[2]!.push(city);
    }
  }
  const locale = await getLocale();
  return found
    .flat()
    .slice(0, limit)
    .map((city) => toSuggestion(city, locale));
}

/** A town as written on a home, or the largest of its country when it's
 *  too small to be listed: where to open the map. */
export async function cityFor(
  name: string,
  countryCode: string,
): Promise<CitySuggestion | null> {
  const folded = foldText(name);
  const city = (await cities()).find(
    (c) =>
      c.countryCode === countryCode &&
      (c.folded === folded || c.others.includes(folded)),
  );
  return city
    ? toSuggestion(city, await getLocale())
    : largestCity(countryCode);
}

/** A country's largest town. */
export async function largestCity(
  countryCode: string,
): Promise<CitySuggestion | null> {
  const city = (await cities()).find((c) => c.countryCode === countryCode);
  return city ? toSuggestion(city, await getLocale()) : null;
}

/** The time zone of the nearest town, in the same country if it has any. */
export async function timeZoneAt(
  latitude: number,
  longitude: number,
  countryCode: string,
): Promise<string> {
  const all = await cities();
  const inCountry = all.filter((city) => city.countryCode === countryCode);
  const squeeze = Math.cos((latitude * Math.PI) / 180);
  let best = "UTC";
  let shortest = Infinity;
  for (const city of inCountry.length ? inCountry : all) {
    const across = Math.abs(city.lng - longitude);
    const distance =
      (city.lat - latitude) ** 2 +
      (Math.min(across, 360 - across) * squeeze) ** 2;
    if (distance < shortest) {
      shortest = distance;
      best = city.timeZone;
    }
  }
  return best;
}

/** The time zone at the pin or, before there is one, in the town. */
export async function timeZoneOf(place: {
  city: string;
  countryCode: string;
  pin: { latitude: number; longitude: number } | null;
}): Promise<string | undefined> {
  const at = place.pin ?? (await cityFor(place.city, place.countryCode));
  return at
    ? timeZoneAt(at.latitude, at.longitude, place.countryCode)
    : undefined;
}
