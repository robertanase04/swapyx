"use server";

import { airportByCode } from "@swapyx/flights";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { AIRPORT_COOKIE, airportCookieOptions } from "./cookie";

/** Remembers the airport the member flies from; null goes back to the ones
 *  near them. */
export async function chooseAirport(code: string | null): Promise<void> {
  const store = await cookies();
  if (code === null) store.delete(AIRPORT_COOKIE);
  else if (typeof code === "string" && (await airportByCode(code))) {
    store.set(AIRPORT_COOKIE, code, airportCookieOptions);
  }
  refresh();
}
