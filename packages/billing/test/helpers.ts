import {
  acceptExchange,
  grantPoints,
  requestExchange,
  toDateString,
} from "@swapyx/core";
import {
  billingCheckouts,
  listings,
  schema,
  userProfiles,
  users,
} from "@swapyx/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import StripeLib from "stripe";
import { afterAll, inject } from "vitest";
import {
  PRO_PRODUCT,
  handleStripeEvent,
  startBookingCheckout,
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
  /** Payment intents whose money went back, by idempotency key. */
  refunds = new Map<string, string>();
  /** What part of them went back, in cents; undefined is all of it. */
  refundAmounts = new Map<string, number | undefined>();
  refundsFail = false;
  cardDeclined = false;
  /** Changes to subscriptions fail. */
  down = false;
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
      del: async (id: string) => {
        if (this.down) throw new Error("Stripe is down");
        for (const [key, customer] of this.customers) {
          if (customer.id === id) return void this.customers.delete(key);
        }
        throw new StripeLib.errors.StripeInvalidRequestError({
          type: "invalid_request_error",
          code: "resource_missing",
          message: "No such customer",
        } as never);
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
            amount_total:
              params.line_items?.[0]?.price_data?.unit_amount ?? 1900,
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
      cancel: async (id: string) => {
        if (this.down) throw new Error("Stripe is down");
        const subscription = this.subscriptions.get(id)!;
        if (subscription.status === "canceled") throw new Error("Already");
        subscription.status = "canceled";
      },
      update: async (
        id: string,
        { cancel_at_period_end, trial_end }: Stripe.SubscriptionUpdateParams,
      ) => {
        if (this.down) throw new Error("Stripe is down");
        if (!trial_end) {
          Object.assign(this.subscriptions.get(id)!, { cancel_at_period_end });
          return;
        }
        if (this.cardDeclined) {
          throw new StripeLib.errors.StripeCardError({
            type: "card_error",
            message: "Declined",
          } as never);
        }
        this.subscriptions.get(id)!.status = "active";
      },
    },
    invoices: {
      retrieve: async (id: string) => this.get(this.invoices, id),
      list: async ({ subscription }: { subscription: string }) => {
        if (this.down) throw new Error("Stripe is down");
        return {
          data: [...this.invoices.values()]
            .filter((invoice) => invoice.subscription === subscription)
            .reverse(),
        };
      },
    },
    invoicePayments: {
      list: async ({
        payment,
        invoice,
      }: {
        payment?: { payment_intent: string };
        invoice?: string;
      }) => ({
        data: this.invoicePayments
          .filter(
            (p) =>
              p.payment_intent === payment?.payment_intent ||
              p.invoice === invoice,
          )
          .map((p) => ({
            invoice: p.invoice,
            payment: { payment_intent: p.payment_intent },
          })),
      }),
    },
    charges: { retrieve: async (id: string) => this.get(this.charges, id) },
    disputes: {
      list: async ({ charge }: { charge: string }) => ({
        data: [...this.disputes.values()].filter((d) => d.charge === charge),
      }),
    },
    refunds: {
      create: async (
        { payment_intent, amount }: { payment_intent: string; amount?: number },
        { idempotencyKey }: { idempotencyKey: string },
      ) => {
        if (this.refundsFail) throw new Error("Stripe is down");
        this.refunds.set(idempotencyKey, payment_intent);
        this.refundAmounts.set(idempotencyKey, amount);
      },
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

  /** A pack of 500 points for 19 euros, from when those were sold. */
  async openPack(member: { id: string }) {
    const [row] = await db
      .insert(billingCheckouts)
      .values({
        userId: member.id,
        item: "points_500",
        points: 500,
        amount: 1900,
        currency: "eur",
        immediateAccessAt: new Date(),
      })
      .returning();
    const session = await this.client.checkout.sessions.create({
      client_reference_id: row!.id,
    });
    await db
      .update(billingCheckouts)
      .set({ stripeSessionId: session.id })
      .where(eq(billingCheckouts.id, row!.id));
    return this.sessions.get(session.id)!;
  }

  /** The guest opens the page for the points missing for a stay. */
  async openBooking(
    member: { id: string; email: string },
    exchangeId: string,
    amountShown: number,
  ) {
    await startBookingCheckout(this.billing, {
      member,
      exchangeId,
      amountShown,
      immediateAccess: true,
      successUrl: (id) => `https://swapyx.test/swaps?checkout=${id}`,
      cancelUrl: "https://swapyx.test/swaps",
    });
    return [...this.sessions.values()].at(-1)!;
  }

  /** The member pays on that page; the money arrives. */
  pay(session: Fake) {
    const charge = {
      id: `ch_${randomUUID()}`,
      amount: session.amount_total as number,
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
  async payInvoice(subscription: Fake, amount: number, paidAt = new Date()) {
    const paid = Math.floor(paidAt.getTime() / 1000);
    const invoice = {
      id: `in_${randomUUID()}`,
      status: "paid",
      amount_paid: amount,
      customer: subscription.customer,
      subscription: subscription.id,
      created: paid,
      status_transitions: { paid_at: paid },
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
            price: { product: PRO_PRODUCT, unit_amount: 900, currency: "eur" },
            current_period_start: 1_800_000_000,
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

/** A date `days` from now, as YYYY-MM-DD. */
export const day = (days: number) =>
  toDateString(new Date(Date.now() + days * 86_400_000));

export async function createHome(pointsPerNight = 500) {
  const host = await createMember();
  const [home] = await db
    .insert(listings)
    .values({
      ownerId: host.id,
      status: "published",
      title: "Bright flat with a desk",
      homeType: "apartment",
      city: "Lisbon",
      countryCode: "PT",
      timeZone: "Europe/Lisbon",
      bedrooms: 2,
      sleeps: 3,
      pointsPerNight,
      minNights: 1,
      maxNights: 180,
    })
    .returning();
  return { host, home: home! };
}

/** A request for `nights` at 500 points each; the host has said yes. */
export async function awaitingPayment(balance = 0, nights = 10, start = 30) {
  const guest = await createMember(balance);
  const { host, home } = await createHome();
  const { exchangeId } = await requestExchange(db, {
    kind: "points",
    requesterId: guest.id,
    hostListingId: home.id,
    checkIn: day(start),
    checkOut: day(start + nights),
    message: "Hi! I would love to stay for a while.",
    mayBuyPoints: true,
  });
  await acceptExchange(db, {
    exchangeId,
    memberId: host.id,
    mayBuyPoints: true,
  });
  return { guest, host, home, exchangeId };
}
