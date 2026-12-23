import type { Airport } from "./airports";

/** A return flight someone found lately, and the nights it leaves for a
 *  stay. The price is for one adult and may have changed since. */
export type Trip = {
  origin: string;
  destination: Airport;
  price: number;
  /** ISO 4217, upper case. */
  currency: string;
  /** The day it lands and the day it flies back, local to the destination. */
  checkIn: string;
  checkOut: string;
  /** Changes on the way there and back, the larger of the two. */
  stops: number;
  /** Where to see and buy it, on the seller's site. */
  url: string;
};

/** YYYY-MM-DD on the clocks of a place. */
export function localDay(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** The month after "2027-12": "2028-01". */
export function nextMonth(month: string, step = 1): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 1 + step, 1))
    .toISOString()
    .slice(0, 7);
}

/**
 * The cheapest trips to each destination, on different dates: the cheapest
 * dates may be taken at every home there, so a few are kept.
 */
export function cheapestPerDestination(trips: Trip[], keep = 6): Trip[] {
  const byDestination = new Map<string, Trip[]>();
  for (const trip of [...trips].sort((a, b) => a.price - b.price)) {
    const kept = byDestination.get(trip.destination.code) ?? [];
    byDestination.set(trip.destination.code, kept);
    const known = kept.some(
      (other) =>
        other.checkIn === trip.checkIn && other.checkOut === trip.checkOut,
    );
    if (!known && kept.length < keep) kept.push(trip);
  }
  return [...byDestination.values()].flat();
}
