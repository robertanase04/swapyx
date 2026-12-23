import type { ListingSummary } from "@swapyx/core";

export type AirportOption = {
  code: string;
  name: string;
  town: string;
  countryCode: string;
};

/** A cheap return flight and a home that is free while it's away. */
export type FlightMatch = {
  from: string;
  to: string;
  price: number;
  currency: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  stops: number;
  flightUrl: string;
  home: ListingSummary;
  /** The search for every home there on those dates, if there are more. */
  moreUrl: string | null;
};

export type FlightMatches = {
  matches: FlightMatch[];
  /** The airports asked, the best first. */
  airports: AirportOption[];
  /** The member picked the airport, instead of us working it out. */
  picked: boolean;
  /** Invented prices, on test versions only. */
  sample: boolean;
};
