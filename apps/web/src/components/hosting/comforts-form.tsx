"use client";

import {
  AMENITIES,
  RULES_MAX,
  WORK_AMENITIES,
  type Amenity,
  type HomeSectionInput,
} from "@swapyx/validation";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Panel, actionClass } from "@/components/account/ui";
import { AMENITY_LABELS } from "@/modules/search";
import {
  ChipPicker,
  FieldError,
  fieldClass,
  SectionForm,
  useSection,
  type EditedHome,
} from "./form";

const OUTSIDE: readonly Amenity[] = [
  "balcony",
  "terrace",
  "garden",
  "pool",
  "bikes",
  "parking",
  "ev_charger",
  "sea_view",
  "mountain_view",
];
const EVERYONE: readonly Amenity[] = [
  "kid_friendly",
  "pets_allowed",
  "step_free_access",
  "elevator",
];
const GROUPS = [
  {
    title: "Inside",
    // Whatever isn't in another group, so a new word can't go missing.
    items: AMENITIES.filter(
      (word) =>
        !OUTSIDE.includes(word) &&
        !EVERYONE.includes(word) &&
        !(WORK_AMENITIES as readonly Amenity[]).includes(word),
    ),
  },
  { title: "Outside", items: OUTSIDE },
  { title: "Good to know", items: EVERYONE },
];

const COMMON_RULES = [
  "No smoking inside",
  "No parties",
  "Quiet after 10 pm",
  "Water the plants",
  "No shoes inside",
  "Ask before bringing a pet",
];

export function ComfortsForm({
  home,
  initial,
}: {
  home: EditedHome;
  initial: HomeSectionInput["comforts"];
}) {
  const form = useSection(home, "comforts", initial);
  const { values, change, errors } = form;
  const [rule, setRule] = useState("");
  const full = values.houseRules.length >= RULES_MAX;

  function addRule(text: string) {
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean || full || values.houseRules.includes(clean)) return;
    change({ houseRules: [...values.houseRules, clean] });
  }

  return (
    <SectionForm home={home} form={form}>
      <Panel title="What's there">
        <div className="space-y-6">
          {GROUPS.map((group) => (
            <div key={group.title}>
              <p className="mb-2.5 text-sm font-semibold text-muted-foreground">
                {group.title}
              </p>
              <ChipPicker<Amenity>
                label={group.title}
                options={group.items.map((word) => ({
                  value: word,
                  label: AMENITY_LABELS[word],
                }))}
                value={values.amenities}
                onChange={(amenities) => change({ amenities })}
              />
            </div>
          ))}
        </div>
      </Panel>
      <Panel
        title="House rules"
        description="Few and clear works best. Guests see them before they ask."
      >
        <div data-field="houseRules">
          {values.houseRules.length > 0 && (
            <ul className="mb-4 divide-y rounded-xl bg-secondary/60 px-4">
              {values.houseRules.map((item) => (
                <li
                  key={item}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <span className="min-w-0 break-words">{item}</span>
                  <button
                    type="button"
                    aria-label={`Remove: ${item}`}
                    onClick={() =>
                      change({
                        houseRules: values.houseRules.filter((r) => r !== item),
                      })
                    }
                    className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-card hover:text-foreground"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input
              aria-label="A house rule"
              value={rule}
              maxLength={120}
              disabled={full}
              placeholder={
                full ? `That's all ${RULES_MAX}` : "Write a rule of your own"
              }
              onChange={(event) => setRule(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                // Enter adds the rule; it doesn't save the page.
                event.preventDefault();
                addRule(rule);
                setRule("");
              }}
              className={cn(fieldClass, "h-11")}
            />
            <button
              type="button"
              disabled={full || !rule.trim()}
              onClick={() => {
                addRule(rule);
                setRule("");
              }}
              className={actionClass()}
            >
              Add
            </button>
          </div>
          <FieldError>{errors.houseRules}</FieldError>
          <ul className="mt-4 flex flex-wrap gap-2">
            {COMMON_RULES.filter(
              (item) => !values.houseRules.includes(item),
            ).map((item) => (
              <li key={item}>
                <button
                  type="button"
                  disabled={full}
                  onClick={() => addRule(item)}
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-dashed border-input px-3 text-sm text-muted-foreground transition hover:border-solid hover:bg-secondary hover:text-foreground disabled:opacity-50"
                >
                  <Plus className="size-3.5" aria-hidden />
                  {item}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Panel>
    </SectionForm>
  );
}
