import { exchanges, listings, outboxEvents, subscriptions } from "@swapyx/db";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  FOUNDING_HOMES,
  acceptExchange,
  endingMemberships,
  foundingHomesLeft,
  hasFoundingOffer,
  isAvailable,
  matchHomesToMemberships,
  membershipLevel,
  pauseHome,
  proposeDates,
  publishHome,
  removeHome,
  requestExchange,
  showHomesAgain,
  updateHome,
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

describe("when a membership ends", () => {
  const ended: Subscription = { plan: "pro", status: "canceled" };
  const statusOf = async (id: string) =>
    (await db.select().from(listings).where(eq(listings.id, id)))[0]!.status;
  const setPlan = (userId: string, plan: Subscription) =>
    db.update(subscriptions).set(plan).where(eq(subscriptions.userId, userId));
  const told = async (userId: string) =>
    (await db.select().from(outboxEvents)).filter(
      (e) =>
        e.topic === "membership.homes_hidden" &&
        (e.payload as { userId: string }).userId === userId,
    ).length;

  it("hides public homes once, tells the owner, and shows them again", async () => {
    const owner = await member(ended);
    const [home, second] = [
      await createListing(owner.id),
      await createListing(owner.id),
    ];
    const paused = await createListing(owner.id, { status: "paused" });
    await matchHomesToMemberships(db, true, NOW);
    await matchHomesToMemberships(db, true, NOW);
    expect(await statusOf(home.id)).toBe("paused");
    expect(await statusOf(second.id)).toBe("paused");
    expect(await told(owner.id)).toBe(1);

    expect(await showHomesAgain(db, owner.id, NOW)).toBe(0);
    await setPlan(owner.id, { status: "trialing" });
    expect(await showHomesAgain(db, owner.id, NOW)).toBe(2);
    expect(await statusOf(home.id)).toBe("published");
    // The owner's own pause is theirs to end.
    expect(await statusOf(paused.id)).toBe("paused");
  });

  it("hides only after free months, and never what was not required", async () => {
    const free = await member({ foundingAt: NOW, freeUntil: NOW });
    const running = await member({
      ...ended,
      freeUntil: new Date(NOW.getTime() + 1000),
    });
    const late = await member({ plan: "pro", status: "past_due" });
    const never = await member(null);
    const opened = await member({});
    const homes: { id: string }[] = [];
    for (const { id } of [free, running, late, never, opened]) {
      homes.push(await createListing(id));
    }
    const statuses = () => Promise.all(homes.map(({ id }) => statusOf(id)));
    await matchHomesToMemberships(db, false, NOW);
    expect(await statuses()).toEqual(Array(5).fill("published"));
    await matchHomesToMemberships(db, true, NOW);
    expect(await statuses()).toEqual(["paused", ...Array(4).fill("published")]);
    // Turning the rule off brings everything back.
    await matchHomesToMemberships(db, false, NOW);
    expect(await statuses()).toEqual(Array(5).fill("published"));
  });

  it("brings homes back by the job too", async () => {
    const owner = await member(ended);
    const home = await createListing(owner.id);
    await matchHomesToMemberships(db, true, NOW);
    await setPlan(owner.id, paid);
    await matchHomesToMemberships(db, true, NOW);
    expect(await statusOf(home.id)).toBe("published");
  });

  it("leaves a confirmed stay as agreed", async () => {
    const host = await member(paid);
    const guest = await member(paid, 5000);
    const home = await createListing(host.id);
    const { exchangeId } = await requestExchange(db, {
      kind: "points",
      requesterId: guest.id,
      hostListingId: home.id,
      checkIn: day(30),
      checkOut: day(40),
      message: NOTE,
      now: NOW,
    });
    await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
    await setPlan(host.id, ended);
    await matchHomesToMemberships(db, true, NOW);
    expect(await statusOf(home.id)).toBe("paused");
    const [row] = await db
      .select()
      .from(exchanges)
      .where(eq(exchanges.id, exchangeId));
    expect(row!.status).toBe("confirmed");
    expect(await isAvailable(db, home.id, day(30), day(40))).toBe(false);
  });

  it("keeps a hidden home complete, and lets the owner publish or remove it", async () => {
    const owner = await member(ended);
    const [home, other] = [
      await createListing(owner.id, {
        latitude: 3_871_000,
        longitude: -914_000,
        description: "A quiet flat with a desk by the window. ".repeat(10),
      }),
      await createListing(owner.id),
    ];
    await matchHomesToMemberships(db, true, NOW);
    await expect(
      updateHome(db, {
        ownerId: owner.id,
        listingId: home.id,
        version: 2,
        section: "about",
        values: { title: "Bright flat with a desk", description: "" },
      } as never),
    ).rejects.toMatchObject({ code: "INVALID" });
    await removeHome(db, { ownerId: owner.id, listingId: other.id });
    await publishHome(db, {
      ownerId: owner.id,
      listingId: home.id,
      photosRequired: false,
    });
    await pauseHome(db, { ownerId: owner.id, listingId: home.id });
    await setPlan(owner.id, paid);
    await matchHomesToMemberships(db, true, NOW);
    expect(await statusOf(home.id)).toBe("paused");
  });

  it("knows which memberships end and which renew", async () => {
    const soon = new Date(NOW.getTime() + 5 * 86_400_000);
    const later = new Date(NOW.getTime() + 60 * 86_400_000);
    const cancelled = { ...paid, cancelAtPeriodEnd: true };
    const cases: [Subscription, { free: boolean } | null][] = [
      [{ freeUntil: soon }, { free: true }],
      [{ freeUntil: later }, null],
      [{ freeUntil: NOW }, null],
      [{ ...paid, currentPeriodEnd: soon }, null],
      [{ ...cancelled, currentPeriodEnd: soon }, { free: false }],
      [{ ...paid, freeUntil: soon, currentPeriodEnd: later }, null],
      [{ ...cancelled, freeUntil: soon, currentPeriodEnd: later }, null],
      [{ ...cancelled, freeUntil: later, currentPeriodEnd: soon }, null],
      [{ ...ended, freeUntil: soon, currentPeriodEnd: later }, { free: true }],
      [{ ...ended, currentPeriodEnd: soon }, null],
    ];
    const members: { id: string }[] = [];
    for (const [plan] of cases) members.push(await member(plan));
    const until = new Date(NOW.getTime() + 14 * 86_400_000);
    const ending = await endingMemberships(db, until, NOW);
    for (const [index, [, expected]] of cases.entries()) {
      const found = ending.find((e) => e.userId === members[index]!.id);
      if (expected) {
        expect(found, `case ${index}`).toMatchObject({
          ...expected,
          endsAt: soon,
        });
      } else expect(found, `case ${index}`).toBeUndefined();
    }
  });
});
