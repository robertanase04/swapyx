"use client";

import type { HomeSectionInput, NightPoints } from "@swapyx/validation";
import { ArrowLeftRight, Coins } from "lucide-react";
import { useId } from "react";
import { cn } from "cn";
import { Panel } from "@/components/account/ui";
import { AMENITY_LABELS } from "@/modules/search";
import {
  ChoiceCard,
  FieldError,
  fieldClass,
  SectionForm,
  useSection,
  type EditedHome,
} from "./form";

const STAYS = [7, 14, 21, 30, 60, 90, 180, 365];

function stayLabel(nights: number): string {
  if (nights === 365) return "1 year";
  if (nights >= 60 && nights % 30 === 0) return `${nights / 30} months`;
  if (nights === 30) return "1 month";
  if (nights % 7 === 0) return nights === 7 ? "1 week" : `${nights / 7} weeks`;
  return nights === 1 ? "1 night" : `${nights} nights`;
}

const EXTRA_LABELS = { ...AMENITY_LABELS, office: "Office with a door" };

/** What the home is worth a night, and why. Nobody types it in. */
function NightPrice({ price, city }: { price: NightPoints; city: string }) {
  const signed = (points: number) =>
    `${points < 0 ? "−" : "+"}${Math.abs(points).toLocaleString("en")}`;
  const lines = [
    { label: `A one-bedroom in ${city}`, value: String(price.placePoints) },
    price.sizePoints !== 0 && {
      label: "Size and type of your home",
      value: signed(price.sizePoints),
    },
    price.extraPoints !== 0 && {
      label: price.extras.map((word) => EXTRA_LABELS[word]).join(", "),
      value: signed(price.extraPoints),
    },
  ].filter((line) => line !== false);
  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <h3 className="font-medium">Points per night</h3>
        <p className="font-display text-4xl font-bold tabular-nums">
          {price.perNight.toLocaleString("en")}
        </p>
      </div>
      <dl className="mt-3 space-y-1.5 text-sm">
        {lines.map((line) => (
          <div key={line.label} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{line.label}</dt>
            <dd className="font-medium tabular-nums">{line.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-muted-foreground">
        Swapyx works this out the same way for every home, from its place, size
        and features. It changes when you change those.
      </p>
      <p className="mt-4 rounded-xl bg-primary-soft px-4 py-3 text-sm">
        A guest who stays 30 nights brings you{" "}
        <strong className="font-semibold tabular-nums">
          {(price.perNight * 30).toLocaleString("en")} points
        </strong>
        , to spend on any other home. In a swap, it decides the difference
        between the two stays.
      </p>
    </div>
  );
}

export function TermsForm({
  home,
  initial,
  price,
  city,
}: {
  home: EditedHome;
  initial: HomeSectionInput["terms"];
  price: NightPoints;
  city: string;
}) {
  const form = useSection(home, "terms", initial);
  const { values, change, errors } = form;
  const id = useId();
  // A length saved before this list existed stays selectable.
  const options = (current: number) =>
    [...new Set([...STAYS, current])].sort((a, b) => a - b);

  return (
    <SectionForm home={home} form={form}>
      <Panel
        title="How can others stay?"
        description="Offering both brings the most requests. You always decide on each one."
      >
        <div data-field="acceptsSwaps" className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard
            type="checkbox"
            name="acceptsSwaps"
            icon={ArrowLeftRight}
            label="Swap homes"
            hint="You stay at theirs while they stay at yours"
            checked={values.acceptsSwaps}
            onChange={(acceptsSwaps) => change({ acceptsSwaps })}
          />
          <ChoiceCard
            type="checkbox"
            name="acceptsPoints"
            icon={Coins}
            label="For points"
            hint="They stay, you earn points for any other home"
            checked={values.acceptsPoints}
            onChange={(acceptsPoints) =>
              // The message about choosing one sits under the other card.
              change({ acceptsPoints, acceptsSwaps: values.acceptsSwaps })
            }
          />
        </div>
        <FieldError>{errors.acceptsSwaps}</FieldError>
        <div className="mt-6 border-t pt-6">
          <NightPrice price={price} city={city} />
        </div>
      </Panel>
      <Panel
        title="How long can they stay?"
        description="Requests outside these lengths can't be sent."
      >
        <div data-field="maxNights" className="grid grid-cols-2 gap-4">
          {(
            [
              ["minNights", "At least"],
              ["maxNights", "At most"],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`${id}-${key}`} className="font-medium">
                {label}
              </label>
              <select
                id={`${id}-${key}`}
                value={values[key]}
                onChange={(event) => {
                  const nights = Number(event.target.value);
                  // Moving one past the other takes it along.
                  change(
                    key === "minNights"
                      ? {
                          minNights: nights,
                          maxNights: Math.max(nights, values.maxNights),
                        }
                      : {
                          maxNights: nights,
                          minNights: Math.min(nights, values.minNights),
                        },
                  );
                }}
                className={cn(fieldClass, "mt-1.5 h-12")}
              >
                {options(values[key]).map((nights) => (
                  <option key={nights} value={nights}>
                    {stayLabel(nights)}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <FieldError>{errors.maxNights}</FieldError>
      </Panel>
    </SectionForm>
  );
}
