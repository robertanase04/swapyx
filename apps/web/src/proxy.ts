import { isLocale } from "@swapyx/i18n";
import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, localeCookieOptions } from "@/i18n/cookie";

/**
 * Links that open the site in a language: /fr/explore remembers French and
 * goes on to /explore. Members keep the language saved in their account.
 */
export function proxy(request: NextRequest) {
  const [, locale, ...rest] = request.nextUrl.pathname.split("/");
  if (!isLocale(locale)) return NextResponse.next();
  const url = request.nextUrl.clone();
  // Without empty parts: "/fr//evil.com" must not become "//evil.com".
  url.pathname = `/${rest.filter(Boolean).join("/")}`;
  const response = NextResponse.redirect(url);
  response.cookies.set(LOCALE_COOKIE, locale, localeCookieOptions);
  return response;
}

// Next reads this at build time, so the codes can't come from the package.
export const config = { matcher: "/(en|ro|fr|de|it|es|zh)/:path*" };
