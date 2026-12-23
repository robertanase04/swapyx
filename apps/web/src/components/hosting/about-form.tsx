"use client";

import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  TITLE_MAX,
  TITLE_MIN,
  type HomeSectionInput,
} from "@swapyx/validation";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { cn } from "cn";
import { Panel } from "@/components/account/ui";
import { useRegion } from "@/components/app/region";
import { areaUnit, toSquareFeet, toSquareMetres } from "@/lib/units";
import {
  FieldError,
  fieldClass,
  SectionForm,
  Stepper,
  TextField,
  useSection,
  type EditedHome,
} from "./form";
import { HomeTypePicker, RoomSteppers, withType } from "./home-basics";

export function AboutForm({
  home,
  initial,
}: {
  home: EditedHome;
  initial: HomeSectionInput["about"];
}) {
  const t = useTranslations("editor");
  const form = useSection(home, "about", initial);
  const { values, change, errors } = form;
  const sizeId = useId();
  const { units } = useRegion();
  const imperial = units === "imperial";
  // Typed in the member's units, kept in m².
  const [size, setSize] = useState(() =>
    values.sizeM2 && imperial ? toSquareFeet(values.sizeM2) : values.sizeM2,
  );

  return (
    <SectionForm home={home} form={form}>
      <Panel>
        <div className="space-y-5">
          <TextField
            name="title"
            label={t("title")}
            value={values.title}
            onChange={(title) => change({ title })}
            min={TITLE_MIN}
            max={TITLE_MAX}
            error={errors.title}
            placeholder={t("titleExample")}
            hint={t("titleHint")}
          />
          <TextField
            name="description"
            label={t("description")}
            value={values.description}
            onChange={(description) => change({ description })}
            min={DESCRIPTION_MIN}
            max={DESCRIPTION_MAX}
            error={errors.description}
            multiline
            placeholder={t("descriptionExample")}
            hint={t("descriptionHint")}
          />
        </div>
      </Panel>
      <Panel title={t("typeSize")}>
        <HomeTypePicker
          value={values.homeType}
          onChange={(type) => change(withType(type, values.bedrooms))}
        />
        <div className="mt-6">
          <RoomSteppers value={values} onChange={change} errors={errors} />
          <Stepper
            name="beds"
            label={t("beds")}
            hint={t("bedsHint")}
            value={values.beds ?? Math.max(1, values.bedrooms)}
            min={1}
            max={40}
            onChange={(beds) => change({ beds })}
            error={errors.beds}
          />
          <div
            data-field="sizeM2"
            className="flex items-center justify-between gap-4 border-t pt-3.5"
          >
            <div>
              <label htmlFor={sizeId} className="font-medium">
                {t("size")}{" "}
                <span className="font-normal text-muted-foreground">
                  {t("optionalNote")}
                </span>
              </label>
              <FieldError>{errors.sizeM2}</FieldError>
            </div>
            <span className="flex items-center gap-2">
              <input
                id={sizeId}
                inputMode="numeric"
                value={size ?? ""}
                aria-invalid={Boolean(errors.sizeM2)}
                onChange={(event) => {
                  const digits = event.target.value.replace(/\D/g, "");
                  const typed = digits ? Number(digits) : null;
                  setSize(typed);
                  change({
                    sizeM2: typed && imperial ? toSquareMetres(typed) : typed,
                  });
                }}
                className={cn(fieldClass, "h-11 w-24 text-right tabular-nums")}
              />
              {areaUnit(units)}
            </span>
          </div>
        </div>
      </Panel>
    </SectionForm>
  );
}
