import { DomainError } from "@swapyx/core";
import { billingCheckouts, subscriptions, type Database } from "@swapyx/db";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type Stripe from "stripe";
import {
  PRO_TRIAL_DAYS,
  catalog,
  catalogItems,
  type CatalogItem,
  type ItemPrice,
  type Prices,
} from "./catalog";

export type Billing = { db: Database; stripe: Stripe };

/** Reads every price from Stripe; throws if one is missing there. */
export async function loadPrices(stripe: Stripe): Promise<Prices> {
  const { data } = await stripe.prices.list({
    lookup_keys: catalogItems,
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

/** Closes subscription pages left open, so nobody subscribes twice. */
async function closeOpenSubscriptionPages(
  { db, stripe }: Billing,
  userId: string,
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
        eq(billingCheckouts.points, 0),
        isNotNull(billingCheckouts.stripeSessionId),
      ),
    );
  for (const { id, sessionId } of open) {
    const session = await stripe.checkout.sessions.retrieve(sessionId!);
    if (session.status === "complete") {
      throw new DomainError(
        "STATE_CHANGED",
        "Your subscription is being set up. Reload in a minute.",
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

/**
 * Starts a purchase and returns the Stripe page to send the member to.
 * Nothing is granted here: that happens once Stripe confirms the payment.
 */
export async function startCheckout(
  billing: Billing,
  input: {
    member: { id: string; email: string };
    item: CatalogItem;
    price: ItemPrice;
    /** Their request for access before the 14 days to withdraw end. */
    immediateAccess: boolean;
    /** Where Stripe sends them after paying, given the checkout's id. */
    successUrl: (checkoutId: string) => string;
    cancelUrl: string;
  },
): Promise<string> {
  const { db, stripe } = billing;
  const { member, item, price } = input;
  const { kind, points } = catalog[item];
  if (!input.immediateAccess) {
    throw new DomainError("INVALID", "Tick the box above to continue.");
  }

  const customer = await ensureCustomer(billing, member);
  let trial = false;
  if (kind === "subscription") {
    const [current] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, member.id));
    if (current?.plan === "pro" && current.status !== "canceled") {
      throw new DomainError("STATE_CHANGED", "You already have Pro.");
    }
    await closeOpenSubscriptionPages(billing, member.id);
    trial = !current?.trialUsedAt;
  }

  const [checkout] = await db
    .insert(billingCheckouts)
    .values({
      userId: member.id,
      item,
      points,
      amount: price.amount,
      currency: price.currency,
      immediateAccessAt: new Date(),
    })
    .returning({ id: billingCheckouts.id });
  const id = checkout!.id;

  const session = await stripe.checkout.sessions.create(
    {
      customer,
      client_reference_id: id,
      line_items: [{ price: price.priceId, quantity: 1 }],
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
      ...(kind === "subscription"
        ? {
            mode: "subscription",
            subscription_data: trial
              ? { trial_period_days: PRO_TRIAL_DAYS }
              : undefined,
          }
        : {
            mode: "payment",
            // Subscriptions always get an invoice; one-off payments only
            // when asked.
            invoice_creation: { enabled: true },
            payment_intent_data: { metadata: { checkoutId: id } },
          }),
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
