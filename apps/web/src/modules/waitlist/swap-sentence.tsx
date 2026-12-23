import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";

const MAX_NAMED = 4;

/** An answer, or a dashed gap while it is missing. */
function Blank({
  children,
  tone,
}: {
  children?: ReactNode;
  tone: "yours" | "theirs";
}) {
  const t = useTranslations("waitlist");
  if (!children) {
    return (
      <span className="inline-block w-24 border-b-3 border-dashed border-input">
        <span className="sr-only">{t("notChosen")}</span>
      </span>
    );
  }
  return (
    <span
      className={`rounded-md box-decoration-clone px-1.5 [overflow-wrap:anywhere] ${tone === "yours" ? "bg-primary-soft text-primary" : "bg-accent-soft"}`}
    >
      {children}
    </span>
  );
}

/** The visitor's swap in words, filled in as they answer. */
export function SwapSentence({
  home,
  cities,
  stay,
}: {
  /** null when they have no home to offer. */
  home: string | null;
  cities: string[];
  stay: string | undefined;
}) {
  const t = useTranslations("waitlist");
  const locale = useLocale();
  const named =
    cities.length > MAX_NAMED
      ? [
          ...cities.slice(0, MAX_NAMED - 1),
          t("moreCities", { count: cities.length - MAX_NAMED + 1 }),
        ]
      : cities;
  const list = new Intl.ListFormat(locale, { type: "disjunction" });
  const key =
    home === null ? "sentenceGuest" : home.trim() ? "sentence" : "sentenceOpen";
  return (
    <p className="font-display text-2xl leading-[1.45] font-semibold tracking-tight">
      {t.rich(key, {
        home: () => <Blank tone="yours">{home?.trim()}</Blank>,
        cities: () => <Blank tone="theirs">{list.format(named)}</Blank>,
        stay: () => (
          <Blank tone="theirs">
            {stay && stay[0]!.toLowerCase() + stay.slice(1)}
          </Blank>
        ),
      })}
    </p>
  );
}
