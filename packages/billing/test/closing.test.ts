import {
  closeAccount,
  eraseClosedAccounts,
  matchHomesToMemberships,
  reopenAccount,
} from "@swapyx/core";
import { listings, subscriptions, users } from "@swapyx/db";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { deleteCustomer, stopClosedSubscriptions } from "../src";
import { FakeStripe, createHome, createMember, db } from "./helpers";

let stripe: FakeStripe;
beforeEach(() => {
  stripe = new FakeStripe();
});

/** A member with a plan that Stripe has told us about. */
async function subscriber(
  overrides: Record<string, unknown> = {},
  member?: { id: string; email: string },
) {
  const user = member ?? (await createMember());
  const session = await stripe.open(user, "pro_monthly");
  const subscription = stripe.subscribe(session, overrides);
  await stripe.send("checkout.session.completed", session);
  return { user, subscription };
}

const planOf = async (userId: string) =>
  (
    await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
  )[0]!;

describe("closing an account", () => {
  it("stops the renewal, and coming back doesn't start it again", async () => {
    const { user, subscription } = await subscriber();
    expect(await stopClosedSubscriptions(stripe.billing, user.id)).toBe(0);
    await closeAccount(db, { userId: user.id });
    expect(await stopClosedSubscriptions(stripe.billing, user.id)).toBe(1);
    expect(subscription).toMatchObject({
      status: "trialing",
      cancel_at_period_end: true,
    });
    expect((await planOf(user.id)).cancelAtPeriodEnd).toBe(true);
    // Nothing left to do for the job.
    expect(await stopClosedSubscriptions(stripe.billing, user.id)).toBe(0);
    await reopenAccount(db, { userId: user.id });
    expect((await planOf(user.id)).cancelAtPeriodEnd).toBe(true);
  });

  it("stops the renewal of a suspended member, and no more than that", async () => {
    const { user, subscription } = await subscriber({ status: "active" });
    await db
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.id, user.id));
    expect(await stopClosedSubscriptions(stripe.billing, user.id)).toBe(1);
    expect(subscription).toMatchObject({
      status: "active",
      cancel_at_period_end: true,
    });
    expect(await stopClosedSubscriptions(stripe.billing, user.id)).toBe(0);
  });

  it("cancels it when the time to come back is over", async () => {
    const { user, subscription } = await subscriber({ status: "active" });
    await closeAccount(db, { userId: user.id });
    await stopClosedSubscriptions(stripe.billing, user.id);
    await db
      .update(users)
      .set({ deleteAfter: new Date(Date.now() - 1000) })
      .where(eq(users.id, user.id));
    expect(await stopClosedSubscriptions(stripe.billing)).toBe(1);
    expect(subscription.status).toBe("canceled");
    expect((await planOf(user.id)).status).toBe("canceled");
  });

  it("cancels at once when Stripe is still trying the card", async () => {
    const { user, subscription } = await subscriber({ status: "past_due" });
    await closeAccount(db, { userId: user.id });
    expect(await stopClosedSubscriptions(stripe.billing, user.id)).toBe(1);
    expect(subscription.status).toBe("canceled");
  });

  it("tries again after Stripe was down, and accepts one that has ended", async () => {
    const { user, subscription } = await subscriber({ status: "active" });
    await closeAccount(db, { userId: user.id });
    stripe.down = true;
    expect(await stopClosedSubscriptions(stripe.billing, user.id)).toBe(0);
    expect((await planOf(user.id)).cancelAtPeriodEnd).toBe(false);
    stripe.down = false;
    subscription.status = "canceled";
    await stopClosedSubscriptions(stripe.billing, user.id);
    expect((await planOf(user.id)).status).toBe("canceled");
  });
});

describe("erasing a closed account", () => {
  it("waits for the cancellation, then deletes the customer", async () => {
    const { user } = await subscriber({ status: "active" });
    await closeAccount(db, { userId: user.id });
    await db
      .update(users)
      .set({ deleteAfter: new Date(Date.now() - 1000) })
      .where(eq(users.id, user.id));
    // Not by their number: other tests leave closed accounts behind.
    const erase = async () => {
      await eraseClosedAccounts(db, {
        eraseElsewhere: async ({ stripeCustomerId }) => {
          if (stripeCustomerId) {
            await deleteCustomer(stripe.billing.stripe, stripeCustomerId);
          }
        },
      });
      return (await planOf(user.id))?.status;
    };
    expect(await erase()).toBe("active");
    await stopClosedSubscriptions(stripe.billing);
    stripe.down = true;
    expect(await erase()).toBe("canceled");
    stripe.down = false;
    expect(await erase()).toBeUndefined();
    expect(stripe.customers.size).toBe(0);
  });

  it("accepts a customer that is already gone", async () => {
    await deleteCustomer(stripe.billing.stripe, "cus_gone");
  });
});

describe("a new membership", () => {
  it("shows the homes hidden when the last one ended", async () => {
    const { host, home } = await createHome();
    const { subscription } = await subscriber({ status: "active" }, host);
    subscription.status = "canceled";
    await stripe.send("customer.subscription.deleted", subscription);
    await matchHomesToMemberships(db, true);
    const status = async () =>
      (await db.select().from(listings).where(eq(listings.id, home.id)))[0]!
        .status;
    expect(await status()).toBe("paused");
    await subscriber({ status: "active" }, host);
    expect(await status()).toBe("published");
  });
});
