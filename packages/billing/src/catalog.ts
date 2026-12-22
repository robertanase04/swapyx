/**
 * What Swapyx sells by name. Prices live in Stripe, found by lookup key, so
 * a price changes there without a deploy. Points have no entry: they are
 * sold only for a stay, at a price worked out in @swapyx/validation. This
 * file imports nothing, so the browser can use it too.
 */
export const catalogItems = ["pro_monthly", "pro_yearly"] as const;
export type CatalogItem = (typeof catalogItems)[number];

/** The product in Stripe that grants Pro. */
export const PRO_PRODUCT = "swapyx_pro";
export const PRO_TRIAL_DAYS = 30;

/** Points and what they cost are in euros everywhere. */
export const POINTS_CURRENCY = "eur";

/** A final price in cents: VAT, where due, is already inside. */
export type ItemPrice = { priceId: string; amount: number; currency: string };
export type Prices = Record<CatalogItem, ItemPrice>;
