"use client";

import type { HomeSectionInput } from "@swapyx/validation";
import { Lock, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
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
  verified,
}: {
  home: EditedHome;
  initial: HomeSectionInput["place"];
  /** The middle of the home's town. */
  center: Pin;
  /** The home is verified, which moving it would end. */
  verified: boolean;
}) {
  const t = useTranslations("editor");
  const check = useTranslations("homeCheck");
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
      {verified && (
        <p className="flex items-start gap-2 rounded-2xl bg-success-soft px-5 py-4 text-sm">
          <ShieldCheck
            className="mt-0.5 size-4 shrink-0 text-success"
            aria-hidden
          />
          {check("changesEnd")}
        </p>
      )}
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
            label={t("neighborhood")}
            optional
            value={values.neighborhood}
            onChange={(neighborhood) => change({ neighborhood })}
            max={60}
            error={errors.neighborhood}
            placeholder={t("neighborhoodExample")}
            hint={t("neighborhoodHint")}
          />
        </div>
      </Panel>
      <Panel title={t("onMap")} description={t("onMapHint")}>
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
          label={t("street")}
          value={values.streetAddress}
          onChange={(streetAddress) => change({ streetAddress })}
          max={160}
          error={errors.streetAddress}
          autoComplete="street-address"
          placeholder={t("streetExample")}
          hint={
            <span className="inline-flex items-start gap-1.5">
              <Lock className="mt-px size-3.5 shrink-0" aria-hidden />
              {t("streetHint")}
            </span>
          }
        />
      </Panel>
      <p className="px-1 text-xs text-muted-foreground">
        {t.rich("credit", {
          link: (words) => (
            <a
              href="https://www.geonames.org"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2"
            >
              {words}
            </a>
          ),
        })}
      </p>
    </SectionForm>
  );
}
