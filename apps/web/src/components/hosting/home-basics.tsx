"use client";

import { HOME_TYPES } from "@swapyx/validation";
import { Building2, DoorOpen, House } from "lucide-react";
import { useTranslations } from "next-intl";
import { ChoiceCard, Stepper, type FieldErrors } from "./form";

type HomeType = (typeof HOME_TYPES)[number];

const ICONS = { apartment: Building2, house: House, studio: DoorOpen };

export function HomeTypePicker({
  value,
  onChange,
}: {
  value: HomeType;
  onChange: (value: HomeType) => void;
}) {
  const t = useTranslations("editor");
  const types = useTranslations("homeTypes");
  return (
    <div
      role="radiogroup"
      aria-label={t("homeType")}
      className="grid gap-3 sm:grid-cols-3"
    >
      {HOME_TYPES.map((type) => (
        <ChoiceCard
          key={type}
          type="radio"
          name="homeType"
          icon={ICONS[type]}
          label={types(type)}
          hint={t(`${type}Hint`)}
          checked={value === type}
          onChange={() => onChange(type)}
        />
      ))}
    </div>
  );
}

type Rooms = { homeType: HomeType; bedrooms: number; sleeps: number };

/** Choosing a studio also sets the bedrooms, and leaving it brings one back. */
export function withType(
  type: HomeType,
  bedrooms: number,
): Pick<Rooms, "homeType" | "bedrooms"> {
  return {
    homeType: type,
    bedrooms: type === "studio" ? 0 : Math.max(1, bedrooms),
  };
}

export function RoomSteppers({
  value,
  onChange,
  errors,
}: {
  value: Rooms;
  onChange: (patch: Partial<Rooms>) => void;
  errors: FieldErrors;
}) {
  const t = useTranslations("editor");
  return (
    <>
      {value.homeType !== "studio" && (
        <Stepper
          name="bedrooms"
          label={t("bedrooms")}
          value={value.bedrooms}
          min={1}
          max={20}
          onChange={(bedrooms) => onChange({ bedrooms })}
          error={errors.bedrooms}
        />
      )}
      <Stepper
        name="sleeps"
        label={t("guests")}
        hint={t("guestsHint")}
        value={value.sleeps}
        min={1}
        max={30}
        onChange={(sleeps) => onChange({ sleeps })}
        error={errors.sleeps}
      />
    </>
  );
}
