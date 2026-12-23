import { z } from "zod";
import { airportByCode, type Airport } from "./airports";
import { localDay, nextMonth, type Trip } from "./trips";

/**
 * Prices from the Aviasales Data API (Travelpayouts): the cheapest tickets
 * its users found in the last 48 hours, not a live search. It is asked per
 * airport and month, from our server: it learns nothing about the member.
 * https://support.travelpayouts.com/hc/en-us/articles/203956163
 */

export const TRAVELPAYOUTS_ORIGIN = "https://api.travelpayouts.com";
const SITE = "https://www.aviasales.com";

const ticket = z.object({
  destination_airport: z.string(),
  price: z.number().positive(),
  departure_at: z.string(),
  return_at: z.string(),
  /** Minutes in the air and changing, on the way there. */
  duration_to: z.number().nonnegative(),
  transfers: z.number().int().nonnegative().default(0),
  return_transfers: z.number().int().nonnegative().default(0),
  link: z.string(),
});

const answer = z.object({
  success: z.literal(true),
  data: z.array(z.unknown()),
});

/** The ticket's page. Null for anything that isn't on the seller's site. */
function ticketUrl(link: string, marker?: string): string | null {
  const path = link.startsWith("/search/")
    ? link
    : `/search/${link.replace(/^\/+/, "")}`;
  if (!URL.canParse(path, SITE)) return null;
  const url = new URL(path, SITE);
  if (url.origin !== SITE) return null;
  if (marker) url.searchParams.set("marker", marker);
  return url.toString();
}

/** Return flights leaving `origin` in `month` (YYYY-MM), back that month or
 *  the next. Throws when the service doesn't answer. */
export async function fetchTrips(input: {
  origin: Airport;
  month: string;
  token: string;
  marker?: string;
  currency?: string;
  /** For the framework's cache and a time limit. */
  request?: (signal: AbortSignal) => RequestInit;
  timeoutMs?: number;
}): Promise<Trip[]> {
  const { origin, month, token, marker, currency = "EUR" } = input;
  const pages = await Promise.all(
    [month, nextMonth(month)].map(async (back) => {
      const params = new URLSearchParams({
        origin: origin.code,
        departure_at: month,
        return_at: back,
        one_way: "false",
        currency: currency.toLowerCase(),
        market: origin.countryCode.toLowerCase(),
        sorting: "price",
        limit: "1000",
      });
      const signal = AbortSignal.timeout(input.timeoutMs ?? 5000);
      const response = await fetch(
        `${TRAVELPAYOUTS_ORIGIN}/aviasales/v3/prices_for_dates?${params}`,
        {
          signal,
          ...input.request?.(signal),
          // In a header, not in the address: addresses end up in logs.
          headers: { "X-Access-Token": token },
        },
      );
      if (!response.ok) {
        throw new Error(`Travelpayouts answered ${response.status}`);
      }
      return answer.parse(await response.json()).data;
    }),
  );

  const trips: Trip[] = [];
  for (const row of pages.flat()) {
    // One odd ticket shouldn't cost the member all the others.
    const parsed = ticket.safeParse(row);
    if (!parsed.success) continue;
    const found = parsed.data;
    const destination = await airportByCode(found.destination_airport);
    const url = ticketUrl(found.link, marker);
    const leaves = Date.parse(found.departure_at);
    const returns = Date.parse(found.return_at);
    if (!destination || !url || Number.isNaN(leaves) || Number.isNaN(returns)) {
      continue;
    }
    const checkIn = localDay(
      new Date(leaves + found.duration_to * 60_000),
      destination.timeZone,
    );
    const checkOut = localDay(new Date(returns), destination.timeZone);
    if (checkOut <= checkIn) continue;
    trips.push({
      origin: origin.code,
      destination,
      price: Math.ceil(found.price),
      currency,
      checkIn,
      checkOut,
      stops: Math.max(found.transfers, found.return_transfers),
      url,
    });
  }
  return trips;
}
