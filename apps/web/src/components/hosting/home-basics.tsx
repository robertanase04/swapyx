"use client";

import { HOME_TYPES } from "@swapyx/validation";
import { Building2, DoorOpen, House } from "lucide-react";
import { HOME_TYPE_LABELS } from "@/modules/search";
import { ChoiceCard, Stepper, type FieldErrors } from "./form";

type HomeType = (typeof HOME_TYPES)[number];

const TYPES = {
  apartment: { icon: Building2, hint: "In a building with others" },
  house: { icon: House, hint: "With its own front door" },
  studio: { icon: DoorOpen, hint: "One room for everything" },
};

export function HomeTypePicker({
  value,
  onChange,
}: {
  value: HomeType;
  onChange: (value: HomeType) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Type of home"
      className="grid gap-3 sm:grid-cols-3"
    >
      {HOME_TYPES.map((type) => (
        <ChoiceCard
          key={type}
          type="radio"
          name="homeType"
          icon={TYPES[type].icon}
          label={HOME_TYPE_LABELS[type]}
          hint={TYPES[type].hint}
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
  return (
    <>
      {value.homeType !== "studio" && (
        <Stepper
          name="bedrooms"
          label="Bedrooms"
          value={value.bedrooms}
          min={1}
          max={20}
          onChange={(bedrooms) => onChange({ bedrooms })}
          error={errors.bedrooms}
        />
      )}
      <Stepper
        name="sleeps"
        label="Guests"
        hint="How many people can sleep there"
        value={value.sleeps}
        min={1}
        max={30}
        onChange={(sleeps) => onChange({ sleeps })}
        error={errors.sleeps}
      />
    </>
  );
}
