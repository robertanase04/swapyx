/**
 * Every airport with scheduled passenger flights, from OurAirports (public
 * domain; scripts/build-airports.mjs). Kept in the app, not asked of a
 * service: nobody outside learns where our members are.
 */

export type Airport = {
  /** IATA code: "CLJ". */
  code: string;
  name: string;
  /** The town it is in, which for a big city's airport may be a suburb. */
  town: string;
  countryCode: string;
  lat: number;
  lng: number;
  /** 1 small, 2 medium, 3 large. */
  size: number;
  timeZone: string;
};

/** Members get flights from airports at most this far from them. */
export const DEPARTURE_RADIUS_KM = 200;

let loading: Promise<Map<string, Airport>> | undefined;

function airports(): Promise<Map<string, Airport>> {
  loading ??= import("./airports.json").then(
    ({ default: data }) =>
      new Map(
        data.rows.split("\n").map((row) => {
          const [code, name, town, countryCode, lat, lng, size, timeZone] =
            row.split("|") as [
              string,
              string,
              string,
              string,
              string,
              string,
              string,
              string,
            ];
          return [
            code,
            {
              code,
              name,
              town,
              countryCode,
              lat: Number(lat),
              lng: Number(lng),
              size: Number(size),
              timeZone,
            },
          ];
        }),
      ),
  );
  return loading;
}

export async function airportByCode(code: string): Promise<Airport | null> {
  return (await airports()).get(code) ?? null;
}

type Point = { lat: number; lng: number };

/** Great-circle distance. */
export function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type NearbyAirport = Airport & { distanceKm: number };

/**
 * The airports to look for flights from: within reach, big ones first when
 * they are about as close, because that is where the cheap flights are. An
 * airstrip next door shouldn't push out a hub an hour away.
 */
export async function nearbyAirports(
  at: Point,
  limit = 4,
  radiusKm = DEPARTURE_RADIUS_KM,
): Promise<NearbyAirport[]> {
  const penalty = [0, 3, 1.5, 1];
  const rank = (airport: NearbyAirport) =>
    // Every airport is a little way out of town: 20 km costs nothing extra.
    (airport.distanceKm + 20) * penalty[airport.size]!;
  return [...(await airports()).values()]
    .map((airport) => ({ ...airport, distanceKm: distanceKm(at, airport) }))
    .filter((airport) => airport.distanceKm <= radiusKm)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, limit);
}

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** "otp", "cluj" or "heathrow": exact codes first, then the largest. */
export async function searchAirports(
  query: string,
  limit = 7,
): Promise<Airport[]> {
  const text = fold(query).trim();
  if (text.length < 2) return [];
  const words = text.split(/\s+/);
  const found: { airport: Airport; rank: number }[] = [];
  for (const airport of (await airports()).values()) {
    if (airport.code.toLowerCase() === text) {
      found.push({ airport, rank: 10 });
      continue;
    }
    const parts = fold(`${airport.town} ${airport.name}`).split(
      /[^\p{L}\p{N}]+/u,
    );
    if (words.every((word) => parts.some((part) => part.startsWith(word)))) {
      found.push({ airport, rank: airport.size });
    }
  }
  return found
    .sort(
      (a, b) => b.rank - a.rank || a.airport.code.localeCompare(b.airport.code),
    )
    .slice(0, limit)
    .map(({ airport }) => airport);
}
