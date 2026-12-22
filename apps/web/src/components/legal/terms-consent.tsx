"use client";

import { apiErrorSchema } from "@swapyx/validation";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";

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
        failure.success ? failure.data.error.message : "Something went wrong.",
      );
    } catch {
      setError("Check your connection and try again.");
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
          I accept the{" "}
          <Link
            href="/legal/terms"
            target="_blank"
            className="font-medium text-primary hover:underline"
          >
            Terms of Service
          </Link>
          , including the Community Guidelines, Cancellation Policy and Points
          Terms, and I have read the{" "}
          <Link
            href="/legal/privacy"
            target="_blank"
            className="font-medium text-primary hover:underline"
          >
            Privacy Policy
          </Link>
          . I am 18 or older.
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
          I expressly accept these clauses of the Terms, as article 1203 of the
          Romanian Civil Code requires: the limits of Swapyx&apos;s liability
          (sections 3, 8, 13, 20); suspension and closing of accounts,
          cancelling swaps, holding or removing points (9, 16, 17, 22); expiry
          and correction of points (9); changes to the Platform and the Terms
          (19, 23); my obligation to compensate Swapyx (21); applicable law and
          courts (24).{" "}
          <Link
            href="/legal/terms#express-acceptance"
            target="_blank"
            className="font-medium text-primary hover:underline"
          >
            Read them
          </Link>
          .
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
        {sending ? "Saving…" : "Agree and continue"}
      </Button>
    </div>
  );
}
