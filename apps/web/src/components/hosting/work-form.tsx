"use client";

import {
  WORK_AMENITIES,
  type Amenity,
  type HomeSectionInput,
} from "@swapyx/validation";
import { DoorClosed, Laptop } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { cn } from "cn";
import { Panel } from "@/components/account/ui";
import {
  ChipPicker,
  ChoiceCard,
  FieldError,
  fieldClass,
  SectionForm,
  TextField,
  useSection,
  type EditedHome,
} from "./form";
import { SpeedTest } from "./speed-test";

export function WorkForm({
  home,
  initial,
  tested,
}: {
  home: EditedHome;
  initial: HomeSectionInput["work"];
  tested: string | null;
}) {
  const t = useTranslations("editor");
  const amenityNames = useTranslations("amenities");
  const form = useSection(home, "work", initial);
  const { values, change, errors } = form;
  const speedId = useId();

  return (
    <SectionForm home={home} form={form}>
      <SpeedTest
        listingId={home.id}
        mbps={values.wifiMbps}
        tested={values.wifiMbps === initial.wifiMbps ? tested : null}
        onResult={(wifiMbps) => change({ wifiMbps })}
      />
      <Panel>
        <div
          data-field="wifiMbps"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <div>
            <label htmlFor={speedId} className="font-medium">
              {t("notHome")}
            </label>
            <p className="text-sm text-muted-foreground">{t("notHomeHint")}</p>
            <FieldError>{errors.wifiMbps}</FieldError>
          </div>
          <span className="flex items-center gap-2">
            <input
              id={speedId}
              inputMode="numeric"
              value={values.wifiMbps ?? ""}
              aria-invalid={Boolean(errors.wifiMbps)}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, "");
                change({ wifiMbps: digits ? Number(digits) : null });
              }}
              className={cn(fieldClass, "h-11 w-24 text-right tabular-nums")}
            />
            Mbps
          </span>
        </div>
      </Panel>
      <Panel title={t("workplace")} description={t("workplaceHint")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard
            type="checkbox"
            name="hasWorkspace"
            icon={Laptop}
            label={t("desk")}
            hint={t("deskHint")}
            checked={values.hasWorkspace}
            onChange={(hasWorkspace) =>
              change({
                hasWorkspace,
                hasOfficeWithDoor: hasWorkspace && values.hasOfficeWithDoor,
              })
            }
          />
          <ChoiceCard
            type="checkbox"
            name="hasOfficeWithDoor"
            icon={DoorClosed}
            label={t("door")}
            hint={t("doorHint")}
            checked={values.hasOfficeWithDoor}
            onChange={(hasOfficeWithDoor) =>
              change({
                hasOfficeWithDoor,
                hasWorkspace: hasOfficeWithDoor || values.hasWorkspace,
              })
            }
          />
        </div>
        <div className="mt-6">
          <p className="mb-2.5 font-medium">{t("onDesk")}</p>
          <ChipPicker<Amenity>
            label={t("workGear")}
            options={WORK_AMENITIES.map((word) => ({
              value: word,
              label: amenityNames(word),
            }))}
            value={values.amenities}
            onChange={(amenities) => change({ amenities })}
          />
        </div>
        <div className="mt-6">
          <TextField
            name="workspaceNote"
            label={t("ownWords")}
            optional
            value={values.workspaceNote}
            onChange={(workspaceNote) => change({ workspaceNote })}
            max={160}
            error={errors.workspaceNote}
            placeholder={t("ownWordsExample")}
          />
        </div>
      </Panel>
    </SectionForm>
  );
}
