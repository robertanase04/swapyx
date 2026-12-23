import { defaultLocale, isLocale, matchLocale } from "@swapyx/i18n";
import type { Locale } from "@swapyx/i18n";
import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { getMember } from "@/modules/auth/server";
import { LOCALE_COOKIE } from "./cookie";
import { getUrlLocale } from "./url-locale";

/** What the member saved in their account, so it follows them everywhere. */
async function savedLocale() {
  try {
    return (await getMember())?.locale;
  } catch (error) {
    // The language must not take down pages that work without the database.
    console.error("Reading the member's language failed", error);
    return null;
  }
}

/**
 * The language of this request: the one in the address (/fr/help), then the
 * member's own setting, then the choice made in this browser, then the
 * browser's languages, then English.
 */
async function pickLocale(): Promise<Locale> {
  const named = await getUrlLocale();
  if (named) return named;
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const saved = await savedLocale();
  if (isLocale(saved)) return saved;
  const chosen = cookieStore.get(LOCALE_COOKIE)?.value;
  if (isLocale(chosen)) return chosen;
  return matchLocale(headerStore.get("accept-language")) ?? defaultLocale;
}

export default getRequestConfig(async () => {
  const locale = await pickLocale();
  const { default: messages } = await import(
    `@swapyx/i18n/messages/${locale}.json`
  );
  // Calendar dates have no time zone: they are read and printed in UTC.
  return { locale, messages, timeZone: "UTC" };
});
