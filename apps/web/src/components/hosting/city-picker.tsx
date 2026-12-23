"use client";

import { MapPin } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { countriesIn, type CitySuggestion } from "@/modules/hosting";
import { countryName } from "@/modules/search";
import { FieldError, fieldClass } from "./form";

export type ChosenCity = Pick<
  CitySuggestion,
  "name" | "countryCode" | "latitude" | "longitude"
>;

async function fetchCities(params: Record<string, string>) {
  const response = await fetch(`/api/v1/cities?${new URLSearchParams(params)}`);
  if (!response.ok) throw new Error(`cities: ${response.status}`);
  return ((await response.json()) as { data: CitySuggestion[] }).data;
}

/**
 * The town a home is in, found as the member types. Villages that aren't in
 * the list are typed in by hand, with their country.
 */
export function CityPicker({
  value,
  onChange,
  error,
}: {
  value: ChosenCity | null;
  onChange: (city: ChosenCity | null) => void;
  error?: string;
}) {
  const t = useTranslations("editor");
  const locale = useLocale();
  const [byHand, setByHand] = useState(false);
  const [text, setText] = useState(
    value ? `${value.name}, ${countryName(value.countryCode, locale)}` : "",
  );
  const [options, setOptions] = useState<CitySuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState(false);
  /** What was last looked up, so a slow answer can't replace a newer one. */
  const latest = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = useId();

  useEffect(() => () => clearTimeout(timer.current), []);

  function type(next: string) {
    setText(next);
    onChange(null);
    setFailed(false);
    latest.current = next;
    clearTimeout(timer.current);
    if (next.trim().length < 2) {
      setOpen(false);
      setOptions([]);
      return;
    }
    timer.current = setTimeout(async () => {
      try {
        const found = await fetchCities({ q: next });
        if (latest.current !== next) return;
        setOptions(found);
        setActive(0);
        setOpen(true);
      } catch {
        if (latest.current === next) setFailed(true);
      }
    }, 150);
  }

  function choose(city: CitySuggestion) {
    latest.current = "";
    setText(`${city.name}, ${city.area}`);
    setOpen(false);
    onChange(city);
  }

  if (byHand) {
    return (
      <TownByHand
        start={text.split(",")[0]!.trim()}
        value={value}
        onChange={onChange}
        error={error}
        onBack={() => {
          setByHand(false);
          setText("");
          onChange(null);
        }}
      />
    );
  }

  return (
    <div
      data-field="city"
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={id} className="font-medium">
        {t("town")}
      </label>
      <div className="relative mt-1.5">
        <MapPin
          className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-primary"
          aria-hidden
        />
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={
            open && options[active] ? `${id}-${active}` : undefined
          }
          aria-invalid={Boolean(error)}
          autoComplete="off"
          placeholder={t("townExample")}
          value={text}
          onChange={(event) => type(event.target.value)}
          onKeyDown={(event) => {
            if (!open || !options.length) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              setActive(
                (current) => (current + step + options.length) % options.length,
              );
            } else if (event.key === "Enter") {
              event.preventDefault();
              choose(options[active]!);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
          className={cn(fieldClass, "h-12 pl-11")}
        />
      </div>
      <FieldError>{failed ? t("noList") : error}</FieldError>
      {open && (
        <div className="absolute inset-x-0 z-30 mt-2 overflow-hidden rounded-2xl bg-card shadow-lift ring-1 ring-border">
          <ul id={`${id}-list`} role="listbox" aria-label={t("towns")}>
            {options.map((city, index) => (
              <li
                key={`${city.name}-${city.latitude}-${city.longitude}`}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                // Before the input loses focus and the list closes.
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(city);
                }}
                className={cn(
                  "flex cursor-pointer items-baseline gap-2 px-4 py-2.5",
                  index === active && "bg-secondary",
                )}
              >
                <span className="font-medium">{city.name}</span>
                <span className="text-sm text-muted-foreground">
                  {city.area}
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setByHand(true);
            }}
            className="w-full border-t px-4 py-3 text-left text-sm font-semibold text-primary hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none"
          >
            {t(options.length ? "notInList" : "notFound")}
          </button>
        </div>
      )}
    </div>
  );
}

function TownByHand({
  start,
  value,
  onChange,
  error,
  onBack,
}: {
  start: string;
  value: ChosenCity | null;
  onChange: (city: ChosenCity | null) => void;
  error?: string;
  onBack: () => void;
}) {
  const t = useTranslations("editor");
  const locale = useLocale();
  const countries = useMemo(() => countriesIn(locale), [locale]);
  const [name, setName] = useState(value?.name ?? start);
  const [country, setCountry] = useState(value?.countryCode ?? "");
  /** The country's largest town: somewhere to open the map. */
  const [near, setNear] = useState<CitySuggestion | null>(null);
  const [failed, setFailed] = useState(false);
  const id = useId();

  function report(town: string, at: CitySuggestion | null) {
    onChange(
      town.trim() && at
        ? {
            name: town.trim(),
            countryCode: at.countryCode,
            latitude: at.latitude,
            longitude: at.longitude,
          }
        : null,
    );
  }

  return (
    <div data-field="city">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-name`} className="font-medium">
            {t("village")}
          </label>
          <input
            id={`${id}-name`}
            value={name}
            maxLength={80}
            autoFocus
            onChange={(event) => {
              setName(event.target.value);
              report(event.target.value, near);
            }}
            className={cn(fieldClass, "mt-1.5 h-12")}
          />
        </div>
        <div>
          <label htmlFor={`${id}-country`} className="font-medium">
            {t("country")}
          </label>
          <select
            id={`${id}-country`}
            value={country}
            onChange={async (event) => {
              const code = event.target.value;
              setCountry(code);
              setNear(null);
              setFailed(false);
              report(name, null);
              try {
                const [city] = await fetchCities({ country: code });
                setNear(city ?? null);
                report(name, city ?? null);
              } catch {
                setFailed(true);
                setCountry("");
              }
            }}
            className={cn(fieldClass, "mt-1.5 h-12")}
          >
            <option value="" disabled>
              {t("choose")}
            </option>
            {countries.map(({ code, name: label }) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <FieldError>{failed ? t("countryFailed") : error}</FieldError>
      <button
        type="button"
        onClick={onBack}
        className="mt-2 text-sm font-semibold text-primary underline-offset-4 hover:underline"
      >
        {t("searchList")}
      </button>
    </div>
  );
}
