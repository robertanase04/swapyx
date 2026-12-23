/** The languages of the site, in the order the language menu shows them. */
export const locales = ["en", "ro", "fr", "de", "it", "es", "zh"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/** Each language in its own words, so that everyone finds theirs. */
export const localeNames: Record<Locale, string> = {
  en: "English",
  ro: "Română",
  fr: "Français",
  de: "Deutsch",
  it: "Italiano",
  es: "Español",
  zh: "简体中文",
};

export function isLocale(value: unknown): value is Locale {
  return (locales as readonly unknown[]).includes(value);
}

/** For `<html lang>`: browsers pick Chinese glyphs by script. */
export function htmlLang(locale: Locale): string {
  return locale === "zh" ? "zh-Hans" : locale;
}

/**
 * The visitor's favourite among our languages, from an Accept-Language
 * header such as "fr-CA,fr;q=0.9,en;q=0.8", or null when none is ours.
 */
export function matchLocale(header: string | null | undefined): Locale | null {
  const wanted = (header ?? "")
    .split(",")
    .map((part) => {
      const [tag = "", ...parameters] = part.trim().split(";");
      const q = parameters.find((one) => one.trim().startsWith("q="));
      const weight = q ? Number(q.trim().slice(2)) : 1;
      return {
        language: tag.split("-")[0]!.toLowerCase(),
        weight: Number.isFinite(weight) ? weight : 0,
      };
    })
    .filter((one) => one.weight > 0)
    // Sorting is stable, so equal weights keep the browser's order.
    .sort((a, b) => b.weight - a.weight);
  for (const { language } of wanted) {
    if (isLocale(language)) return language;
  }
  return null;
}
