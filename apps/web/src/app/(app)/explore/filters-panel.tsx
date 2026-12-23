"use client";

import { AMENITIES, HOME_TYPES, type Amenity } from "@swapyx/validation";
import { Minus, Plus, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { cn } from "cn";

export type Query = Record<string, string>;

/** The keys the panel owns; "Clear" removes exactly these. */
export const PANEL_KEYS = [
  "nights",
  "types",
  "bedrooms",
  "swap",
  "maxPoints",
  "wifi",
  "workspace",
  "office",
  "amenities",
  "rating",
  "verified",
] as const;

const AMENITY_GROUPS: {
  title: "groupWork" | "groupEveryday" | "groupOutside" | "groupWelcome";
  items: Amenity[];
}[] = [
  {
    title: "groupWork",
    items: [
      "monitor",
      "ergonomic_chair",
      "standing_desk",
      "fiber_internet",
      "backup_internet",
    ],
  },
  {
    title: "groupEveryday",
    items: [
      "washing_machine",
      "dryer",
      "dishwasher",
      "full_kitchen",
      "air_conditioning",
      "heating",
      "elevator",
      "parking",
      "ev_charger",
    ],
  },
  {
    title: "groupOutside",
    items: [
      "balcony",
      "terrace",
      "garden",
      "pool",
      "gym",
      "fireplace",
      "bikes",
      "sea_view",
      "mountain_view",
    ],
  },
  {
    title: "groupWelcome",
    items: ["pets_allowed", "kid_friendly", "step_free_access"],
  },
];
// Every amenity the API knows appears in a group.
const grouped = new Set(AMENITY_GROUPS.flatMap((g) => g.items));
const ungrouped = AMENITIES.filter((a) => !grouped.has(a));
if (ungrouped.length) AMENITY_GROUPS[1]!.items.push(...ungrouped);

/** An empty value stands for "Any". */
const STAYS = ["14", "30", "60", "90"] as const;
const WIFI = ["50", "100", "300"];
const RATINGS = ["4", "4.5", "4.8"];

const list = (value: string | undefined) =>
  value ? value.split(",").filter(Boolean) : [];

function Segmented({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "rounded-full border px-4 py-2 text-sm font-medium transition",
            value === option.value
              ? "border-ink bg-ink text-white"
              : "bg-card hover:border-ink/40",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({
  label,
  detail,
  checked,
  onChange,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2">
      <span>
        <span className="block font-medium">{label}</span>
        {detail && (
          <span className="block text-sm text-muted-foreground">{detail}</span>
        )}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-5 shrink-0 accent-primary"
      />
    </label>
  );
}

function Stepper({
  label,
  value,
  onChange,
  max,
  fewer,
  more,
}: {
  label: string;
  /** What the two buttons do, for screen readers. */
  fewer: string;
  more: string;
  value: number;
  onChange: (value: number) => void;
  max: number;
}) {
  const t = useTranslations("explore");
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <span className="font-medium">{label}</span>
      <span className="flex items-center gap-3">
        <button
          type="button"
          aria-label={fewer}
          disabled={value <= 0}
          onClick={() => onChange(value - 1)}
          className="grid size-8 place-items-center rounded-full border disabled:opacity-30"
        >
          <Minus className="size-4" aria-hidden />
        </button>
        <span className="min-w-10 text-center whitespace-nowrap tabular-nums">
          {value === 0 ? t("any") : `${value}+`}
        </span>
        <button
          type="button"
          aria-label={more}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className="grid size-8 place-items-center rounded-full border disabled:opacity-30"
        >
          <Plus className="size-4" aria-hidden />
        </button>
      </span>
    </div>
  );
}

/** Every filter, in a sheet. Changes apply when the member presses Show. */
export function FiltersPanel({
  open,
  onOpenChange,
  query,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  query: Query;
  onApply: (patch: Query) => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const any = { value: "", label: t("explore.any") };
  const atLeast = (value: string) => ({
    value,
    label: `${format.number(Number(value))}+`,
  });
  const [draft, setDraft] = useState<Query>(query);
  const set = (key: string, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const toggleIn = (key: string, item: string) => {
    const items = new Set(list(draft[key]));
    if (items.has(item)) items.delete(item);
    else items.add(item);
    set(key, [...items].join(","));
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(query);
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-3xl bg-background shadow-lift outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[86dvh] sm:w-[640px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          <div className="flex items-center justify-between border-b px-6 py-4">
            <Dialog.Title className="text-xl font-bold">
              {t("filters.title")}
            </Dialog.Title>
            <Dialog.Close
              aria-label={t("filters.close")}
              className="rounded-full p-2 hover:bg-secondary"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">
            {t("filters.description")}
          </Dialog.Description>

          <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
            <section>
              <h3 className="text-lg font-semibold">
                {t("filters.stayTitle")}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("filters.stayBody")}
              </p>
              <div className="mt-3">
                <Segmented
                  label={t("filters.stayLabel")}
                  options={[
                    any,
                    ...STAYS.map((value) => ({
                      value,
                      label: t(`filters.stay${value}`),
                    })),
                  ]}
                  value={draft.nights ?? ""}
                  onChange={(value) => set("nights", value)}
                />
              </div>
            </section>

            <section>
              <h3 className="text-lg font-semibold">{t("filters.payTitle")}</h3>
              <div className="mt-3">
                <Segmented
                  label={t("filters.payLabel")}
                  options={[
                    { value: "", label: t("filters.either") },
                    { value: "swap", label: t("explore.twoWaySwap") },
                    { value: "points", label: t("explore.points") },
                  ]}
                  value={draft.swap ?? ""}
                  onChange={(value) => set("swap", value)}
                />
              </div>
              <label className="mt-4 block">
                <span className="text-sm font-medium">
                  {t("filters.maxPoints")}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={50}
                  placeholder={t("filters.noLimit")}
                  value={draft.maxPoints ?? ""}
                  onChange={(event) => set("maxPoints", event.target.value)}
                  className="mt-1 block w-40 rounded-xl border bg-card px-3 py-2"
                />
              </label>
            </section>

            <section>
              <h3 className="text-lg font-semibold">
                {t("filters.homeTitle")}
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {HOME_TYPES.map((type) => {
                  const on = list(draft.types).includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleIn("types", type)}
                      className={cn(
                        "rounded-xl border px-4 py-3 text-sm font-medium transition",
                        on
                          ? "border-primary bg-primary-soft text-primary"
                          : "bg-card hover:border-ink/40",
                      )}
                    >
                      {t(`homeTypes.${type}`)}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 divide-y">
                <Stepper
                  label={t("filters.bedrooms")}
                  fewer={t("filters.fewerBedrooms")}
                  more={t("filters.moreBedrooms")}
                  max={6}
                  value={Number(draft.bedrooms ?? 0)}
                  onChange={(value) =>
                    set("bedrooms", value ? String(value) : "")
                  }
                />
              </div>
            </section>

            <section>
              <h3 className="text-lg font-semibold">
                {t("filters.workTitle")}
              </h3>
              <p className="mt-3 text-sm font-medium">
                {t("filters.wifiMeasured")}
              </p>
              <div className="mt-2">
                <Segmented
                  label={t("filters.wifiSpeed")}
                  options={[any, ...WIFI.map(atLeast)]}
                  value={draft.wifi ?? ""}
                  onChange={(value) => set("wifi", value)}
                />
              </div>
              <div className="mt-3 divide-y">
                <Toggle
                  label={t("filters.workspace")}
                  checked={draft.workspace === "1"}
                  onChange={(on) => set("workspace", on ? "1" : "")}
                />
                <Toggle
                  label={t("filters.office")}
                  detail={t("filters.officeHint")}
                  checked={draft.office === "1"}
                  onChange={(on) => set("office", on ? "1" : "")}
                />
              </div>
            </section>

            <section>
              <h3 className="text-lg font-semibold">
                {t("filters.amenities")}
              </h3>
              {AMENITY_GROUPS.map((group) => (
                <div key={group.title} className="mt-4">
                  <p className="text-sm font-medium text-muted-foreground">
                    {t(`filters.${group.title}`)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {group.items.map((item) => {
                      const on = list(draft.amenities).includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleIn("amenities", item)}
                          className={cn(
                            "rounded-full border px-3.5 py-1.5 text-sm transition",
                            on
                              ? "border-primary bg-primary-soft font-medium text-primary"
                              : "bg-card hover:border-ink/40",
                          )}
                        >
                          {t(`amenities.${item}`)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>

            <section>
              <h3 className="text-lg font-semibold">
                {t("filters.hostTitle")}
              </h3>
              <p className="mt-3 text-sm font-medium">{t("filters.rating")}</p>
              <div className="mt-2">
                <Segmented
                  label={t("filters.rating")}
                  options={[any, ...RATINGS.map(atLeast)]}
                  value={draft.rating ?? ""}
                  onChange={(value) => set("rating", value)}
                />
              </div>
              <div className="mt-3">
                <Toggle
                  label={t("filters.verified")}
                  checked={draft.verified === "1"}
                  onChange={(on) => set("verified", on ? "1" : "")}
                />
              </div>
            </section>
          </div>

          <div className="flex items-center justify-between gap-3 border-t px-6 py-4">
            <button
              type="button"
              onClick={() =>
                setDraft((current) => {
                  const next = { ...current };
                  for (const key of PANEL_KEYS) next[key] = "";
                  return next;
                })
              }
              className="text-sm font-semibold underline underline-offset-4"
            >
              {t("explore.clearAll")}
            </button>
            <button
              type="button"
              onClick={() => {
                const patch: Query = {};
                for (const key of PANEL_KEYS) patch[key] = draft[key] ?? "";
                onApply(patch);
                onOpenChange(false);
              }}
              className="rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground hover:bg-primary/90"
            >
              {t("filters.show")}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
