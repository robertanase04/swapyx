import { DomainError, quoteBooking } from "@swapyx/core";
import { billingCheckouts, subscriptions, type Database } from "@swapyx/db";
import { and, eq, isNotNull, isNull, type SQL } from "drizzle-orm";
import type Stripe from "stripe";
import {
  POINTS_CURRENCY,
  PRO_TRIAL_DAYS,
  catalogItems,
  type CatalogItem,
  type ItemPrice,
  type Prices,
} from "./catalog";

export type Billing = { db: Database; stripe: Stripe };

/** Reads every price from Stripe; throws if one is missing there. */
export async function loadPrices(stripe: Stripe): Promise<Prices> {
  const { data } = await stripe.prices.list({
    lookup_keys: [...catalogItems],
    active: true,
    limit: catalogItems.length,
  });
  const byKey = new Map(data.map((price) => [price.lookup_key, price]));
  return Object.fromEntries(
    catalogItems.map((item): [CatalogItem, ItemPrice] => {
      const price = byKey.get(item);
      if (!price || price.unit_amount === null) {
        throw new Error(`Stripe has no active price with lookup key ${item}.`);
      }
      return [
        item,
        {
          priceId: price.id,
          amount: price.unit_amount,
          currency: price.currency,
        },
      ];
    }),
  ) as Prices;
}

/** Receipts and renewal notices go to the address on the customer. */
export async function updateCustomerEmail(
  { db, stripe }: Billing,
  member: { id: string; email: string },
): Promise<void> {
  const [row] = await db
    .select({ customerId: subscriptions.stripeCustomerId })
    .from(subscriptions)
    .where(eq(subscriptions.userId, member.id));
  if (!row?.customerId) return;
  await stripe.customers.update(row.customerId, { email: member.email });
}

/** The member's customer in Stripe, created the first time they pay. */
async function ensureCustomer(
  { db, stripe }: Billing,
  member: { id: string; email: string },
): Promise<string> {
  await db
    .insert(subscriptions)
    .values({ userId: member.id })
    .onConflictDoNothing();
  const read = async () => {
    const [row] = await db
      .select({ customerId: subscriptions.stripeCustomerId })
      .from(subscriptions)
      .where(eq(subscriptions.userId, member.id));
    return row?.customerId ?? null;
  };
  const existing = await read();
  if (existing) return existing;

  const customer = await stripe.customers.create(
    { email: member.email, metadata: { userId: member.id } },
    { idempotencyKey: `customer:${member.id}:${member.email}` },
  );
  await db
    .update(subscriptions)
    .set({ stripeCustomerId: customer.id })
    .where(
      and(
        eq(subscriptions.userId, member.id),
        isNull(subscriptions.stripeCustomerId),
      ),
    );
  // Someone may have been faster in another tab: use what was saved.
  return (await read()) ?? customer.id;
}

/** Closes pages left open for the same thing, so nobody pays twice. */
async function closeOpenPages(
  { db, stripe }: Billing,
  userId: string,
  same: SQL,
) {
  const open = await db
    .select({
      id: billingCheckouts.id,
      sessionId: billingCheckouts.stripeSessionId,
    })
    .from(billingCheckouts)
    .where(
      and(
        eq(billingCheckouts.userId, userId),
        eq(billingCheckouts.status, "pending"),
        same,
        isNotNull(billingCheckouts.stripeSessionId),
      ),
    );
  for (const { id, sessionId } of open) {
    const session = await stripe.checkout.sessions.retrieve(sessionId!);
    if (session.status === "complete") {
      throw new DomainError(
        "STATE_CHANGED",
        "Your payment is being confirmed. Reload in a minute.",
      );
    }
    if (session.status === "open") {
      await stripe.checkout.sessions.expire(session.id);
    }
    await db
      .update(billingCheckouts)
      .set({ status: "expired" })
      .where(
        and(
          eq(billingCheckouts.id, id),
          eq(billingCheckouts.status, "pending"),
        ),
      );
  }
}

type Start = {
  member: { id: string; email: string };
  /** Their request for access before the 14 days to withdraw end. */
  immediateAccess: boolean;
  /** Where Stripe sends them after paying, given the checkout's id. */
  successUrl: (checkoutId: string) => string;
  cancelUrl: string;
};

function needAgreement({ immediateAccess }: Start) {
  if (!immediateAccess) {
    throw new DomainError("INVALID", "Tick the box above to continue.");
  }
}

/**
 * Records a purchase and returns the Stripe page to send the member to.
 * Nothing is granted here: that happens once Stripe confirms the payment.
 */
