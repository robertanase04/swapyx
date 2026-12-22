import { exchanges, subscriptions } from "@swapyx/db";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  FOUNDING_HOMES,
  acceptExchange,
  foundingHomesLeft,
  hasFoundingOffer,
  isAvailable,
  membershipLevel,
  proposeDates,
  publishHome,
  requestExchange,
} from "../src";
import {
  createListing,
  createUser,
  day,
  db,
  NOTE,
  NOW,
  settle,
} from "./helpers";

type Subscription = Partial<typeof subscriptions.$inferInsert>;
const paid: Subscription = { plan: "pro", status: "active" };
const trial: Subscription = { plan: "pro", status: "trialing" };

async function member(plan: Subscription | null, points = 0) {
  const user = await createUser("Member", points);
  if (plan) await db.insert(subscriptions).values({ userId: user.id, ...plan });
  return user;
}

describe("levels", () => {
  it("follow what was paid", async () => {
    const level = async (plan: Subscription | null) =>
      membershipLevel(db, (await member(plan)).id, NOW);
    expect(await level(null)).toBe("none");
    expect(await level({})).toBe("none");
    expect(await level(trial)).toBe("trial");
    expect(await level(paid)).toBe("full");
    expect(await level({ plan: "pro", status: "past_due" })).toBe("trial");
    expect(await level({ plan: "pro", status: "canceled" })).toBe("none");
    expect(await level({ freeUntil: new Date(NOW.getTime() + 1) })).toBe(
      "full",
    );
    expect(await level({ freeUntil: NOW })).toBe("none");
  });
});

describe("publishing", () => {
  beforeEach(async () => {
    await db.update(subscriptions).set({ foundingAt: null, freeUntil: null });
  });
  const draft = (ownerId: string) =>
    createListing(ownerId, {
      status: "draft",
      latitude: 3_871_000,
      longitude: -914_000,
      description: "A quiet flat with a desk by the window. ".repeat(10),
    });
  const publish = (ownerId: string, listingId: string, now?: Date) =>
    publishHome(db, {
      ownerId,
      listingId,
      photosRequired: false,
      membershipRequired: true,
      now,
    });
  const fillPlaces = async (left: number) => {
    const taken = FOUNDING_HOMES - left;
    await db.execute(sql`
      with u as (
        insert into users (id, email) select gen_random_uuid(), 'founder-' || gen_random_uuid() || '@test.swapyx.com'
        from generate_series(1, ${taken}::int) returning id
      )
      insert into subscriptions (user_id, founding_at) select id, now() from u
    `);
  };

  it("gives a first home six months, once per member", async () => {
    const owner = await member(null);
    expect(await hasFoundingOffer(db, owner.id)).toBe(true);
    await publish(owner.id, (await draft(owner.id)).id, NOW);
    const [row] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, owner.id));
    expect(row!.freeUntil?.toISOString()).toBe("2027-07-10T10:00:00.000Z");
    const later = new Date("2027-08-01T00:00:00Z");
    await expect(
      publish(owner.id, (await draft(owner.id)).id, later),
    ).rejects.toMatchObject({ code: "MEMBERSHIP_REQUIRED" });
  });

  it("takes no free place from a member in their trial", async () => {
    const owner = await member(trial);
    const before = await foundingHomesLeft(db);
    await publish(owner.id, (await draft(owner.id)).id);
    expect(await foundingHomesLeft(db)).toBe(before);
  });

  it("gives the last place once, also to several at the same moment", async () => {
    await fillPlaces(1);
    const owners = await Promise.all([1, 2, 3, 4].map(() => member(null)));
    const homes = await Promise.all(owners.map(({ id }) => draft(id)));
    const { ok, codes } = await settle(
      owners.map((owner, i) => publish(owner.id, homes[i]!.id)),
    );
    expect(ok).toHaveLength(1);
    expect(codes).toEqual(Array(3).fill("MEMBERSHIP_REQUIRED"));
    expect(await foundingHomesLeft(db)).toBe(0);
  });
});

describe("asking and confirming", () => {
  const setup = async (guestPlan: Subscription | null, hostPlan = paid) => {
    const guest = await member(guestPlan, 5000);
    const host = await member(hostPlan);
    const home = await createListing(host.id);
    const ask = () =>
      requestExchange(db, {
        kind: "points",
        requesterId: guest.id,
        hostListingId: home.id,
        checkIn: day(30),
        checkOut: day(40),
        message: NOTE,
        membershipRequired: true,
        now: NOW,
      });
    const accept = (exchangeId: string, memberId: string) =>
      acceptExchange(db, {
        exchangeId,
        memberId,
        membershipRequired: true,
        now: NOW,
      });
    return { guest, host, home, ask, accept };
  };

  it("needs a membership to ask", async () => {
    const { ask } = await setup(null);
    await expect(ask()).rejects.toMatchObject({ code: "MEMBERSHIP_REQUIRED" });
  });

  it("confirms at once when both have paid", async () => {
    const { host, ask, accept } = await setup(paid);
    const { exchangeId } = await ask();
    expect(await accept(exchangeId, host.id)).toMatchObject({
      awaitingPayment: false,
    });
  });

  it("keeps the dates for a guest in their trial until they pay", async () => {
    const { guest, host, home, ask, accept } = await setup(trial);
    const { exchangeId } = await ask();
    expect(await accept(exchangeId, host.id)).toMatchObject({
      awaitingPayment: true,
    });
    expect(await isAvailable(db, home.id, day(30), day(40))).toBe(false);
    await expect(accept(exchangeId, guest.id)).rejects.toMatchObject({
      code: "MEMBERSHIP_REQUIRED",
    });
    await db
      .update(subscriptions)
      .set({ status: "active" })
      .where(eq(subscriptions.userId, guest.id));
    await accept(exchangeId, guest.id);
    const [row] = await db
      .select()
      .from(exchanges)
      .where(eq(exchanges.id, exchangeId));
    expect(row!.status).toBe("confirmed");
  });

  it("lets a host in their trial neither accept nor suggest dates", async () => {
    const { host, ask, accept } = await setup(paid, trial);
    const { exchangeId } = await ask();
    await expect(accept(exchangeId, host.id)).rejects.toMatchObject({
      code: "MEMBERSHIP_REQUIRED",
    });
    await expect(
      proposeDates(db, {
        exchangeId,
        memberId: host.id,
        offerNumber: 1,
        checkIn: day(50),
        checkOut: day(60),
        membershipRequired: true,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "MEMBERSHIP_REQUIRED" });
  });
});
