import "server-only";

import { isLocale, type Locale } from "@swapyx/i18n";
import { headers } from "next/headers";
import { URL_LOCALE_HEADER } from "./public-pages";

/** The language in the address (/fr/help), or null without one. */
export async function getUrlLocale(): Promise<Locale | null> {
  const locale = (await headers()).get(URL_LOCALE_HEADER);
  return isLocale(locale) ? locale : null;
}