async function openPage(
  { db, stripe }: Billing,
  input: Start,
  customer: string,
  purchase: Omit<
    typeof billingCheckouts.$inferInsert,
    "userId" | "immediateAccessAt"
  >,
  params: (id: string) => Stripe.Checkout.SessionCreateParams,
): Promise<string> {
  const [checkout] = await db
    .insert(billingCheckouts)
    .values({
      ...purchase,
      userId: input.member.id,
      immediateAccessAt: new Date(),
    })
    .returning({ id: billingCheckouts.id });
  const id = checkout!.id;

  const session = await stripe.checkout.sessions.create(
    {
      customer,
      client_reference_id: id,
      // VAT is worked out from the billing address. Until a registration is
      // added in Stripe it is zero; after that it comes out of the price.
      automatic_tax: { enabled: true },
      billing_address_collection: "required",
      customer_update: { address: "auto", name: "auto" },
      ui_mode: "hosted_page",
      origin_context: "web",
      integration_identifier: "hosted_web_0001",
      success_url: input.successUrl(id),
      cancel_url: input.cancelUrl,
      ...params(id),
    },
    { idempotencyKey: `checkout:${id}` },
  );
  await db
    .update(billingCheckouts)
    .set({ stripeSessionId: session.id })
    .where(eq(billingCheckouts.id, id));
  if (!session.url) throw new Error(`Session ${session.id} has no page.`);
  return session.url;
}

/** Starts a subscription. */
export async function startCheckout(
  billing: Billing,
  input: Start & { item: CatalogItem; price: ItemPrice },
): Promise<string> {
  needAgreement(input);
  const { member, item, price } = input;
  const customer = await ensureCustomer(billing, member);
  const [current] = await billing.db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, member.id));
  if (current?.plan === "pro" && current.status !== "canceled") {
    throw new DomainError("STATE_CHANGED", "You already have Pro.");
  }
  await closeOpenPages(billing, member.id, eq(billingCheckouts.points, 0));
  return openPage(
    billing,
    input,
    customer,
    { item, amount: price.amount, currency: price.currency },
    () => ({
      mode: "subscription",
      line_items: [{ price: price.priceId, quantity: 1 }],
      subscription_data: current?.trialUsedAt
        ? undefined
        : { trial_period_days: PRO_TRIAL_DAYS },
    }),
  );
}

/** Stripe's shortest life for a page is 30 minutes. */
const BOOKING_PAGE_SECONDS = 31 * 60;

/**
 * Sells a guest the points missing for a stay the host agreed to. The
 * payment confirms the stay (sync.ts).
 */
export async function startBookingCheckout(
  billing: Billing,
  input: Start & {
    exchangeId: string;
    membershipRequired?: boolean;
    /** The price on their screen, in cents: they pay that or are told. */
    amountShown: number;
  },
): Promise<string> {
  needAgreement(input);
  const { member, exchangeId } = input;
  const quote = await quoteBooking(billing.db, {
    exchangeId,
    memberId: member.id,
    membershipRequired: input.membershipRequired,
  });
  if (quote.amount !== input.amountShown) {
    throw new DomainError(
      "STATE_CHANGED",
      "The price has changed, because your balance or the dates did. Look at the new one first.",
    );
  }
  const customer = await ensureCustomer(billing, member);
  await closeOpenPages(
    billing,
    member.id,
    eq(billingCheckouts.exchangeId, exchangeId),
  );
  return openPage(
    billing,
    input,
    customer,
    {
      item: "booking",
      points: quote.points,
      amount: quote.amount,
      currency: POINTS_CURRENCY,
      exchangeId,
      offerNumber: quote.offerNumber,
      boughtNights: quote.nights,
    },
    (id) => ({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: POINTS_CURRENCY,
            unit_amount: quote.amount,
            tax_behavior: "inclusive",
            product_data: {
              name: `${quote.points.toLocaleString("en")} points for a stay`,
              tax_code: "txcd_10000000",
            },
          },
        },
      ],
      expires_at: Math.floor(Date.now() / 1000) + BOOKING_PAGE_SECONDS,
      // Subscriptions always get an invoice; one-off payments only when
      // asked.
      invoice_creation: { enabled: true },
      payment_intent_data: { metadata: { checkoutId: id } },
    }),
  );
}

/** Stripe's page for cards, invoices and cancelling. */
export async function openPortal(
  { db, stripe }: Billing,
  userId: string,
  returnUrl: string,
): Promise<string> {
  const [row] = await db
    .select({ customerId: subscriptions.stripeCustomerId })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  if (!row?.customerId) {
    throw new DomainError("NOT_FOUND", "You haven't bought anything yet.");
  }
  const session = await stripe.billingPortal.sessions.create({
    customer: row.customerId,
    return_url: returnUrl,
  });
  return session.url;
}
