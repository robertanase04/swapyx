"use client";

import type { HomeSectionInput, NightPoints } from "@swapyx/validation";
import { ArrowLeftRight, Coins } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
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

type Texts = ReturnType<typeof useTranslations<"editor">>;

function stayLabel(nights: number, t: Texts): string {
  if (nights === 365) return t("lengthYear");
  if (nights % 30 === 0) return t("lengthMonths", { count: nights / 30 });
  if (nights % 7 === 0) return t("lengthWeeks", { count: nights / 7 });
  return t("lengthNights", { count: nights });
}

/** What the home is worth a night, and why. Nobody types it in. */
function NightPrice({ price, city }: { price: NightPoints; city: string }) {
  const t = useTranslations("editor");
  const amenityNames = useTranslations("amenities");
  const format = useFormatter();
  const signed = (points: number) =>
    `${points < 0 ? "−" : "+"}${format.number(Math.abs(points))}`;
  const lines = [
    {
      label: t("oneBedroom", { city }),
      value: format.number(price.placePoints),
    },
    price.sizePoints !== 0 && {
      label: t("sizeType"),
      value: signed(price.sizePoints),
    },
    price.extraPoints !== 0 && {
      label: format.list(
        price.extras.map((word) =>
          word === "office" ? t("officeDoor") : amenityNames(word),
        ),
        { type: "unit" },
      ),
      value: signed(price.extraPoints),
    },
  ].filter((line) => line !== false);
  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <h3 className="font-medium">{t("perNight")}</h3>
        <p className="font-display text-4xl font-bold tabular-nums">
          {format.number(price.perNight)}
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
      <p className="mt-3 text-sm text-muted-foreground">{t("perNightHint")}</p>
      <p className="mt-4 rounded-xl bg-primary-soft px-4 py-3 text-sm">
        {t.rich("thirtyNights", {
          points: price.perNight * 30,
          b: (words) => (
            <strong className="font-semibold tabular-nums">{words}</strong>
          ),
        })}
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
  const t = useTranslations("editor");
  const form = useSection(home, "terms", initial);
  const { values, change, errors } = form;
  const id = useId();
  // A length saved before this list existed stays selectable.
  const options = (current: number) =>
    [...new Set([...STAYS, current])].sort((a, b) => a - b);

  return (
    <SectionForm home={home} form={form}>
      <Panel title={t("howStay")} description={t("howStayHint")}>
        <div data-field="acceptsSwaps" className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard
            type="checkbox"
            name="acceptsSwaps"
            icon={ArrowLeftRight}
            label={t("swapHomes")}
            hint={t("swapHomesHint")}
            checked={values.acceptsSwaps}
            onChange={(acceptsSwaps) => change({ acceptsSwaps })}
          />
          <ChoiceCard
            type="checkbox"
            name="acceptsPoints"
            icon={Coins}
            label={t("forPoints")}
            hint={t("forPointsHint")}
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
      <Panel title={t("howLong")} description={t("howLongHint")}>
        <div data-field="maxNights" className="grid grid-cols-2 gap-4">
          {(
            [
              ["minNights", "atLeast"],
              ["maxNights", "atMost"],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`${id}-${key}`} className="font-medium">
                {t(label)}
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
                    {stayLabel(nights, t)}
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
