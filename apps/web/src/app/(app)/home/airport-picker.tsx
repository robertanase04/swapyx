"use client";

import { ChevronDown, LocateFixed, PlaneTakeoff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { cn } from "cn";
import { chooseAirport, type AirportOption } from "@/modules/flights";
import { countryName } from "@/modules/search";

const rowClass =
  "flex w-full items-baseline gap-3 px-4 py-2.5 text-left hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none";

/** The airports the flights leave from, and a way to pick another. */
export function AirportPicker({
  airports,
  picked,
}: {
  airports: AirportOption[];
  picked: boolean;
}) {
  const t = useTranslations("flights");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  /** The answer, with the question it belongs to. */
  const [found, setFound] = useState<{
    query: string;
    airports: AirportOption[];
  } | null>(null);
  const [saving, start] = useTransition();
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const query = text.trim();

  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/v1/airports?q=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );
        if (!response.ok) return;
        const { data } = (await response.json()) as { data: AirportOption[] };
        setFound({ query, airports: data });
      } catch {
        // Aborted by the next letter, or offline: the list stays as it was.
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function choose(code: string | null) {
    setOpen(false);
    setText("");
    button.current?.focus();
    start(() => chooseAirport(code));
  }

  const searching = query.length >= 2;
  const options = searching ? (found?.airports ?? []) : airports;

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cn(
          "inline-flex items-center gap-2 rounded-full border bg-card px-3.5 py-2 text-sm font-medium outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50",
          saving && "opacity-60",
        )}
      >
        <PlaneTakeoff className="size-4 text-primary" aria-hidden />
        {airports.length
          ? t("leaving", { airports: airports.map((a) => a.code).join(", ") })
          : t("chooseAirport")}
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </button>
      {open && (
        <div
          id={id}
          className="absolute left-0 z-30 mt-2 w-80 max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl bg-card shadow-lift ring-1 ring-border sm:right-0 sm:left-auto"
        >
          <div className="p-3">
            <input
              autoFocus
              value={text}
              onChange={(event) => setText(event.target.value)}
              aria-label={t("chooseAirport")}
              placeholder={t("airportPlaceholder")}
              autoComplete="off"
              maxLength={80}
              className="h-11 w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>
          <ul className="max-h-72 overflow-y-auto pb-1">
            {options.map((airport) => (
              <li key={airport.code}>
                <button
                  type="button"
                  onClick={() => choose(airport.code)}
                  className={rowClass}
                >
                  <span className="w-9 shrink-0 font-semibold tabular-nums">
                    {airport.code}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate">{airport.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {airport.town && `${airport.town}, `}
                      {countryName(airport.countryCode, locale)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {searching && found?.query === query && !options.length && (
            <p
              className="px-4 pb-4 text-sm text-muted-foreground"
              role="status"
            >
              {t("noAirport")}
            </p>
          )}
          {picked && (
            <button
              type="button"
              onClick={() => choose(null)}
              className={cn(
                rowClass,
                "items-center border-t py-3 text-sm font-semibold text-primary",
              )}
            >
              <LocateFixed className="size-4" aria-hidden />
              {t("nearMe")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
