"use client";

import type { Locale } from "@swapyx/i18n";
import Link from "next/link";
import { createContext, use, type ComponentProps, type ReactNode } from "react";
import { isPublicPage, localizedPath } from "./public-pages";

const UrlLocale = createContext<Locale | null>(null);

/** Set once for the page that was loaded: see SiteLink. */
export function UrlLocaleProvider({
  locale,
  children,
}: {
  locale: Locale | null;
  children: ReactNode;
}) {
  return <UrlLocale value={locale}>{children}</UrlLocale>;
}

/** The language in the address of this page, or null without one. */
export function useUrlLocale() {
  return use(UrlLocale);
}

/**
 * A link that public pages can show. On an address with a language it leads
 * to the same language. The app has no such addresses, and may be in the
 * member's own language instead, so going there loads the page anew.
 */
export function SiteLink({
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const locale = useUrlLocale();
  if (!locale) return <Link href={href} {...props} />;
  if (isPublicPage(href.split(/[?#]/)[0]!)) {
    return <Link href={localizedPath(locale, href)} {...props} />;
  }
  return <a href={href} {...props} />;
}
