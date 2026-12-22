/**
 * What Swapyx sells. Prices live in Stripe, found by lookup key, so a price
 * changes there without a deploy. This file imports nothing, so the browser
 * can use it too.
 */
export const catalog = {
  pro_monthly: { kind: "subscription", points: 0 },
  pro_yearly: { kind: "subscription", points: 0 },
  points_500: { kind: "points", points: 500 },
  points_1200: { kind: "points", points: 1200 },
  points_3000: { kind: "points", points: 3000 },
} as const satisfies Record<
  string,
  { kind: "subscription" | "points"; points: number }
>;

export type CatalogItem = keyof typeof catalog;
export const catalogItems = Object.keys(catalog) as CatalogItem[];

/** The product in Stripe that grants Pro. */
export const PRO_PRODUCT = "swapyx_pro";
export const PRO_TRIAL_DAYS = 30;

/** A final price in cents: VAT, where due, is already inside. */
export type ItemPrice = { priceId: string; amount: number; currency: string };
export type Prices = Record<CatalogItem, ItemPrice>;
