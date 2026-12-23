"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "cn";
import { TextField, inputClass } from "@/components/auth/fields";
import { ChipPicker } from "./chip-picker";
import { StepForm } from "./step-form";

const LANGUAGES = ["en", "es", "fr", "de", "it", "pt", "ro", "zh"];

/** Language names as the profile stores them: in English. */
const stored = new Intl.DisplayNames(["en"], { type: "language" });

export function AboutStep({
  to,
  profile,
}: {
  to: string;
  profile: {
    displayName: string;
    work: string;
    bio: string;
    languages: string[];
  };
}) {
  const t = useTranslations("welcome");
  const locale = useLocale();
  const [languages, setLanguages] = useState(profile.languages);
  const names = new Intl.DisplayNames([locale], { type: "language" });
  const labels = new Map(
    LANGUAGES.map((code) => [stored.of(code)!, names.of(code)!]),
  );
  return (
    <StepForm
      to={to}
      read={(form) => ({
        displayName: String(form.get("displayName")),
        work: String(form.get("work")),
        bio: String(form.get("bio")),
        languages: languages.join(","),
      })}
    >
      <TextField
        id="displayName"
        name="displayName"
        label={t("name")}
        defaultValue={profile.displayName}
        autoComplete="given-name"
        maxLength={50}
        required
      />
      <TextField
        id="work"
        name="work"
        label={t("work")}
        placeholder={t("workExample")}
        defaultValue={profile.work}
        maxLength={80}
      />
      <div>
        <label htmlFor="bio" className="text-sm font-semibold">
          {t("bio")}
        </label>
        <textarea
          id="bio"
          name="bio"
          rows={4}
          maxLength={1000}
          defaultValue={profile.bio}
          placeholder={t("bioExample")}
          className={cn("mt-1.5 py-3", inputClass, "h-auto")}
        />
      </div>
      <ChipPicker
        label={t("languages")}
        placeholder={t("otherLanguage")}
        chosen={languages}
        onChange={setLanguages}
        suggestions={[...labels.keys()]}
        labels={labels}
      />
    </StepForm>
  );
}
