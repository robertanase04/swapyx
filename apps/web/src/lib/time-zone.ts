import "server-only";

import { headers } from "next/headers";

export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Where the visitor seems to be, from Vercel; absent on other hosts. */
export async function visitorTimeZone(): Promise<string | undefined> {
  const zone = (await headers()).get("x-vercel-ip-timezone");
  return zone && isTimeZone(zone) ? zone : undefined;
}
