"use client";

import { useState } from "react";
import { cn } from "cn";
import { TextField, inputClass } from "@/components/auth/fields";
import { ChipPicker } from "./chip-picker";
import { StepForm } from "./step-form";

const LANGUAGES = [
  "English",
  "Spanish",
  "French",
  "German",
  "Italian",
  "Portuguese",
  "Romanian",
];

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
  const [languages, setLanguages] = useState(profile.languages);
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
        label="Name members see"
        defaultValue={profile.displayName}
        autoComplete="given-name"
        maxLength={50}
        required
      />
      <TextField
        id="work"
        name="work"
        label="What you do"
        placeholder="Product designer, teacher, retired doctor…"
        defaultValue={profile.work}
        maxLength={80}
      />
      <div>
        <label htmlFor="bio" className="text-sm font-semibold">
          A few lines about you
        </label>
        <textarea
          id="bio"
          name="bio"
          rows={4}
          maxLength={1000}
          defaultValue={profile.bio}
          placeholder="Who you travel with, how you like to live, what you'd look after in someone's home."
          className={cn("mt-1.5 py-3", inputClass, "h-auto")}
        />
      </div>
      <ChipPicker
        label="Languages you speak"
        placeholder="Another language"
        chosen={languages}
        onChange={setLanguages}
        suggestions={LANGUAGES}
      />
    </StepForm>
  );
}
