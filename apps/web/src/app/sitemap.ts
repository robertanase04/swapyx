import { locales } from "@swapyx/i18n";
import type { MetadataRoute } from "next";
import {
  alternatePaths,
  localizedPath,
  publicPages,
} from "@/i18n/public-pages";
import { siteUrl } from "@/lib/site-url";

/** Every public page in every language, each pointing to the others. */
export default function sitemap(): MetadataRoute.Sitemap {
  const site = siteUrl();
  return publicPages.flatMap((page) => {
    const languages = Object.fromEntries(
      Object.entries(alternatePaths(page)).map(([language, path]) => [
        language,
        site + path,
      ]),
    );
    return locales.map((locale) => ({
      url: site + localizedPath(locale, page),
      alternates: { languages },
    }));
  });
}
