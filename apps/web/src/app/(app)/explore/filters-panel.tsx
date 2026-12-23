"use client";

import { AMENITIES, HOME_TYPES, type Amenity } from "@swapyx/validation";
import { Minus, Plus, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { cn } from "cn";
import { AMENITY_LABELS, HOME_TYPE_LABELS } from "@/modules/search";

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

const AMENITY_GROUPS: { title: string; items: Amenity[] }[] = [
  {
    title: "For work",
    items: [
      "monitor",
      "ergonomic_chair",
      "standing_desk",
      "fiber_internet",
      "backup_internet",
    ],
  },
  {
    title: "Everyday",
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
    title: "Outside and extras",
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
    title: "Who's welcome",
    items: ["pets_allowed", "kid_friendly", "step_free_access"],
  },
];
// Every amenity the API knows appears in a group.
const grouped = new Set(AMENITY_GROUPS.flatMap((g) => g.items));
const ungrouped = AMENITIES.filter((a) => !grouped.has(a));
if (ungrouped.length) AMENITY_GROUPS[1]!.items.push(...ungrouped);

const STAYS = [
  { value: "", label: "Any" },
  { value: "14", label: "2 weeks" },
  { value: "30", label: "1 month" },
  { value: "60", label: "2 months" },
  { value: "90", label: "3 months+" },
];
const WIFI = [
  { value: "", label: "Any" },
  { value: "50", label: "50+" },
  { value: "100", label: "100+" },
  { value: "300", label: "300+" },
];
const RATINGS = [
  { value: "", label: "Any" },
  { value: "4", label: "4+" },
  { value: "4.5", label: "4.5+" },
  { value: "4.8", label: "4.8+" },
];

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
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  max: number;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <span className="font-medium">{label}</span>
      <span className="flex items-center gap-3">
        <button
          type="button"
          aria-label={`Fewer ${label.toLowerCase()}`}
          disabled={value <= 0}
          onClick={() => onChange(value - 1)}
          className="grid size-8 place-items-center rounded-full border disabled:opacity-30"
        >
          <Minus className="size-4" aria-hidden />
        </button>
        <span className="w-10 text-center tabular-nums">
          {value === 0 ? "Any" : `${value}+`}
        </span>
        <button
          type="button"
          aria-label={`More ${label.toLowerCase()}`}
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
            <Dialog.Title className="text-xl font-bold">Filters</Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              className="rounded-full p-2 hover:bg-secondary"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">
            Narrow the homes by stay, home, work setup, amenities and host.
          </Dialog.Description>

          <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
            <section>
              <h3 className="text-lg font-semibold">How long you stay</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Homes that take a stay this long. With dates chosen, the dates
                decide.
              </p>
              <div className="mt-3">
                <Segmented
                  label="Length of stay"
                  options={STAYS}
                  value={draft.nights ?? ""}
                  onChange={(value) => set("nights", value)}
                />
              </div>
            </section>

            <section>
              <h3 className="text-lg font-semibold">How you pay</h3>
              <div className="mt-3">
                <Segmented
                  label="Swap or points"
                  options={[
                    { value: "", label: "Either" },
                    { value: "swap", label: "Two-way swap" },
                    { value: "points", label: "Points" },
                  ]}
                  value={draft.swap ?? ""}
                  onChange={(value) => set("swap", value)}
                />
              </div>
              <label className="mt-4 block">
                <span className="text-sm font-medium">
                  Most points per night
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={50}
                  placeholder="No limit"
                  value={draft.maxPoints ?? ""}
                  onChange={(event) => set("maxPoints", event.target.value)}
                  className="mt-1 w-40 rounded-xl border bg-card px-3 py-2"
                />
              </label>
            </section>

            <section>
              <h3 className="text-lg font-semibold">The home</h3>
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
                      {HOME_TYPE_LABELS[type]}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 divide-y">
                <Stepper
                  label="Bedrooms"
                  max={6}
                  value={Number(draft.bedrooms ?? 0)}
                  onChange={(value) =>
                    set("bedrooms", value ? String(value) : "")
                  }
                />
              </div>
            </section>

            <section>
              <h3 className="text-lg font-semibold">Work setup</h3>
              <p className="mt-3 text-sm font-medium">Wi-Fi, measured (Mbps)</p>
              <div className="mt-2">
                <Segmented
                  label="Wi-Fi speed"
                  options={WIFI}
                  value={draft.wifi ?? ""}
                  onChange={(value) => set("wifi", value)}
                />
              </div>
              <div className="mt-3 divide-y">
                <Toggle
                  label="A dedicated workspace"
                  checked={draft.workspace === "1"}
                  onChange={(on) => set("workspace", on ? "1" : "")}
                />
                <Toggle
                  label="A room with a door"
                  detail="For calls without the kitchen in the background."
                  checked={draft.office === "1"}
                  onChange={(on) => set("office", on ? "1" : "")}
                />
              </div>
            </section>

            <section>
              <h3 className="text-lg font-semibold">Amenities</h3>
              {AMENITY_GROUPS.map((group) => (
                <div key={group.title} className="mt-4">
                  <p className="text-sm font-medium text-muted-foreground">
                    {group.title}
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
                          {AMENITY_LABELS[item]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>

            <section>
              <h3 className="text-lg font-semibold">Host and reviews</h3>
              <p className="mt-3 text-sm font-medium">Rating</p>
              <div className="mt-2">
                <Segmented
                  label="Rating"
                  options={RATINGS}
                  value={draft.rating ?? ""}
                  onChange={(value) => set("rating", value)}
                />
              </div>
              <div className="mt-3">
                <Toggle
                  label="Hosts with a verified ID"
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
              Clear all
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
              Show homes
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
