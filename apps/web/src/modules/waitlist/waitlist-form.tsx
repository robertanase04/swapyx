"use client";

import {
  apiErrorSchema,
  MAX_WISHLIST_CITIES,
  type StayLength,
  waitlistSignupSchema,
} from "@swapyx/validation";
import Link from "next/link";
import {
  type ReactNode,
  type SubmitEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { CITIES, localTime } from "./cities";
import { CityWindow } from "./city-window";
import { ShareSwapyx } from "./share";
import { SwapSentence } from "./swap-sentence";

const homeOptions = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "Not right now" },
] as const;

const stayOptions: { value: StayLength; label: string }[] = [
  { value: "under_2_weeks", label: "Under 2 weeks" },
  { value: "2_to_4_weeks", label: "2–4 weeks" },
  { value: "1_to_3_months", label: "1–3 months" },
  { value: "over_3_months", label: "Over 3 months" },
];

/** In page order, with the element to focus when the field has an error. */
const focusTargets = {
  cityWishlist: "otherCities",
  stayLength: "stayLength-under_2_weeks",
  hasHome: "hasHome-yes",
  homeLocation: "homeLocation",
  name: "name",
  email: "email",
} as const;

type FieldName = keyof typeof focusTargets;
type FieldErrors = Partial<Record<string, string[]>>;

const GENERIC_ERROR =
  "We couldn’t save your signup. Check your connection and try again.";

function subscribeToMinutes(onChange: () => void) {
  const timer = setInterval(onChange, 5_000);
  return () => clearInterval(timer);
}

/** Minutes since the epoch, or null while the page is still server HTML. */
function useCurrentMinute() {
  return useSyncExternalStore(
    subscribeToMinutes,
    () => Math.floor(Date.now() / 60_000),
    () => null,
  );
}

function mergeCities(picked: readonly string[], typed: string) {
  const seen = new Set<string>();
  return [...picked, ...typed.split(",").map((city) => city.trim())].filter(
    (city) => {
      const key = city.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    },
  );
}

