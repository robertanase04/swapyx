"use client";

import {
  WORK_AMENITIES,
  type Amenity,
  type HomeSectionInput,
} from "@swapyx/validation";
import { DoorClosed, Laptop } from "lucide-react";
import { useId } from "react";
import { cn } from "cn";
import { Panel } from "@/components/account/ui";
import { AMENITY_LABELS } from "@/modules/search";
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
              Not at home now?
            </label>
            <p className="text-sm text-muted-foreground">
              Type the speed you know, and test it later.
            </p>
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
      <Panel
        title="A place to work"
        description="Skip this if there isn't one. The kitchen table counts, if you'd work a week at it."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard
            type="checkbox"
            name="hasWorkspace"
            icon={Laptop}
            label="A proper desk"
            hint="A table and chair for a full day"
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
            label="A room with a door"
            hint="Calls without waking anyone"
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
          <p className="mb-2.5 font-medium">What&apos;s on it</p>
          <ChipPicker<Amenity>
            label="Work equipment"
            options={WORK_AMENITIES.map((word) => ({
              value: word,
              label: AMENITY_LABELS[word],
            }))}
            value={values.amenities}
            onChange={(amenities) => change({ amenities })}
          />
        </div>
        <div className="mt-6">
          <TextField
            name="workspaceNote"
            label="In your words"
            optional
            value={values.workspaceNote}
            onChange={(workspaceNote) => change({ workspaceNote })}
            max={160}
            error={errors.workspaceNote}
            placeholder="Desk by the window, 27-inch monitor, quiet until 5 pm"
          />
        </div>
      </Panel>
    </SectionForm>
  );
}
