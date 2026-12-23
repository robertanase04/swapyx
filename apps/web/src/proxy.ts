import { defaultLocale, isLocale } from "@swapyx/i18n";
import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, localeCookieOptions } from "@/i18n/cookie";
import { isPublicPage, URL_LOCALE_HEADER } from "@/i18n/public-pages";

/**
 * Addresses with a language. A public page has one per language: /fr/help
 * shows /help in French, whatever the visitor's settings. Any other link
 * remembers the language and goes on: /fr/explore leads to /explore. So does
 * /en/help, because English pages live at the address without a language.
 */
export function proxy(request: NextRequest) {
  const [, locale, ...rest] = request.nextUrl.pathname.split("/");
  if (!isLocale(locale)) return NextResponse.next();
  const url = request.nextUrl.clone();
  // Without empty parts: "/fr//evil.com" must not become "//evil.com".
  url.pathname = `/${rest.filter(Boolean).join("/")}`;

  if (locale !== defaultLocale && isPublicPage(url.pathname)) {
    const headers = new Headers(request.headers);
    headers.set(URL_LOCALE_HEADER, locale);
    const response = NextResponse.rewrite(url, { request: { headers } });
    // A first visit sets the language of the rest of the site. A choice made
    // earlier stays: someone may only have opened a friend's link.
    if (!request.cookies.has(LOCALE_COOKIE)) {
      response.cookies.set(LOCALE_COOKIE, locale, localeCookieOptions);
    }
    return response;
  }

  const response = NextResponse.redirect(url);
  response.cookies.set(LOCALE_COOKIE, locale, localeCookieOptions);
  return response;
}

// Next reads this at build time, so the codes can't come from the package.
export const config = { matcher: "/(en|ro|fr|de|it|es|zh)/:path*" };