export function WaitlistForm({ children }: { children: ReactNode }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [otherCities, setOtherCities] = useState("");
  const [stayLength, setStayLength] = useState<StayLength>();
  const [hasHome, setHasHome] = useState<"yes" | "no">();
  const [homeLocation, setHomeLocation] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "joined">("idle");
  const formRef = useRef<HTMLFormElement>(null);
  const joinedRef = useRef<HTMLHeadingElement>(null);
  const minute = useCurrentMinute();

  const cities = mergeCities(picked, otherCities);
  const isFull = cities.length >= MAX_WISHLIST_CITIES;
  const isJoined = status === "joined";

  /** Focuses the first problem, in page order. */
  function showErrors(fields: FieldErrors) {
    setErrors(fields);
    const first = (Object.keys(focusTargets) as FieldName[]).find(
      (field) => fields[field]?.length,
    );
    if (first) {
      formRef.current
        ?.querySelector<HTMLElement>(`#${focusTargets[first]}`)
        ?.focus();
    }
  }

  useEffect(() => {
    if (isJoined) joinedRef.current?.focus();
  }, [isJoined]);

  /** Stores an answer and drops the error that asked for it. */
  function answer<Value>(field: FieldName, set: (value: Value) => void) {
    return (value: Value) => {
      set(value);
      if (errors[field]) setErrors({ ...errors, [field]: undefined });
    };
  }

  function toggleCity(city: string) {
    if (errors.cityWishlist) setErrors({ ...errors, cityWishlist: undefined });
    setPicked((current) =>
      current.includes(city)
        ? current.filter((other) => other !== city)
        : [...current, city],
    );
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const parsed = waitlistSignupSchema.safeParse({
      name,
      email,
      hasHome: hasHome && hasHome === "yes",
      homeLocation,
      cityWishlist: cities,
      stayLength,
    });
    if (!parsed.success) {
      showErrors(z.flattenError(parsed.error).fieldErrors);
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
        showErrors(failure.data.error.fields ?? {});
        setFormError(failure.data.error.message);
      } else {
        setFormError(GENERIC_ERROR);
      }
    } catch {
      setFormError(GENERIC_ERROR);
    }
    setStatus("idle");
  }

  const fieldError = (field: FieldName) =>
    errors[field]?.length ? (
      <FieldError id={`${field}-error`}>{errors[field][0]}</FieldError>
    ) : null;

  const errorProps = (field: FieldName, descriptionId?: string) => ({
    "aria-invalid": errors[field]?.length ? true : undefined,
    "aria-describedby":
      [errors[field]?.length && `${field}-error`, descriptionId]
        .filter(Boolean)
        .join(" ") || undefined,
  });

  const sentence = (
    <SwapSentence
      home={hasHome === "no" ? null : homeLocation}
      cities={cities}
      stay={stayOptions.find(({ value }) => value === stayLength)?.label}
    />
  );

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      className="grid items-start gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14"
    >
      <div>
        {children}
        <fieldset disabled={isJoined} className="mt-8">
          <legend className="sr-only">Cities you’d like to stay in</legend>
          <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-5 sm:gap-y-6">
            {CITIES.map((city) => {
              const isPicked = picked.includes(city.name);
              const now =
                minute === null
                  ? null
                  : localTime(new Date(minute * 60_000), city.timeZone);
              return (
                <label
                  key={city.name}
                  className="group relative cursor-pointer has-disabled:cursor-default"
                >
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={isPicked}
                    disabled={isFull && !isPicked}
                    onChange={() => toggleCity(city.name)}
                    aria-label={city.name}
                  />
                  <div className="rounded-lg outline-offset-4 outline-white transition-transform duration-200 group-hover:-translate-y-1 group-has-checked:-translate-y-1 group-has-focus-visible:outline-3 group-has-disabled:translate-y-0 motion-reduce:transition-none group-has-checked:[&_.city-window]:border-accent">
                    <CityWindow city={city} phase={now?.phase ?? "day"} />
                    {/* The sill */}
                    <div className="-mx-1 h-1.5 rounded-sm bg-white transition-colors group-has-checked:bg-accent" />
                  </div>
                  {isPicked && (
                    <span className="absolute -top-2 -right-1.5 grid size-7 place-items-center rounded-full bg-accent text-accent-foreground">
                      <svg viewBox="0 0 16 16" aria-hidden className="size-4">
                        <path
                          d="M3.5 8.5l3 3 6-7"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                  )}
                  <p className="mt-2 leading-tight font-semibold">
                    {city.name}
                  </p>
                  <p className="min-h-5 text-sm text-white/80 tabular-nums">
                    {now?.label}
                  </p>
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      <div className="rounded-2xl bg-card p-5 text-card-foreground sm:p-8 lg:sticky lg:top-6">
        {isJoined ? (
          <>
            <h3
              ref={joinedRef}
              tabIndex={-1}
              className="text-3xl font-bold tracking-tight outline-none"
            >
              You’re on the list, {name.trim()}
            </h3>
            <div className="mt-5">{sentence}</div>
            <p className="mt-5 leading-relaxed text-muted-foreground">
              We’ll email you when Swapyx opens. Know someone with a home in one
              of your cities? Send them this page, because a swap needs two.
            </p>
            <ShareSwapyx />
          </>
        ) : (
          <>
            {sentence}
            <div className="mt-6 flex flex-col gap-6">
              <Field>
                <FieldLabel htmlFor="otherCities">
                  Somewhere else in mind?
                </FieldLabel>
                <Input
                  id="otherCities"
                  value={otherCities}
                  onChange={(event) =>
                    answer("cityWishlist", setOtherCities)(event.target.value)
                  }
                  placeholder="Porto, Medellín"
                  className="h-11 md:text-base"
                  {...errorProps("cityWishlist", "otherCities-hint")}
                />
                <FieldDescription id="otherCities-hint">
                  {isFull
                    ? `That’s ${MAX_WISHLIST_CITIES} cities, the most you can add.`
                    : "Any city works. Separate them with commas."}
                </FieldDescription>
                {fieldError("cityWishlist")}
              </Field>

              <ChoiceGroup
                name="stayLength"
                legend="How long do you usually stay?"
                options={stayOptions}
                value={stayLength}
                onChange={answer("stayLength", setStayLength)}
                className="grid-cols-2"
                error={fieldError("stayLength")}
                inputProps={errorProps("stayLength")}
              />

              <ChoiceGroup
                name="hasHome"
                legend="Do you have a home you could offer?"
                options={homeOptions}
                value={hasHome}
                onChange={answer("hasHome", setHasHome)}
                className="grid-cols-2"
                error={fieldError("hasHome")}
                inputProps={errorProps("hasHome")}
              />

              {hasHome === "yes" && (
                <Field>
                  <FieldLabel htmlFor="homeLocation">Where is it?</FieldLabel>
                  <Input
                    id="homeLocation"
                    value={homeLocation}
                    onChange={(event) =>
                      answer(
                        "homeLocation",
                        setHomeLocation,
                      )(event.target.value)
                    }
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

              <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
                <Field>
                  <FieldLabel htmlFor="name">Name</FieldLabel>
                  <Input
                    id="name"
                    value={name}
                    onChange={(event) =>
                      answer("name", setName)(event.target.value)
                    }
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
                    type="email"
                    value={email}
                    onChange={(event) =>
                      answer("email", setEmail)(event.target.value)
                    }
                    autoComplete="email"
                    className="h-11 md:text-base"
                    {...errorProps("email")}
                  />
                  {fieldError("email")}
                </Field>
              </div>

              <div>
                {formError && (
                  <FieldError className="mb-3">{formError}</FieldError>
                )}
                <Button
                  type="submit"
                  disabled={status === "sending"}
                  className="h-12 w-full text-base"
                >
                  {status === "sending" ? "Joining…" : "Join the waitlist"}
                </Button>
                <p className="mt-3 text-sm text-muted-foreground">
                  We’ll use your answers to plan the launch and email you about
                  Swapyx. Nothing else. You can leave the list at any time. See
                  our{" "}
                  <Link
                    href="/legal/privacy"
                    className="font-medium text-primary underline-offset-2 hover:underline"
                  >
                    Privacy Policy
                  </Link>
                  .
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </form>
  );
}

function ChoiceGroup<Value extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  className,
  error,
  inputProps,
}: {
  name: string;
  legend: string;
  options: readonly { value: Value; label: string }[];
  value: Value | undefined;
  onChange: (value: Value) => void;
  className: string;
  error: ReactNode;
  inputProps: { "aria-invalid"?: boolean; "aria-describedby"?: string };
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className={`grid gap-2 ${className}`}>
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-input px-3 py-2 text-center leading-tight transition-colors hover:bg-secondary has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-aria-invalid:border-destructive"
          >
            <input
              type="radio"
              id={`${name}-${option.value}`}
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
              {...inputProps}
            />
            {option.label}
          </label>
        ))}
      </div>
      {error && <div className="mt-2">{error}</div>}
    </fieldset>
  );
}
