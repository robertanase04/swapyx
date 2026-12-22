"use client";

import { actionFailed } from "@/lib/action-failed";
import { useId, useState, useTransition } from "react";
import { cn } from "cn";
import {
  buy,
  formatPrice,
  manageBilling,
  payFirst,
  payForStay,
  POINTS_CURRENCY,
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
      const result = await action().catch(actionFailed);
      if (result.ok) {
        setError(null);
        window.location.assign(result.url);
      } else {
        setError(result.error);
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

function Agreement({
  agreed,
  onChange,
  className,
  children,
}: {
  agreed: boolean;
  onChange: (agreed: boolean) => void;
  className?: string;
  children: string;
}) {
  const boxId = useId();
  return (
    <label
      htmlFor={boxId}
      className={cn(
        "flex cursor-pointer items-start gap-3 text-sm text-muted-foreground",
        className,
      )}
    >
      <input
        id={boxId}
        type="checkbox"
        checked={agreed}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-primary"
      />
      <span>{children}</span>
    </label>
  );
}

/** Buys the points missing for one stay, which confirms it. */
export function PayForStay({
  exchangeId,
  amount,
}: {
  exchangeId: string;
  /** Cents. */
  amount: number;
}) {
  const { pending, error, setError, go } = useStripe();
  const [agreed, setAgreed] = useState(false);
  return (
    <div className="mt-2">
      <Agreement
        agreed={agreed}
        onChange={(value) => {
          setAgreed(value);
          setError(null);
        }}
      >
        Add the points right away and confirm the stay. If it is cancelled
        before check-in I get this money back; after check-in I can&apos;t.
      </Agreement>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          agreed
            ? go(() => payForStay(exchangeId, amount, agreed))
            : setError("Tick the box above to continue.")
        }
        className="mt-3 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
      >
        Pay {formatPrice(amount, POINTS_CURRENCY)} and confirm
      </button>
      <Problem>{error}</Problem>
    </div>
  );
}

/** Ends the trial with the first payment, from the card saved for it. */
export function PayFirst({
  amount,
  currency,
  yearly,
}: {
  /** Cents. */
  amount: number;
  currency: string;
  yearly: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await payFirst(amount).catch(() => null);
            setError(
              result?.ok
                ? null
                : (result?.error ?? "Check your connection and try again."),
            );
          })
        }
        className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
      >
        {pending ? "Paying…" : `Pay ${formatPrice(amount, currency)} now`}
      </button>
      <p className="mt-2 text-sm text-muted-foreground">
        We charge the card you saved. Your trial ends today, and your{" "}
        {yearly ? "year" : "month"} starts.
      </p>
      <Problem>{error}</Problem>
    </div>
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
  return (
    <div>
      <Agreement
        agreed={agreed}
        onChange={(value) => {
          setAgreed(value);
          setError(null);
        }}
        className="mb-4"
      >
        {agreement}
      </Agreement>
      <ul className={cn("grid gap-3", "sm:grid-cols-2")}>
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
