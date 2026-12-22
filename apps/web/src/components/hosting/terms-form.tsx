"use client";

import type { PointsComparison } from "@swapyx/core";
import {
  POINTS_MAX,
  POINTS_MIN,
  type HomeSectionInput,
} from "@swapyx/validation";
import { ArrowLeftRight, Coins } from "lucide-react";
import { useId } from "react";
import { cn } from "cn";
import { Panel } from "@/components/account/ui";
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

/** Where a value sits on the slider, allowing for the width of its thumb. */
const along = (points: number) => {
  const share =
    (Math.min(points, POINTS_MAX) - POINTS_MIN) / (POINTS_MAX - POINTS_MIN);
  return `calc(${share * 100}% + ${(0.5 - share) * 24}px)`;
};

function PointsSlider({
  value,
  onChange,
  others,
  country,
}: {
  value: number;
  onChange: (value: number) => void;
  others: PointsComparison | null;
  country: string;
}) {
  const id = useId();
  return (
    <div data-field="pointsPerNight">
      <div className="flex items-end justify-between gap-4">
        <label htmlFor={id} className="font-medium">
          Points per night
        </label>
        <output
          htmlFor={id}
          className="font-display text-4xl font-bold tabular-nums"
        >
          {value}
        </output>
      </div>
      <div className="relative mt-4 h-8">
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-secondary" />
        {others && (
          <div
            aria-hidden
            className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-accent"
            style={{
              left: along(others.low),
              right: `calc(100% - ${along(others.high)})`,
              minWidth: 8,
            }}
          />
        )}
        <input
          id={id}
          type="range"
          min={POINTS_MIN}
          max={POINTS_MAX}
          step={5}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="swapyx-range absolute inset-0"
        />
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {others ? (
          <>
            <span
              aria-hidden
              className="mr-1.5 inline-block h-2 w-4 rounded-full bg-accent align-middle"
            />
            Half of the {others.homes} homes of about this size{" "}
            {others.inCountry ? `in ${country}` : "on Swapyx"} ask between{" "}
            {others.low} and {others.high} points.
          </>
        ) : (
          "There aren't enough homes like yours yet to compare with."
        )}
      </p>
      <p className="mt-4 rounded-xl bg-primary-soft px-4 py-3 text-sm">
        A guest who stays 30 nights brings you{" "}
        <strong className="font-semibold tabular-nums">
          {(value * 30).toLocaleString("en")} points
        </strong>
        , to spend on any other home.
      </p>
    </div>
  );
}

export function TermsForm({
  home,
  initial,
  others,
  country,
}: {
  home: EditedHome;
  initial: HomeSectionInput["terms"];
  others: PointsComparison | null;
  country: string;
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
        {values.acceptsPoints && (
          <div className="mt-6 border-t pt-6">
            <PointsSlider
              value={values.pointsPerNight}
              onChange={(pointsPerNight) => change({ pointsPerNight })}
              others={others}
              country={country}
            />
            <FieldError>{errors.pointsPerNight}</FieldError>
          </div>
        )}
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
