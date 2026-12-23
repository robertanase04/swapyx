import {
  homeCheckPhotos,
  homeChecks,
  listings,
  outboxEvents,
  users,
} from "@swapyx/db";
import { and, desc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  adjustPoints,
  auditPoints,
  closeAccount,
  decideHomeCheck,
  decideReport,
  findMembers,
  getBalance,
  getHomeCheck,
  getMemberDetail,
  getReport,
  homeCheckPhoto,
  metresBetween,
  openCase,
  ownHomeCheck,
  publishHome,
  revokeHomeCheck,
  siteNumbers,
  startHomeCheck,
  submitHomeCheck,
  updateHome,
  waitingHomeChecks,
  withdrawHomeCheck,
} from "../src";
import { createListing, createUser, db, NOW, settle } from "./helpers";

type User = Awaited<ReturnType<typeof createUser>>;
type Home = Awaited<ReturnType<typeof createListing>>;

const PLACE = { latitude: 38.71, longitude: -9.13 };
const photos = { inside: Buffer.from("inside"), door: Buffer.from("door") };
const WHY = "We can't read the code in the second photo.";

let staff: User;
let owner: User;
let home: Home;

const newHome = (ownerId = owner.id, more = {}) =>
  createListing(ownerId, {
    latitude: 3871000,
    longitude: -913000,
    description:
      "A quiet flat with a desk by the window, near the river. ".repeat(3),
    publishedAt: NOW,
    ...more,
  });

beforeEach(async () => {
  staff = await createUser("Team");
  await db.update(users).set({ isStaff: true }).where(eq(users.id, staff.id));
  owner = await createUser("Ana");
  home = await newHome();
});

const start = (listingId = home.id, now = NOW) =>
  startHomeCheck(db, { ownerId: owner.id, listingId, now });
const submit = (listingId = home.id, now = NOW) =>
  submitHomeCheck(db, {
    ownerId: owner.id,
    listingId,
    photos,
    position: { ...PLACE, latitude: 38.7105 },
    now,
  });
const latest = async (listingId = home.id) =>
  (
    await db
      .select()
      .from(homeChecks)
      .where(eq(homeChecks.listingId, listingId))
      .orderBy(desc(homeChecks.createdAt), desc(homeChecks.id))
  )[0]!;
const sent = async (listingId = home.id) => {
  await start(listingId);
  await submit(listingId);
  return (await latest(listingId)).id;
};
const decide = (checkId: string, passed = true, staffId = staff.id) =>
  decideHomeCheck(db, { checkId, staffId, passed, reason: WHY, now: NOW });
const photosOf = async (checkId: string) =>
  (
    await db
      .select()
      .from(homeCheckPhotos)
      .where(eq(homeCheckPhotos.checkId, checkId))
  ).length;
const row = async (listingId = home.id) =>
  (await db.select().from(listings).where(eq(listings.id, listingId)))[0]!;
const points = async (userId = owner.id) =>
  (await getBalance(db, userId)).available;
const bonusTold = async (checkId: string) =>
  (
    await db
      .select()
      .from(outboxEvents)
      .where(
        and(
          eq(outboxEvents.topic, "home_check.decided"),
          sql`payload->>'checkId' = ${checkId}`,
        ),
      )
  )[0]?.payload.bonus;

