"use client";

import {
  apiErrorSchema,
  contentReportSchema,
  REPORT_CATEGORIES,
} from "@swapyx/validation";
import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { type SubmitEvent, useState } from "react";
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
import { SiteLink } from "@/i18n/site-link";
import { useKnown } from "@/lib/known";

type Errors = Partial<Record<string, string[]>>;

const textareaClass =
  "min-h-36 w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive";

/** The DSA notice form: what, where, why, who, and good faith. */
export function ReportForm({
  fallbackEmail,
  about,
  reporter,
}: {
  fallbackEmail: string;
  /** Set when they came from a home or a conversation: no link to paste. */
  about?: { url: string; label: string } | null;
  /** Filled in for a signed-in member. */
  reporter?: { name: string; email: string };
}) {
  const t = useTranslations("report");
  const known = useKnown();
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [formError, setFormError] = useState<string | null>(null);

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = {
      category: data.get("category") || undefined,
      targetUrl: about?.url ?? String(data.get("targetUrl") ?? ""),
      explanation: String(data.get("explanation") ?? ""),
      reporterName: String(data.get("reporterName") ?? ""),
      reporterEmail: String(data.get("reporterEmail") ?? ""),
      goodFaith: data.get("goodFaith") === "on",
    };
    const parsed = contentReportSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(z.flattenError(parsed.error).fieldErrors);
      return;
    }
    setErrors({});
    setFormError(null);
    setStatus("sending");
    try {
      const response = await fetch("/api/v1/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (response.ok) {
        setStatus("sent");
        return;
      }
      const failure = apiErrorSchema.safeParse(await response.json());
      setErrors(failure.success ? (failure.data.error.fields ?? {}) : {});
      setFormError(
        failure.success ? known(failure.data.error.message) : t("failed"),
      );
    } catch {
      setFormError(t("notSent", { email: fallbackEmail }));
    }
    setStatus("idle");
  }

  if (status === "sent") {
    return (
      <div
        role="status"
        className="rounded-2xl bg-success-soft p-6 text-success"
      >
        <p className="flex items-center gap-2 font-display text-lg font-semibold">
          <CircleCheck className="size-5" aria-hidden /> {t("received")}
        </p>
        <p className="mt-2 text-foreground">{t("thanks")}</p>
      </div>
    );
  }

  const fieldError = (name: string) =>
    errors[name]?.length ? (
      <FieldError id={`${name}-error`}>{known(errors[name]![0]!)}</FieldError>
    ) : null;
  const invalid = (name: string) => ({
    "aria-invalid": errors[name]?.length ? true : undefined,
    "aria-describedby": errors[name]?.length ? `${name}-error` : undefined,
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup className="gap-6">
        {about && (
          <p className="rounded-xl border bg-card px-4 py-3">
            {t.rich("about", {
              what: about.label,
              strong: (chunks) => <strong>{chunks}</strong>,
            })}{" "}
            <SiteLink
              href="/legal/report"
              className="text-sm font-medium text-primary hover:underline"
            >
              {t("somethingElse")}
            </SiteLink>
          </p>
        )}
        <fieldset>
          <legend className="mb-3 font-medium">{t("category")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {REPORT_CATEGORIES.map((category) => (
              <label
                key={category}
                className="flex cursor-pointer items-start gap-2.5 rounded-xl border bg-card px-3.5 py-3 text-sm has-checked:border-primary has-checked:bg-primary-soft"
              >
                <input
                  type="radio"
                  name="category"
                  value={category}
                  className="mt-0.5 accent-[var(--primary)]"
                />
                {t(`categories.${category}`)}
              </label>
            ))}
          </div>
          {fieldError("category")}
        </fieldset>

        {!about && (
          <Field>
            <FieldLabel htmlFor="targetUrl">{t("link")}</FieldLabel>
            <Input
              id="targetUrl"
              name="targetUrl"
              type="url"
              inputMode="url"
              placeholder="https://swapyx.com/homes/…"
              {...invalid("targetUrl")}
            />
            <FieldDescription>{t("linkHint")}</FieldDescription>
            {fieldError("targetUrl")}
          </Field>
        )}

        <Field>
          <FieldLabel htmlFor="explanation">{t("explanation")}</FieldLabel>
          <textarea
            id="explanation"
            name="explanation"
            className={textareaClass}
            {...invalid("explanation")}
          />
          <FieldDescription>{t("explanationHint")}</FieldDescription>
          {fieldError("explanation")}
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="reporterName">{t("name")}</FieldLabel>
            <Input
              id="reporterName"
              name="reporterName"
              autoComplete="name"
              defaultValue={reporter?.name}
              {...invalid("reporterName")}
            />
            {fieldError("reporterName")}
          </Field>
          <Field>
            <FieldLabel htmlFor="reporterEmail">{t("email")}</FieldLabel>
            <Input
              id="reporterEmail"
              name="reporterEmail"
              type="email"
              autoComplete="email"
              defaultValue={reporter?.email}
              {...invalid("reporterEmail")}
            />
            {fieldError("reporterEmail")}
          </Field>
        </div>

        <div>
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              name="goodFaith"
              className="mt-0.5 size-4 accent-[var(--primary)]"
              {...invalid("goodFaith")}
            />
            {t("goodFaith")}
          </label>
          {fieldError("goodFaith")}
        </div>

        {formError && (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        )}

        <Button type="submit" size="lg" disabled={status === "sending"}>
          {status === "sending" ? t("sending") : t("send")}
        </Button>
      </FieldGroup>
    </form>
  );
}
