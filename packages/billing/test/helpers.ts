import { grantPoints } from "@swapyx/core";
import { schema, userProfiles, users } from "@swapyx/db";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { afterAll, inject } from "vitest";
import {
  PRO_PRODUCT,
  handleStripeEvent,
  startCheckout,
  type Billing,
  type CatalogItem,
} from "../src";

const pool = new Pool({ connectionString: inject("databaseUrl"), max: 20 });
export const db = drizzle(pool, { schema });
afterAll(() => pool.end());

type Fake = Record<string, unknown> & { id: string };

/** Stripe's side of the story: tests change these objects, then send events. */
export class FakeStripe {
  sessions = new Map<string, Fake>();
  subscriptions = new Map<string, Fake>();
  charges = new Map<string, Fake>();
  disputes = new Map<string, Fake>();
  customers = new Map<string, Fake>();
  invoices = new Map<string, Fake>();
  invoicePayments: { invoice: string; payment_intent: string }[] = [];
  created: Stripe.Checkout.SessionCreateParams[] = [];
  /** Runs before a session is returned, such as to deliver a webhook early. */
  onSessionCreated: ((session: Fake) => Promise<void>) | null = null;

  private get(map: Map<string, Fake>, id: string) {
    const found = map.get(id);
    if (!found) throw new Error(`No such object ${id}`);
    // A copy, as from the network: later changes don't reach the reader.
    return structuredClone(found);
  }

  client = {
    customers: {
      create: async (
        _: unknown,
        { idempotencyKey }: { idempotencyKey: string },
      ) => {
        const known = this.customers.get(idempotencyKey);
        if (known) return known;
        const customer = { id: `cus_${randomUUID()}` };
        this.customers.set(idempotencyKey, customer);
        return customer;
      },
    },
    checkout: {
      sessions: {
        create: async (params: Stripe.Checkout.SessionCreateParams) => {
          this.created.push(params);
          const id = `cs_${randomUUID()}`;
          const session = {
            id,
            url: `https://checkout.stripe.com/${id}`,
            status: "open",
            payment_status: "unpaid",
            client_reference_id: params.client_reference_id,
            customer: params.customer,
            currency: "eur",
            amount_total: 1900,
            payment_intent: null,
            subscription: null,
          };
          this.sessions.set(id, session);
          await this.onSessionCreated?.(session);
          return session;
        },
        retrieve: async (id: string) => this.get(this.sessions, id),
        expire: async (id: string) => {
          this.sessions.get(id)!.status = "expired";
        },
      },
    },
    subscriptions: {
      retrieve: async (id: string) => this.get(this.subscriptions, id),
    },
    invoices: { retrieve: async (id: string) => this.get(this.invoices, id) },
    invoicePayments: {
      list: async ({ payment }: { payment: { payment_intent: string } }) => ({
        data: this.invoicePayments.filter(
          (p) => p.payment_intent === payment.payment_intent,
        ),
      }),
    },
    charges: { retrieve: async (id: string) => this.get(this.charges, id) },
    disputes: {
      list: async ({ charge }: { charge: string }) => ({
        data: [...this.disputes.values()].filter((d) => d.charge === charge),
      }),
    },
    billingPortal: {
      sessions: {
        create: async ({ customer }: { customer: string }) => ({
          url: `https://billing.stripe.com/${customer}`,
        }),
      },
    },
  };

  get billing(): Billing {
    return { db, stripe: this.client as unknown as Stripe };
  }

  send(type: string, object: Fake, id = `evt_${randomUUID()}`) {
    return handleStripeEvent(this.billing, {
      id,
      type,
      data: { object: structuredClone(object) },
    } as unknown as Stripe.Event);
  }

  /** The member opens Stripe's page for an item. */
  async open(member: { id: string; email: string }, item: CatalogItem) {
    await startCheckout(this.billing, {
      member,
      item,
      price: { priceId: `price_${item}`, amount: 1900, currency: "eur" },
      immediateAccess: true,
      successUrl: (id) => `https://swapyx.test/back?checkout=${id}`,
      cancelUrl: "https://swapyx.test/account/wallet",
    });
    return [...this.sessions.values()].at(-1)!;
  }

  /** The member pays on that page; the money arrives. */
  pay(session: Fake) {
    const charge = {
      id: `ch_${randomUUID()}`,
      amount: 1900,
      amount_refunded: 0,
      payment_intent: {
        id: `pi_${randomUUID()}`,
        metadata: { checkoutId: session.client_reference_id },
      },
    };
    this.charges.set(charge.id, charge);
    Object.assign(session, {
      status: "complete",
      payment_status: "paid",
      payment_intent: charge.payment_intent.id,
    });
    return charge;
  }

  /** An invoice of a subscription is paid; 0 is a trial's. */
  async payInvoice(subscription: Fake, amount: number) {
    const invoice = {
      id: `in_${randomUUID()}`,
      status: "paid",
      amount_paid: amount,
      customer: subscription.customer,
      parent: { subscription_details: { subscription: subscription.id } },
    };
    this.invoices.set(invoice.id, invoice);
    const charge = {
      id: `ch_${randomUUID()}`,
      amount,
      amount_refunded: 0,
      refunded: false,
      payment_intent: { id: `pi_${randomUUID()}`, metadata: {} },
    };
    this.charges.set(charge.id, charge);
    this.invoicePayments.push({
      invoice: invoice.id,
      payment_intent: charge.payment_intent.id,
    });
    await this.send("invoice.paid", invoice);
    return { invoice, charge };
  }

  subscribe(session: Fake, overrides: Record<string, unknown> = {}) {
    const subscription = {
      id: `sub_${randomUUID()}`,
      customer: session.customer,
      status: "trialing",
      trial_start: 1_800_000_000,
      cancel_at: null,
      cancel_at_period_end: false,
      items: {
        data: [
          {
            price: { product: PRO_PRODUCT },
            current_period_end: 1_802_592_000,
          },
        ],
      },
      ...overrides,
    };
    this.subscriptions.set(subscription.id, subscription);
    Object.assign(session, {
      status: "complete",
      payment_status: "no_payment_required",
      subscription: subscription.id,
    });
    return subscription;
  }
}

export async function createMember(points = 0) {
  const [user] = await db
    .insert(users)
    .values({ email: `${randomUUID()}@test.swapyx.com`, emailVerified: true })
    .returning();
  await db
    .insert(userProfiles)
    .values({ userId: user!.id, displayName: "Member" });
  if (points > 0) {
    await grantPoints(db, {
      userId: user!.id,
      kind: "welcome_bonus",
      amount: points,
      description: "Welcome",
      idempotencyKey: `welcome:${user!.id}`,
    });
  }
  return user!;
}
