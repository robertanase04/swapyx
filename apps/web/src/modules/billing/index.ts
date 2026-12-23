import type { ActionResult } from "@/lib/action-result";

export * from "./actions";
export {
  POINTS_CURRENCY,
  PRO_TRIAL_DAYS,
  type CatalogItem,
} from "@swapyx/billing/catalog";

/** On success, the page at Stripe to go to. */
export type GoToStripe =
  { ok: true; url: string } | Extract<ActionResult, { ok: false }>;

/** The account pages that send members to Stripe and get them back. */
export type BillingPage = "wallet" | "membership";

/** "€19" or "€19.50", for an amount in cents. */
export function formatPrice(
  amount: number,
  currency: string,
  locale: string,
): string {
  return new Intl.NumberFormat(locale === "en" ? "en-IE" : locale, {
    style: "currency",
    currency,
    trailingZeroDisplay: "stripIfInteger",
  }).format(amount / 100);
}
