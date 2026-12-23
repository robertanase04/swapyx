import { defaultLocale, htmlLang, locales, type Locale } from "@swapyx/i18n";

/**
 * The pages anyone can read without an account. Each has an address per
 * language, so that search engines list them all: /help is English and
 * /fr/help is French. A new public page goes here and in no other list.
 */
export const publicPages = [
  "/",
  "/help",
  "/legal",
  "/legal/terms",
  "/legal/privacy",
  "/legal/cookies",
  "/legal/community",
  "/legal/cancellations",
  "/legal/points",
  "/legal/notice",
  "/legal/report",
  "/withdraw",
] as const;
export type PublicPage = (typeof publicPages)[number];

/** Tells the page which language its address names. Set by proxy.ts. */
export const URL_LOCALE_HEADER = "x-swapyx-url-locale";

export function isPublicPage(path: string): path is PublicPage {
  return (publicPages as readonly string[]).includes(path);
}

/** `path` may end in a query or a hash. */
export function localizedPath(locale: Locale, path: string): string {
  if (locale === defaultLocale) return path;
  return `/${locale}${path.replace(/^\/(?=$|[?#])/, "")}`;
}

/** Every language's address, for hreflang. */
export function alternatePaths(page: PublicPage): Record<string, string> {
  return {
    ...Object.fromEntries(
      locales.map((locale) => [htmlLang(locale), localizedPath(locale, page)]),
    ),
    "x-default": page,
  };
}
