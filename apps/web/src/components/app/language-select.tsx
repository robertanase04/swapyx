"use client";

import { localeNames, locales, type Locale } from "@swapyx/i18n";
import { ChevronDown, Globe } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { cn } from "cn";
import { saveLocale } from "@/i18n/actions";
import { localizedPath } from "@/i18n/public-pages";
import { useUrlLocale } from "@/i18n/site-link";
import { useActionFailed } from "@/lib/use-action-failed";

/** This page's address in another language: /fr/help → /de/help. */
function pathIn(locale: Locale) {
  const { pathname, search, hash } = window.location;
  const page = pathname.replace(/^\/[a-z]+/, "") || "/";
  return localizedPath(locale, page + search + hash);
}

/** The language menu for places outside the account settings. */
export function LanguageSelect({
  compact = false,
  className,
}: {
  /** Only the globe and the code, for the header. */
  compact?: boolean;
  className?: string;
}) {
  const t = useTranslations("language");
  const locale = useLocale();
  const urlLocale = useUrlLocale();
  const actionFailed = useActionFailed();
  const [wanted, setWanted] = useState(locale);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const shown = saving ? wanted : locale;

  return (
    <div className={className}>
      <label
        className={cn(
          "relative inline-flex items-center gap-1.5 rounded-full text-sm font-medium transition focus-within:ring-3 focus-within:ring-ring/50 hover:bg-secondary",
          compact ? "px-2.5 py-2" : "border bg-card px-3.5 py-2",
          saving && "opacity-60",
        )}
      >
        <Globe className="size-4" aria-hidden />
        <span aria-hidden className={cn(compact && "uppercase")}>
          {compact ? shown : localeNames[shown]}
        </span>
        {!compact && <ChevronDown className="size-4" aria-hidden />}
        {/* Invisible and on top, so a tap opens the phone's own list. */}
        <select
          aria-label={t("label")}
          value={shown}
          disabled={saving}
          onChange={(event) => {
            const next = event.target.value as typeof locale;
            setWanted(next);
            setError(null);
            start(async () => {
              const result = await saveLocale(next).catch(actionFailed);
              if (!result.ok) setError(result.error);
              // Here the address names the language: go to the new one's.
              else if (urlLocale) window.location.assign(pathIn(next));
            });
          }}
          className="absolute inset-0 w-full cursor-pointer text-base text-foreground opacity-0"
        >
          {locales.map((code) => (
            <option key={code} value={code} lang={code}>
              {localeNames[code]}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
