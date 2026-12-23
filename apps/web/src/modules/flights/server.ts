import "server-only";

import { matchStays, nightsBetween } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import {
  airportByCode,
  cheapestPerDestination,
  DEPARTURE_RADIUS_KM,
  distanceKm,
  fetchTrips,
  nearbyAirports,
  nextMonth,
  sampleTrips,
  searchAirports,
  type Airport,
  type Trip,
} from "@swapyx/flights";
import { sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { searchCities } from "@/modules/hosting/server";
import { AIRPORT_COOKIE } from "./cookie";
import type { AirportOption, FlightMatch, FlightMatches } from "./types";

/** Homes this far from the airport still count as "there". */
const ARRIVAL_RADIUS_KM = 100;
const SHOWN = 6;
/** Prices are up to two days old anyway, and every member near an airport
 *  sees the same ones. */
const CACHE_SECONDS = 3 * 60 * 60;

const toOption = (airport: Airport): AirportOption => ({
  code: airport.code,
  name: airport.name,
  town: airport.town,
  countryCode: airport.countryCode,
});

/** By the airport's own name or code, then the ones around the town that is
 *  meant: "București" is "Bucharest" to airports, and many towns have none. */
export async function findAirports(query: string): Promise<AirportOption[]> {
  const [named, [town]] = await Promise.all([
    searchAirports(query),
    searchCities(query, 1),
  ]);
  const around = town
    ? await nearbyAirports({ lat: town.latitude, lng: town.longitude }, 4)
    : [];
  const found = new Map(
    [...named.slice(0, 4), ...around, ...named].map((a) => [a.code, a]),
  );
  return [...found.values()].slice(0, 8).map(toOption);
}

/** The months a member can choose from. */
export function flightMonths(now = new Date()): string[] {
  const current = now.toISOString().slice(0, 7);
  return Array.from({ length: 6 }, (_, index) => nextMonth(current, index + 1));
}

function isLiveSite(): boolean {
  return process.env.VERCEL
    ? process.env.VERCEL_ENV === "production"
    : process.env.NODE_ENV === "production";
}

/** Real prices with a token; examples on test versions without one; on the
 *  live site without one, nothing. */
function priceSource(): "travelpayouts" | "sample" | null {
  if (process.env.TRAVELPAYOUTS_TOKEN) return "travelpayouts";
  return isLiveSite() ? null : "sample";
}

/** "44.43,26.10" from /home?at=, to see the page as from anywhere. Test
 *  versions only: the live site ignores it. */
function pretendPlace(at: string | undefined) {
  if (!at || isLiveSite()) return null;
  const [, lat, lng] = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(at) ?? [];
  if (!lat || !lng) return null;
  const place = { lat: Number(lat), lng: Number(lng) };
  return Math.abs(place.lat) <= 90 && Math.abs(place.lng) <= 180 ? place : null;
}

/** Roughly where the connection is, as Vercel works it out from the IP
 *  address. Used for this answer and not kept. */
async function connectionPlace() {
  const all = await headers();
  const lat = all.get("x-vercel-ip-latitude");
  const lng = all.get("x-vercel-ip-longitude");
  if (!lat || !lng) return null;
  const at = { lat: Number(lat), lng: Number(lng) };
  return Number.isFinite(at.lat) && Number.isFinite(at.lng) ? at : null;
}

/** Where the member's own home is, when the connection doesn't say. */
async function homePlace(memberId: string) {
  const { rows } = await getDb().execute<{ lat: number; lng: number }>(sql`
    select st_y(location) as lat, st_x(location) as lng from listings
    where owner_id = ${memberId}::uuid and location is not null
      and status <> 'archived'
    order by (status = 'published') desc, created_at
    limit 1
  `);
  return rows[0] ?? null;
}

async function departureAirports(
  memberId: string,
  pretendAt?: string,
): Promise<{ airports: Airport[]; picked: boolean }> {
  const pretend = pretendPlace(pretendAt);
  if (pretend) {
    return { airports: await nearbyAirports(pretend), picked: false };
  }
  const code = (await cookies()).get(AIRPORT_COOKIE)?.value;
  const chosen = code ? await airportByCode(code) : null;
  if (chosen) return { airports: [chosen], picked: true };
  const at = (await connectionPlace()) ?? (await homePlace(memberId));
  return { airports: at ? await nearbyAirports(at) : [], picked: false };
}

async function tripsFrom(
  airports: Airport[],
  months: string[],
  source: "travelpayouts" | "sample",
): Promise<Trip[]> {
  const answers = await Promise.allSettled(
    airports.flatMap((origin) =>
      months.map((month) =>
        source === "sample"
          ? sampleTrips(origin, month)
          : fetchTrips({
              origin,
              month,
              token: process.env.TRAVELPAYOUTS_TOKEN!,
              marker: process.env.TRAVELPAYOUTS_MARKER,
              request: () => ({ next: { revalidate: CACHE_SECONDS } }),
            }),
      ),
    ),
  );
  const failed = answers.find((answer) => answer.status === "rejected");
  // The page works without flights, so the member only misses this part.
  if (failed) console.error("Flight prices failed", failed.reason);
  return answers.flatMap((answer) =>
    answer.status === "fulfilled" ? answer.value : [],
  );
}

function moreUrl(trip: Trip): string {
  const { lat, lng } = trip.destination;
  return `/explore?${new URLSearchParams({
    near: `${lat.toFixed(3)},${lng.toFixed(3)}`,
    radiusKm: String(ARRIVAL_RADIUS_KM),
    checkIn: trip.checkIn,
    checkOut: trip.checkOut,
  })}`;
}

/**
 * Cheap return flights from the airports around the member, each with a home
 * that is free between them, leaving in `month` or, without one, in any of
 * the next three. Null when flights aren't set up. No airport
 * within reach, or no home for any flight, gives no matches.
 */
export async function getFlightMatches(
  memberId: string,
  month: string | null,
  pretendAt?: string,
): Promise<FlightMatches | null> {
  const source = priceSource();
  if (!source) return null;
  const { airports, picked } = await departureAirports(memberId, pretendAt);
  const result = {
    airports: airports.map(toOption),
    picked,
    sample: source === "sample",
  };
  if (!airports.length) return { ...result, matches: [] };

  const months = month ? [month] : flightMonths().slice(0, 3);
  const today = new Date().toISOString().slice(0, 10);
  const origins = new Map(airports.map((airport) => [airport.code, airport]));
  const trips = cheapestPerDestination(
    (await tripsFrom(airports, months, source)).filter(
      (trip) =>
        trip.checkIn > today &&
        // Somewhere else, not the airport on the other side of town.
        distanceKm(origins.get(trip.origin)!, trip.destination) >
          DEPARTURE_RADIUS_KM,
    ),
  ).sort((a, b) => a.price - b.price);

  const homes = await matchStays(
    getDb(),
    trips.map((trip) => ({
      lat: trip.destination.lat,
      lng: trip.destination.lng,
      checkIn: trip.checkIn,
      checkOut: trip.checkOut,
    })),
    { userId: memberId },
    { radiusKm: ARRIVAL_RADIUS_KM },
  );

  // One match per destination, and no home twice: a city's airports share
  // its homes.
  const matches: FlightMatch[] = [];
  const places = new Set<string>();
  const shown = new Set<string>();
  for (const [index, trip] of trips.entries()) {
    if (matches.length === SHOWN) break;
    const there = homes[index]!;
    const home = there.find(({ id }) => !shown.has(id));
    if (!home) continue;
    const place = `${home.city}|${home.countryCode}`;
    if (places.has(trip.destination.code) || places.has(place)) continue;
    places.add(trip.destination.code).add(place);
    shown.add(home.id);
    matches.push({
      from: trip.origin,
      to: trip.destination.code,
      price: trip.price,
      currency: trip.currency,
      checkIn: trip.checkIn,
      checkOut: trip.checkOut,
      nights: nightsBetween(trip.checkIn, trip.checkOut),
      stops: trip.stops,
      flightUrl: trip.url,
      home,
      moreUrl: there.length > 1 ? moreUrl(trip) : null,
    });
  }
  return { ...result, matches };
}
