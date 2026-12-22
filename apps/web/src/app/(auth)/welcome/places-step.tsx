"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ChipPicker } from "./chip-picker";
import { StepForm } from "./step-form";

/** Cities with homes that start like what the member typed. */
async function citiesLike(text: string, signal: AbortSignal) {
  const response = await fetch(
    `/api/v1/places?${new URLSearchParams({ q: text })}`,
    { signal },
  );
  if (!response.ok) return [];
  const { data } = (await response.json()) as {
    data: { city: string | null }[];
  };
  return data.flatMap((place) => (place.city ? [place.city] : []));
}

export function PlacesStep({
  to,
  back,
  chosen,
  popular,
}: {
  to: string;
  back: string;
  chosen: string[];
  popular: string[];
}) {
  const t = useTranslations("welcome");
  const [places, setPlaces] = useState(chosen);
  return (
    <StepForm
      to={to}
      back={back}
      read={() => ({ wantsToVisit: places.join(",") })}
    >
      <ChipPicker
        label={t("places")}
        placeholder={t("typeCity")}
        chosen={places}
        onChange={setPlaces}
        suggestions={popular}
        suggestionsTitle={t("popular")}
        search={citiesLike}
      />
    </StepForm>
  );
}
