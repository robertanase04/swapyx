"use client";

import { useId, useState, useTransition } from "react";
import { cn } from "cn";
import {
  buy,
  manageBilling,
  type BillingPage,
  type CatalogItem,
  type GoToStripe,
} from "@/modules/billing";

/** What the member sees when Stripe sends them back after a checkout. */
export function PurchaseNews({
  status,
  paid,
}: {
  status: string | undefined;
  paid: string;
}) {
  const news: Record<string, string> = {
    paid,
    processing:
      "Your bank is still confirming the payment. We'll update this page when it does.",
    failed: "The payment didn't go through. You haven't been charged.",
  };
  return (
    <p
      role="status"
      className="mb-6 rounded-xl bg-primary-soft p-4 text-sm font-medium"
    >
      {news[status ?? ""] ??
        "We're waiting for the payment to be confirmed. Reload in a minute."}
    </p>
  );
}

/** Runs an action that answers with a page at Stripe, and goes there. */
function useStripe() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const go = (action: () => Promise<GoToStripe>) =>
    start(async () => {
      const result = await action().catch(() => null);
      if (result?.ok) {
        setError(null);
        window.location.assign(result.url);
      } else {
        setError(result?.error ?? "Check your connection and try again.");
      }
    });
  return { pending, error, setError, go };
}

function Problem({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-2 text-sm text-destructive">
      {children}
    </p>
  );
}

type Option = {
  item: CatalogItem;
  /** Shown above the button. */
  title: string;
  note: string;
  button: string;
};

/**
 * Things to buy, under one tick box: EU law wants the request for access
 * before the 14 days to withdraw end to be an explicit act.
 */
export function PurchaseOptions({
  options,
  agreement,
}: {
  options: Option[];
  agreement: string;
}) {
  const { pending, error, setError, go } = useStripe();
  const [agreed, setAgreed] = useState(false);
  const boxId = useId();
  return (
    <div>
      <label
        htmlFor={boxId}
        className="mb-4 flex cursor-pointer items-start gap-3 text-sm text-muted-foreground"
      >
        <input
          id={boxId}
          type="checkbox"
          checked={agreed}
          onChange={(event) => {
            setAgreed(event.target.checked);
            setError(null);
          }}
          className="mt-0.5 size-4 shrink-0 accent-primary"
        />
        <span>{agreement}</span>
      </label>
      <ul
        className={cn(
          "grid gap-3",
          options.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2",
        )}
      >
        {options.map((option) => (
          <li
            key={option.item}
            className="flex flex-col rounded-xl border p-4 text-center"
          >
            <p className="font-display text-2xl font-bold tabular-nums">
              {option.title}
            </p>
            <p className="mb-3 text-sm text-muted-foreground">{option.note}</p>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                agreed
                  ? go(() => buy(option.item, agreed))
                  : setError("Tick the box above to continue.")
              }
              className="mt-auto rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
            >
              {option.button}
            </button>
          </li>
        ))}
      </ul>
      <Problem>{error}</Problem>
    </div>
  );
}

export function ManageBilling({
  from,
  children,
}: {
  /** Where Stripe sends the member back. */
  from: BillingPage;
  children: string;
}) {
  const { pending, error, go } = useStripe();
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() => go(() => manageBilling(from))}
        className="rounded-xl border bg-card px-4 py-2 text-sm font-semibold transition hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
      >
        {children}
      </button>
      <Problem>{error}</Problem>
    </div>
  );
}
