"use client";

import {
  apiErrorSchema,
  type StayLength,
  waitlistSignupSchema,
} from "@swapyx/validation";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const homeOptions = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "Not right now" },
];

const stayOptions: { value: StayLength; label: string }[] = [
  { value: "under_2_weeks", label: "Under 2 weeks" },
  { value: "2_to_4_weeks", label: "2–4 weeks" },
  { value: "1_to_3_months", label: "1–3 months" },
  { value: "over_3_months", label: "Over 3 months" },
];

/** In page order, with the element to focus when the field has an error. */
const focusTargets = {
  name: "name",
  email: "email",
  hasHome: "hasHome-yes",
  homeLocation: "homeLocation",
  cityWishlist: "cityWishlist",
  stayLength: "stayLength-under_2_weeks",
} as const;

type FieldName = keyof typeof focusTargets;
type FieldErrors = Partial<Record<string, string[]>>;

const GENERIC_ERROR =
  "We couldn’t save your signup. Check your connection and try again.";

function readForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const text = (name: FieldName) => String(data.get(name) ?? "");
  const hasHome = data.get("hasHome");

  return {
    name: text("name"),
    email: text("email"),
    hasHome: hasHome === null ? undefined : hasHome === "yes",
    homeLocation: text("homeLocation"),
    cityWishlist: text("cityWishlist")
      .split(",")
      .map((city) => city.trim())
      .filter(Boolean),
    stayLength: data.get("stayLength") ?? undefined,
  };
}

export function WaitlistForm() {
  const [hasHome, setHasHome] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "joined">("idle");
  const formRef = useRef<HTMLFormElement>(null);
  const joinedRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const first = (Object.keys(focusTargets) as FieldName[]).find(
      (name) => errors[name]?.length,
    );
    if (first) {
      formRef.current
        ?.querySelector<HTMLElement>(`#${focusTargets[first]}`)
        ?.focus();
    }
  }, [errors]);

  useEffect(() => {
    if (status === "joined") joinedRef.current?.focus();
  }, [status]);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const parsed = waitlistSignupSchema.safeParse(
      readForm(event.currentTarget),
    );
    if (!parsed.success) {
      setErrors(z.flattenError(parsed.error).fieldErrors);
      return;
    }

    setErrors({});
    setStatus("sending");
    try {
      const response = await fetch("/api/v1/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (response.ok) {
        setStatus("joined");
        return;
      }
      const failure = apiErrorSchema.safeParse(await response.json());
      if (failure.success) {
        setErrors(failure.data.error.fields ?? {});
        setFormError(failure.data.error.message);
      } else {
        setFormError(GENERIC_ERROR);
      }
    } catch {
      setFormError(GENERIC_ERROR);
    }
    setStatus("idle");
  }

  if (status === "joined") {
    return (
      <div className="py-6">
        <h3
          ref={joinedRef}
          tabIndex={-1}
          className="text-3xl font-bold tracking-tight outline-none"
        >
          You’re on the list
        </h3>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          We’ll email you when the beta opens. Know someone with a home in one
          of your cities? Send them this page.
        </p>
      </div>
    );
  }

  const fieldError = (name: FieldName) =>
    errors[name]?.length ? (
      <FieldError id={`${name}-error`}>{errors[name][0]}</FieldError>
    ) : null;

  const errorProps = (name: FieldName, descriptionId?: string) => ({
    "aria-invalid": errors[name]?.length ? true : undefined,
    "aria-describedby":
      [errors[name]?.length && `${name}-error`, descriptionId]
        .filter(Boolean)
        .join(" ") || undefined,
  });

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate>
      <FieldGroup className="gap-6">
        <Field>
          <FieldLabel htmlFor="name">Name</FieldLabel>
          <Input
            id="name"
            name="name"
            autoComplete="name"
            className="h-11 md:text-base"
            {...errorProps("name")}
          />
          {fieldError("name")}
        </Field>

        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            className="h-11 md:text-base"
            {...errorProps("email")}
          />
          {fieldError("email")}
        </Field>

        <Field>
          <FieldLabel id="hasHome-label" asChild>
            <span>Do you have a home you could offer?</span>
          </FieldLabel>
          <RadioGroup
            name="hasHome"
            value={hasHome}
            onValueChange={setHasHome}
            aria-labelledby="hasHome-label"
            className="flex flex-wrap gap-x-8 gap-y-3"
            {...errorProps("hasHome")}
          >
            {homeOptions.map(({ value, label }) => (
              <RadioOption
                key={value}
                id={`hasHome-${value}`}
                value={value}
                label={label}
              />
            ))}
          </RadioGroup>
          {fieldError("hasHome")}
        </Field>

        {hasHome === "yes" && (
          <Field>
            <FieldLabel htmlFor="homeLocation">Where is it?</FieldLabel>
            <Input
              id="homeLocation"
              name="homeLocation"
              placeholder="Cluj-Napoca, Romania"
              className="h-11 md:text-base"
              {...errorProps("homeLocation", "homeLocation-hint")}
            />
            <FieldDescription id="homeLocation-hint">
              City and country only, no street address.
            </FieldDescription>
            {fieldError("homeLocation")}
          </Field>
        )}

        <Field>
          <FieldLabel htmlFor="cityWishlist">
            Which cities would you stay in?
          </FieldLabel>
          <Input
            id="cityWishlist"
            name="cityWishlist"
            placeholder="Lisbon, Barcelona, Berlin"
            className="h-11 md:text-base"
            {...errorProps("cityWishlist", "cityWishlist-hint")}
          />
          <FieldDescription id="cityWishlist-hint">
            Separate cities with commas.
          </FieldDescription>
          {fieldError("cityWishlist")}
        </Field>

        <Field>
          <FieldLabel id="stayLength-label" asChild>
            <span>How long do you usually stay?</span>
          </FieldLabel>
          <RadioGroup
            name="stayLength"
            aria-labelledby="stayLength-label"
            className="grid-cols-2 gap-y-3"
            {...errorProps("stayLength")}
          >
            {stayOptions.map(({ value, label }) => (
              <RadioOption
                key={value}
                id={`stayLength-${value}`}
                value={value}
                label={label}
              />
            ))}
          </RadioGroup>
          {fieldError("stayLength")}
        </Field>

        <div>
          {formError && <FieldError className="mb-3">{formError}</FieldError>}
          <Button
            type="submit"
            disabled={status === "sending"}
            className="h-12 w-full text-base"
          >
            {status === "sending" ? "Joining…" : "Join the waitlist"}
          </Button>
          <p className="mt-3 text-sm text-muted-foreground">
            We’ll use your answers to plan the launch and email you about
            Swapyx. Nothing else.
          </p>
        </div>
      </FieldGroup>
    </form>
  );
}

function RadioOption({
  id,
  value,
  label,
}: {
  id: string;
  value: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <RadioGroupItem id={id} value={value} />
      <label htmlFor={id} className="cursor-pointer py-1">
        {label}
      </label>
    </div>
  );
}