describe("the owner's side", () => {
  it("keeps one code for a week, then gives a new one", async () => {
    const code = await start();
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    expect(await start()).toBe(code);
    const later = new Date(NOW.getTime() + 8 * 86_400_000);
    await expect(submit(home.id, later)).rejects.toMatchObject({
      code: "STATE_CHANGED",
    });
    expect((await ownHomeCheck(db, home.id, later)).state).toBe("none");
    expect(await start(home.id, later)).not.toBe(code);
  });

  it("stores the photos and only the distance", async () => {
    const checkId = await sent();
    const check = await latest();
    expect(check.status).toBe("submitted");
    expect(check.distanceM).toBeGreaterThan(50);
    expect(check.distanceM).toBeLessThan(60);
    const detail = (await getHomeCheck(db, checkId))!;
    expect(detail.photos.map((photo) => photo.kind)).toEqual([
      "inside",
      "door",
    ]);
    expect(
      await homeCheckPhoto(db, {
        photoId: detail.photos[1]!.id,
        staffId: staff.id,
      }),
    ).toEqual(photos.door);
    await expect(
      homeCheckPhoto(db, { photoId: detail.photos[1]!.id, staffId: owner.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(submit()).rejects.toMatchObject({ code: "STATE_CHANGED" });
  });

  it("is only for the owner", async () => {
    const other = await createUser("Vlad");
    await expect(
      startHomeCheck(db, { ownerId: other.id, listingId: home.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lets two taps at once send one check", async () => {
    await start();
    const { ok } = await settle([submit(), submit(), submit()]);
    expect(ok).toHaveLength(1);
  });

  it("deletes the photos when withdrawn or when the account closes", async () => {
    const first = await sent();
    await withdrawHomeCheck(db, { ownerId: owner.id, listingId: home.id });
    expect(await photosOf(first)).toBe(0);
    const second = await sent();
    await closeAccount(db, { userId: owner.id, now: NOW });
    expect(await photosOf(second)).toBe(0);
    expect((await latest()).status).toBe("ended");
  });
});

describe("deciding", () => {
  it("verifies a public home, deletes the photos and gives the bonus once", async () => {
    const checkId = await sent();
    expect((await waitingHomeChecks(db)).some((c) => c.id === checkId)).toBe(
      true,
    );
    const { ok } = await settle([decide(checkId), decide(checkId)]);
    expect(ok).toHaveLength(1);
    expect((await row()).verifiedAt).toEqual(NOW);
    expect(await photosOf(checkId)).toBe(0);
    expect(await points()).toBe(500);
    expect(await bonusTold(checkId)).toBe("given");

    const second = await newHome();
    const next = await sent(second.id);
    await decide(next);
    expect(await points()).toBe(500);
    expect(await bonusTold(next)).toBeNull();
    expect(await auditPoints(db)).toEqual([]);
  });

  it("waits with the bonus until a draft is public", async () => {
    const draft = await newHome(owner.id, {
      status: "draft",
      publishedAt: null,
    });
    const checkId = await sent(draft.id);
    await decide(checkId);
    expect(await points()).toBe(0);
    expect(await bonusTold(checkId)).toBe("when_public");
    await publishHome(db, {
      ownerId: owner.id,
      listingId: draft.id,
      photosRequired: false,
      now: NOW,
    });
    expect(await points()).toBe(500);
  });

  it("says why not, and lets the owner try again", async () => {
    const checkId = await sent();
    await expect(
      decideHomeCheck(db, { checkId, staffId: staff.id, passed: false }),
    ).rejects.toMatchObject({ code: "INVALID" });
    await decide(checkId, false);
    expect(await ownHomeCheck(db, home.id)).toMatchObject({
      state: "rejected",
      reason: WHY,
      bonusLeft: true,
    });
    expect(await photosOf(checkId)).toBe(0);
    expect(await points()).toBe(0);
    await decide(await sent());
    expect((await ownHomeCheck(db, home.id)).state).toBe("verified");
  });

  it("is only for the team", async () => {
    const checkId = await sent();
    await expect(decide(checkId, true, owner.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("shows a verified home at the same place", async () => {
    await decide(await sent());
    const twin = await newHome();
    const detail = await getHomeCheck(db, await sent(twin.id));
    expect(detail!.nearby.map((one) => one.id)).toContain(home.id);
  });

  it("can be taken back", async () => {
    await decide(await sent());
    await revokeHomeCheck(db, {
      listingId: home.id,
      staffId: staff.id,
      reason: "Two members say the home isn't there.",
    });
    expect((await row()).verifiedAt).toBeNull();
    expect((await ownHomeCheck(db, home.id)).state).toBe("revoked");
  });
});

describe("when the home changes", () => {
  const place = {
    city: "Lisbon",
    countryCode: "PT",
    neighborhood: null,
    pin: PLACE,
    streetAddress: "Rua das Flores 12, 2E",
  };
  const save = async (values: Partial<typeof place>) =>
    updateHome(db, {
      ownerId: owner.id,
      listingId: home.id,
      version: (await row()).version,
      section: "place",
      values: { ...place, ...values },
    });

  it("keeps the verification for small corrections", async () => {
    await decide(await sent());
    await save({
      streetAddress: "rua das flores 12 2E",
      pin: { ...PLACE, latitude: 38.711 },
    });
    expect((await row()).verifiedAt).not.toBeNull();
  });

  it("ends it when the home moves", async () => {
    await decide(await sent());
    await save({ streetAddress: "Rua Augusta 3" });
    expect((await row()).verifiedAt).toBeNull();
    expect((await ownHomeCheck(db, home.id)).state).toBe("none");

    const checkId = await sent();
    await save({
      streetAddress: "Rua Augusta 3",
      pin: { ...PLACE, latitude: 38.72 },
    });
    expect(await photosOf(checkId)).toBe(0);
  });
});

it("measures distances", () => {
  const cluj = { latitude: 46.7712, longitude: 23.6236 };
  const bucharest = { latitude: 44.4268, longitude: 26.1025 };
  expect(metresBetween(cluj, cluj)).toBe(0);
  expect(metresBetween(cluj, bucharest) / 1000).toBeCloseTo(324, -1);
});

describe("the team's view of members", () => {
  it("finds members by name without accents, and by e-mail", async () => {
    const name = `Ștefan ${randomUUID().slice(0, 8)}`;
    const member = await createUser(name);
    const byName = await findMembers(db, name.replace("Ș", "s"));
    expect(byName.map((m) => m.id)).toEqual([member.id]);
    const byEmail = await findMembers(db, member.email.toUpperCase());
    expect(byEmail.map((m) => m.id)).toEqual([member.id]);
    expect(await findMembers(db, "100%_nobody")).toEqual([]);
  });

  it("gives and takes points once, with a reason", async () => {
    const adjust = (amount: number, requestId: string, staffId = staff.id) =>
      adjustPoints(db, {
        staffId,
        memberId: owner.id,
        amount,
        reason: "Sorry for the mistake",
        requestId,
      });
    const once = randomUUID();
    await Promise.all([adjust(300, once), adjust(300, once)]);
    expect(await points()).toBe(300);
    await adjust(-100, randomUUID());
    expect(await points()).toBe(200);
    await expect(adjust(-300, randomUUID())).rejects.toMatchObject({
      code: "INSUFFICIENT_POINTS",
    });
    await expect(adjust(1_000_000, randomUUID())).rejects.toMatchObject({
      code: "INVALID",
    });
    await expect(adjust(10, randomUUID(), owner.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const detail = await getMemberDetail(db, owner.id);
    expect(detail).toMatchObject({
      name: "Ana",
      points: { available: 200, held: 0 },
      homes: [{ id: home.id }],
    });
    expect(detail!.ledger).toHaveLength(2);
    expect(await auditPoints(db)).toEqual([]);
  });

  it("opens a case that is decided like any report", async () => {
    const other = await createUser("Vlad");
    const input = {
      staffId: staff.id,
      memberId: owner.id,
      listingId: home.id,
      category: "fake_listing" as const,
      explanation: "The photos come from a hotel's website.",
      targetUrl: `https://swapyx.com/homes/${home.id}`,
    };
    await expect(
      openCase(db, { ...input, memberId: other.id }),
    ).rejects.toMatchObject({ code: "INVALID" });
    const reportId = await openCase(db, input);
    expect((await getReport(db, reportId))!.member!.id).toBe(owner.id);
    await decideReport(db, {
      reportId,
      staffId: staff.id,
      measure: "home_hidden",
      decision: "Your photos show a hotel, not your home.",
      ground: "Community Guidelines, Be honest",
    });
    expect((await row()).status).toBe("paused");
    const checkId = await sent();
    await expect(decide(checkId)).rejects.toMatchObject({ code: "INVALID" });
  });

  it("counts the site", async () => {
    await decide(await sent());
    const numbers = await siteNumbers(db, NOW);
    expect(numbers.verifiedHomes).toBeGreaterThan(0);
    expect(numbers.publicHomes).toBeGreaterThanOrEqual(numbers.verifiedHomes);
    expect(numbers.members).toBeGreaterThan(0);
  });
});
