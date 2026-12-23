"use client";

import { homeSectionSchemas, type HomeSection } from "@swapyx/validation";
import { Check, Minus, Plus, type LucideIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { cn } from "cn";
import type { z } from "zod";
import { actionClass } from "@/components/account/ui";
import { useActionFailed } from "@/lib/use-action-failed";
import { useKnown } from "@/lib/known";
import { nextPath, saveSection } from "@/modules/hosting";

export const fieldClass =
  "w-full rounded-xl border border-input bg-card px-3.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

/** What every section form needs to know about the home it edits. */
export type EditedHome = {
  id: string;
  version: number;
  /** A draft walks through the sections; other homes are edited in place. */
  isDraft: boolean;
};

export type FieldErrors = Record<string, string | undefined>;

/** First message per field, by its top-level name. */
export function errorsOf(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    errors[String(issue.path[0] ?? "")] ??= issue.message;
  }
  return errors;
}

/** The values, checks and saving of one section of the editor. */
export function useSection<S extends HomeSection>(
  home: EditedHome,
  section: S,
  initial: z.input<(typeof homeSectionSchemas)[S]>,
) {
  type Values = z.input<(typeof homeSectionSchemas)[S]>;
  const actionFailed = useActionFailed();
  const router = useRouter();
  const [values, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [status, setStatus] = useState<"clean" | "changed" | "saved">("clean");
  const [saving, start] = useTransition();

  // Closing the tab with unsaved text asks first.
  useEffect(() => {
    if (status !== "changed") return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [status]);

  function change(patch: Partial<Values>) {
    setValues((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
    setStatus("changed");
    setFailure(null);
  }

  function save() {
    const parsed = homeSectionSchemas[section].safeParse(values);
    if (!parsed.success) {
      const found = errorsOf(parsed.error);
      setErrors(found);
      const [first] = Object.keys(found);
      document
        .querySelector<HTMLElement>(`[data-field="${first}"]`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    setFailure(null);
    start(async () => {
      const result = await saveSection({
        listingId: home.id,
        version: home.version,
        section,
        values,
      }).catch(actionFailed);
      if (!result.ok) {
        setFailure(result.error);
        return;
      }
      setStatus("saved");
      if (home.isDraft) router.push(nextPath(home.id, section));
    });
  }

  return { values, change, errors, failure, status, saving, save };
}

/** The form around a section, with its save bar. */
export function SectionForm({
  home,
  form,
  children,
}: {
  home: EditedHome;
  form: Pick<
    ReturnType<typeof useSection>,
    "failure" | "status" | "saving" | "save" | "errors"
  >;
  children: React.ReactNode;
}) {
  const t = useTranslations("editor");
  const controls = useTranslations("controls");
  const wrong = Object.values(form.errors).some(Boolean);
  return (
    <form
      noValidate
      data-unsaved={form.status === "changed" || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        form.save();
      }}
      className="space-y-4"
    >
      {children}
      <SaveBar>
        <p className="min-w-0 flex-1 text-sm" aria-live="polite">
          {form.failure ? (
            <span role="alert" className="text-destructive">
              {form.failure}
            </span>
          ) : wrong ? (
            <span className="text-destructive">{t("checkRed")}</span>
          ) : form.status === "saved" && !home.isDraft ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-success">
              <Check className="size-4" aria-hidden /> {t("saved")}
            </span>
          ) : form.status === "changed" ? (
            <span className="text-muted-foreground">{t("notSaved")}</span>
          ) : null}
        </p>
        <button
          type="submit"
          disabled={form.saving || (!home.isDraft && form.status !== "changed")}
          className={actionClass("primary", "h-11 px-5")}
        >
          {form.saving
            ? controls("saving")
            : t(home.isDraft ? "saveContinue" : "saveChanges")}
        </button>
      </SaveBar>
    </form>
  );
}

/** Stays in reach at the bottom; above the tab bar on phones. */
export function SaveBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-4 rounded-2xl bg-card/95 p-3 pl-5 shadow-lift ring-1 ring-border/60 backdrop-blur md:bottom-4">
      {children}
    </div>
  );
}

/** In the member's language: the checks that write these are English. */
export function FieldError({ children }: { children?: string }) {
  const known = useKnown();
  if (!children) return null;
  return (
    <p role="alert" className="mt-1.5 text-sm text-destructive">
      {known(children)}
    </p>
  );
}

/** A labelled text box; `multiline` for a paragraph. */
export function TextField({
  name,
  label,
  optional,
  hint,
  error,
  value,
  onChange,
  max,
  min,
  multiline,
  ...props
}: {
  name: string;
  label: string;
  optional?: boolean;
  hint?: React.ReactNode;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  max?: number;
  /** Shows how much is still needed before publishing. */
  min?: number;
  multiline?: boolean;
  placeholder?: string;
  autoComplete?: string;
  autoFocus?: boolean;
}) {
  const t = useTranslations("editor");
  const id = useId();
  const length = value.trim().length;
  const shared = {
    ...props,
    id,
    value,
    maxLength: max,
    "aria-invalid": Boolean(error),
    "aria-describedby": `${id}-hint`,
  };
  return (
    <div data-field={name}>
      <label htmlFor={id} className="font-medium">
        {label}
        {optional && (
          <span className="font-normal text-muted-foreground">
            {" "}
            {t("optionalNote")}
          </span>
        )}
      </label>
      {multiline ? (
        <textarea
          {...shared}
          rows={7}
          onChange={(event) => onChange(event.target.value)}
          className={cn(fieldClass, "mt-1.5 resize-y py-3 leading-relaxed")}
        />
      ) : (
        <input
          {...shared}
          onChange={(event) => onChange(event.target.value)}
          className={cn(fieldClass, "mt-1.5 h-12")}
        />
      )}
      <FieldError>{error}</FieldError>
      <div
        id={`${id}-hint`}
        className="mt-1.5 flex justify-between gap-4 text-xs text-muted-foreground"
      >
        <span>{hint}</span>
        {max && (
          <span className="shrink-0 tabular-nums">
            {min && length < min
              ? t("moreToGo", { count: min - length })
              : `${value.length} / ${max}`}
          </span>
        )}
      </div>
    </div>
  );
}

/** A number with minus and plus, big enough for a thumb. */
export function Stepper({
  name,
  label,
  hint,
  value,
  onChange,
  min,
  max,
  zero,
  error,
}: {
  name: string;
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  /** What 0 is called, such as "Studio". */
  zero?: string;
  error?: string;
}) {
  const t = useTranslations("editor");
  const format = useFormatter();
  const button =
    "flex size-10 items-center justify-center rounded-full border bg-card transition hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-35";
  return (
    <div
      data-field={name}
      role="group"
      aria-label={label}
      className="flex items-center justify-between gap-4 border-t py-3.5 first:border-t-0 first:pt-0 last:pb-0"
    >
      <div>
        <p className="font-medium">{label}</p>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        <FieldError>{error}</FieldError>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={t("fewer", { label })}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className={button}
        >
          <Minus className="size-4" aria-hidden />
        </button>
        <output className="min-w-10 text-center font-display text-lg font-semibold tabular-nums">
          {value === 0 && zero ? zero : format.number(value)}
        </output>
        <button
          type="button"
          aria-label={t("more", { label })}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className={button}
        >
          <Plus className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** A large radio button or checkbox with an icon and a line of help. */
export function ChoiceCard({
  type,
  name,
  icon: Icon,
  label,
  hint,
  checked,
  onChange,
}: {
  type: "radio" | "checkbox";
  name: string;
  icon: LucideIcon;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={cn(
        "relative flex cursor-pointer gap-3 rounded-2xl p-4 ring-1 transition has-focus-visible:ring-3 has-focus-visible:ring-ring/50 sm:flex-col",
        checked
          ? "bg-primary-soft/60 ring-2 ring-primary"
          : "bg-card ring-border hover:ring-input",
      )}
    >
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="sr-only"
      />
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors",
          checked ? "bg-primary text-white" : "bg-secondary text-ink",
        )}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && (
          <span className="mt-0.5 block text-sm text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
      {checked && (
        <Check
          className="absolute top-4 right-4 size-5 text-primary"
          aria-hidden
        />
      )}
    </label>
  );
}

/** Words to switch on and off, such as amenities. */
export function ChipPicker<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: readonly T[];
  onChange: (value: T[]) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = value.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(
                on
                  ? value.filter((item) => item !== option.value)
                  : [...value, option.value],
              )
            }
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              on
                ? "border-primary bg-primary text-white"
                : "bg-card hover:bg-secondary",
            )}
          >
            {on && <Check className="size-4" aria-hidden />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
