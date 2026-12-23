import "server-only";

import type { Metadata } from "next";
import type { Locale } from "@swapyx/i18n";
import { getLocale, getTranslations } from "next-intl/server";
import { alternatePaths, localizedPath, type PublicPage } from "./public-pages";

/** The picture of a link preview, with its words in the page's language. */
export const previewImage = (locale: Locale, alt: string) => ({
  url: `/og/${locale}.png`,
  width: 1200,
  height: 630,
  alt,
});

/** What search engines and link previews read about a public page. */
export async function pageMetadata(
  page: PublicPage,
  { title, description }: { title: string; description: string },
): Promise<Metadata> {
  const [locale, site] = await Promise.all([
    getLocale(),
    getTranslations("site"),
  ]);
  const url = localizedPath(locale, page);
  return {
    title,
    description,
    alternates: { canonical: url, languages: alternatePaths(page) },
    openGraph: {
      title,
      description,
      url,
      siteName: "Swapyx",
      type: "website",
      locale,
      images: previewImage(locale, site("imageAlt")),
    },
  };
}
