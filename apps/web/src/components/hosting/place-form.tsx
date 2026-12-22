"use client";

import type { HomeSectionInput } from "@swapyx/validation";
import { Lock } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/account/ui";
import { CityPicker, type ChosenCity } from "./city-picker";
import {
  FieldError,
  SectionForm,
  TextField,
  useSection,
  type EditedHome,
} from "./form";
import { PinMap, type Pin } from "./pin-map";

export function PlaceForm({
  home,
  initial,
  center,
}: {
  home: EditedHome;
  initial: HomeSectionInput["place"];
  /** The middle of the home's town. */
  center: Pin;
}) {
  const form = useSection(home, "place", initial);
  const { values, change, errors } = form;
  const [city, setCity] = useState<ChosenCity | null>({
    name: initial.city,
    countryCode: initial.countryCode,
    ...center,
  });
  const [middle, setMiddle] = useState(center);

  return (
    <SectionForm home={home} form={form}>
      <Panel>
        <div className="space-y-5">
          <CityPicker
            value={city}
            error={errors.city ?? errors.countryCode}
            onChange={(next) => {
              setCity(next);
              if (!next) {
                change({ city: "" });
                return;
              }
              setMiddle(next);
              // The old pin belongs to the old town.
              change({
                city: next.name,
                countryCode: next.countryCode,
                pin: null,
              });
            }}
          />
          <TextField
            name="neighborhood"
            label="Neighbourhood"
            optional
            value={values.neighborhood}
            onChange={(neighborhood) => change({ neighborhood })}
            max={60}
            error={errors.neighborhood}
            placeholder="Such as Old Town"
            hint="Shown to everyone, next to the city."
          />
        </div>
      </Panel>
      <Panel
        title="On the map"
        description="Others see a spot about 100 metres off, never the exact building."
      >
        <PinMap
          pin={values.pin}
          center={middle}
          invalid={Boolean(errors.pin)}
          onChange={(pin) => change({ pin })}
        />
        <FieldError>{errors.pin}</FieldError>
      </Panel>
      <Panel>
        <TextField
          name="streetAddress"
          label="Street address"
          value={values.streetAddress}
          onChange={(streetAddress) => change({ streetAddress })}
          max={160}
          error={errors.streetAddress}
          autoComplete="street-address"
          placeholder="Street, number, floor, door"
          hint={
            <span className="inline-flex items-start gap-1.5">
              <Lock className="mt-px size-3.5 shrink-0" aria-hidden />
              Private. Your guest gets it only once you both confirm a stay.
            </span>
          }
        />
      </Panel>
      <p className="px-1 text-xs text-muted-foreground">
        Town names from{" "}
        <a
          href="https://www.geonames.org"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2"
        >
          GeoNames
        </a>
        , CC BY 4.0.
      </p>
    </SectionForm>
  );
}
