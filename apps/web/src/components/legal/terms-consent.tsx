"use client";

import { apiErrorSchema } from "@swapyx/validation";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useKnown } from "@/lib/known";

const legalLink = (href: string) =>
  function LegalLink(chunks: ReactNode) {
    return (
      <Link
        href={href}
        target="_blank"
        className="font-medium text-primary hover:underline"
      >
        {chunks}
      </Link>
    );
  };

/**
 * The two tick boxes every member sees before using Swapyx: the Terms as a
 * whole, and separately the standard clauses that Civil Code art. 1203
 * says need express acceptance. Neither is pre-ticked.
 */
export function TermsConsent({
  version,
  next = "/explore",
}: {
  version: string;
  next?: string;
}) {
  const t = useTranslations("consent");
  const errors = useTranslations("errors");
  const known = useKnown();
  const [terms, setTerms] = useState(false);
  const [clauses, setClauses] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setSending(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/me/legal-acceptances", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          version,
          acceptTerms: terms,
          acceptExpressClauses: clauses,
        }),
      });
      if (response.ok) {
        // A full load, so no page drawn before accepting is reused.
        window.location.assign(next);
        return;
      }
      const failure = apiErrorSchema.safeParse(await response.json());
      setError(
        failure.success ? known(failure.data.error.message) : errors("general"),
      );
    } catch {
      setError(errors("connection"));
    }
    setSending(false);
  }

  return (
    <div className="space-y-4">
      <label className="flex items-start gap-3 rounded-xl border bg-card p-4 text-sm has-checked:border-primary">
        <input
          type="checkbox"
          checked={terms}
          onChange={(event) => setTerms(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
        />
        <span>
          {t.rich("terms", {
            terms: legalLink("/legal/terms"),
            privacy: legalLink("/legal/privacy"),
          })}
        </span>
      </label>

      <label className="flex items-start gap-3 rounded-xl border bg-card p-4 text-sm has-checked:border-primary">
        <input
          type="checkbox"
          checked={clauses}
          onChange={(event) => setClauses(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
        />
        <span>
          {t.rich("clauses", {
            read: legalLink("/legal/terms#express-acceptance"),
          })}
        </span>
      </label>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button
        size="lg"
        className="h-12 w-full rounded-xl px-7 text-base font-semibold sm:w-auto"
        disabled={!terms || !clauses || sending}
        onClick={accept}
      >
        {sending ? t("saving") : t("agree")}
      </Button>
    </div>
  );
}
