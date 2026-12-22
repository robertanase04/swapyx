"use client";

import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  TITLE_MAX,
  TITLE_MIN,
  type HomeSectionInput,
} from "@swapyx/validation";
import { useId } from "react";
import { cn } from "cn";
import { Panel } from "@/components/account/ui";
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
  const form = useSection(home, "about", initial);
  const { values, change, errors } = form;
  const sizeId = useId();

  return (
    <SectionForm home={home} form={form}>
      <Panel>
        <div className="space-y-5">
          <TextField
            name="title"
            label="Title"
            value={values.title}
            onChange={(title) => change({ title })}
            min={TITLE_MIN}
            max={TITLE_MAX}
            error={errors.title}
            placeholder="Sunny flat by the park, with a real desk"
            hint="The one thing you'd tell a friend about it."
          />
          <TextField
            name="description"
            label="Description"
            value={values.description}
            onChange={(description) => change({ description })}
            min={DESCRIPTION_MIN}
            max={DESCRIPTION_MAX}
            error={errors.description}
            multiline
            placeholder="The light in the morning, the street at night, where you buy bread, what a normal week there feels like…"
            hint="Say the less perfect things too, like stairs or a noisy street. Guests who know are guests who are happy."
          />
        </div>
      </Panel>
      <Panel title="Type and size">
        <HomeTypePicker
          value={values.homeType}
          onChange={(type) => change(withType(type, values.bedrooms))}
        />
        <div className="mt-6">
          <RoomSteppers value={values} onChange={change} errors={errors} />
          <Stepper
            name="beds"
            label="Beds"
            hint="A sofa bed counts"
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
                Size{" "}
                <span className="font-normal text-muted-foreground">
                  (optional)
                </span>
              </label>
              <FieldError>{errors.sizeM2}</FieldError>
            </div>
            <span className="flex items-center gap-2">
              <input
                id={sizeId}
                inputMode="numeric"
                value={values.sizeM2 ?? ""}
                aria-invalid={Boolean(errors.sizeM2)}
                onChange={(event) => {
                  const digits = event.target.value.replace(/\D/g, "");
                  change({ sizeM2: digits ? Number(digits) : null });
                }}
                className={cn(fieldClass, "h-11 w-24 text-right tabular-nums")}
              />
              m²
            </span>
          </div>
        </div>
      </Panel>
    </SectionForm>
  );
}
