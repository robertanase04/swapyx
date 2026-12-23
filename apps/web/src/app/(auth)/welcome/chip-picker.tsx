"use client";

import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { cn } from "cn";
import { actionClass } from "@/components/account/ui";
import { inputClass } from "@/components/auth/fields";

// Mirrors the limits of saveIntroduction.
const MAX_ITEMS = 20;
const MAX_LENGTH = 60;

// In English rules, so that "germana" finds "germană".
const same = (a: string, b: string) =>
  a.localeCompare(b, "en", { sensitivity: "base" }) === 0;

/**
 * A list of words: tap a suggestion or type your own. A comma or Enter adds
 * what was typed, and leaving the field does too, so nothing typed is lost.
 */
export function ChipPicker({
  label,
  placeholder,
  chosen,
  onChange,
  suggestions,
  suggestionsTitle,
  search,
  labels,
}: {
  label: string;
  placeholder: string;
  chosen: string[];
  onChange: (chosen: string[]) => void;
  suggestions: string[];
  suggestionsTitle?: string;
  /** Looks up suggestions for what is being typed. */
  search?: (text: string, signal: AbortSignal) => Promise<string[]>;
  /** What to show for a value that is stored in other words. */
  labels?: ReadonlyMap<string, string>;
}) {
  const t = useTranslations("welcome");
  const labelOf = (value: string) => labels?.get(value) ?? value;
  const id = useId();
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ for: string; items: string[] }>();
  const query = text.trim();

  useEffect(() => {
    if (!search || query.length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      search(query, abort.signal)
        .then((items) => setFound({ for: query, items }))
        .catch(() => {}); // Suggestions are a help, never a blocker.
    }, 200);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, search]);

  function add(value: string) {
    const items = value
      .split(",")
      .map((item) => item.trim().slice(0, MAX_LENGTH))
      .filter(Boolean);
    const all = [...chosen];
    for (const item of items) {
      // Keep the suggestion's spelling: matching compares city names.
      const known = [...suggestions, ...(found?.items ?? [])].find(
        (option) => same(option, item) || same(labelOf(option), item),
      );
      const value = known ?? item;
      if (all.length < MAX_ITEMS && !all.some((one) => same(one, value))) {
        all.push(value);
      }
    }
    if (all.length !== chosen.length) onChange(all);
    setText("");
  }

  const searching = search && query.length >= 2 && found?.for === query;
  const offered = (searching ? found.items : suggestions).filter(
    (option) => !chosen.some((one) => same(one, option)),
  );

  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {chosen.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {chosen.map((item) => (
            <li key={item}>
              <button
                type="button"
                onClick={() => onChange(chosen.filter((one) => one !== item))}
                aria-label={t("remove", { item: labelOf(item) })}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary pr-3 pl-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {labelOf(item)}
                <X className="size-4 opacity-80" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex gap-2">
        <input
          id={id}
          value={text}
          placeholder={placeholder}
          maxLength={MAX_LENGTH}
          disabled={chosen.length >= MAX_ITEMS}
          autoComplete="off"
          onChange={(event) => {
            const value = event.target.value;
            if (value.includes(",")) add(value);
            else setText(value);
          }}
          onKeyDown={(event) => {
            // With nothing typed, Enter sends the form as usual.
            if (event.key === "Enter" && query) {
              event.preventDefault();
              add(text);
            }
          }}
          onBlur={(event) => {
            // Not when a suggestion was tapped: that one replaces the text.
            const to = event.relatedTarget as HTMLElement | null;
            if (query && !to?.dataset.suggestion) add(text);
          }}
          className={cn(inputClass, "flex-1")}
        />
        {query && (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => add(text)}
            className={actionClass("outline", "h-12 px-5 text-base")}
          >
            {t("add")}
          </button>
        )}
      </div>
      {offered.length > 0 && (
        <>
          {suggestionsTitle && !searching && (
            <p className="mt-5 text-sm text-muted-foreground">
              {suggestionsTitle}
            </p>
          )}
          <ul className="mt-3 flex flex-wrap gap-2">
            {offered.map((option) => (
              <li key={option}>
                <button
                  type="button"
                  data-suggestion
                  // Safari doesn't focus a tapped button, so keep the field's.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => add(option)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-input/60 bg-card pr-4 pl-3 text-sm font-medium transition hover:border-primary hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <Plus className="size-4" aria-hidden />
                  {labelOf(option)}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
