import { knownText } from "@swapyx/i18n";
import { useLocale, useTranslations } from "next-intl";
import { useCallback } from "react";
import { datesIn } from "@/lib/dates";

type Translations = ReturnType<typeof useTranslations<"known">>;
type Key = Parameters<Translations>[0];

/** See packages/i18n/src/known.ts. */
export function knownIn(t: Translations, locale: string) {
  return (english: string): string =>
    knownText(english, {
      has: (key) => t.has(key as Key),
      translate: (key, values) => t(key as Key, values as never),
      stay: datesIn(locale).stay,
    });
}

/** Translates a text that the packages wrote in English. */
export function useKnown() {
  const t = useTranslations("known");
  const locale = useLocale();
  return useCallback(
    (english: string) => knownIn(t, locale)(english),
    [t, locale],
  );
}
