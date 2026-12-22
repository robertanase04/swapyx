import { calendarEntries, listings } from "@swapyx/db";
import {
  AMENITIES,
  homeAboutSchema,
  homeComfortsSchema,
  homeTermsSchema,
  NIGHT_POINTS_MAX,
  nightPoints,
  PHOTOS_MAX,
  PHOTOS_MIN,
} from "@swapyx/validation";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  acceptExchange,
  addPhoto,
  createHome,
  getOwnHome,
  homeCalendar,
  HOMES_MAX,
  isAvailable,
  orderPhotos,
  pauseHome,
  publishBlockers,
  publishHome,
  recordWifiTest,
  removeHome,
  repriceHomes,
  removePhoto,
  requestExchange,
  setClosedDates,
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

const START = {
  homeType: "apartment",
  bedrooms: 2,
  sleeps: 4,
  city: "Lisbon",
  countryCode: "PT",
  timeZone: "Europe/Lisbon",
} as const;
const ABOUT = {
  homeType: "apartment",
  bedrooms: 2,
  sleeps: 4,
  beds: 2,
  sizeM2: 70,
  title: "Quiet flat above the river",
  description:
    "Two bedrooms, morning light in the kitchen and a long table by the window. The tram stops at the corner.",
} as const;
const PLACE = {
  city: "Lisbon",
  countryCode: "PT",
  pin: { latitude: 38.7139, longitude: -9.1334 },
  neighborhood: "Alfama",
  streetAddress: "Rua das Flores 12",
};

const load = async (ownerId: string, listingId: string) =>
  (await getOwnHome(db, { ownerId, listingId }))!;

async function draft(ready = false) {
  const owner = await createUser("Owner");
  const id = await createHome(db, { ...START, ownerId: owner.id });
  if (ready) {
    const base = { ownerId: owner.id, listingId: id };
    await updateHome(db, {
      ...base,
      version: 1,
      section: "about",
      values: ABOUT,
    });
    await updateHome(db, {
      ...base,
      version: 2,
      section: "place",
      values: PLACE,
    });
  }
  return { ownerId: owner.id, listingId: id };
}

let photoNumber = 0;
const photo = () => {
  const name = ++photoNumber;
  return {
    largeUrl: `l${name}`,
    cardUrl: `c${name}`,
    width: 2000,
    height: 1500,
  };
};

describe("writing a home", () => {
  it("starts as a draft that lists what is missing", async () => {
    const own = await draft();
    const { home, photos } = await load(own.ownerId, own.listingId);
    expect(home).toMatchObject({ status: "draft", latitude: null });
    expect(
      publishBlockers(home, photos.length, { photosRequired: true }).map(
        (b) => b.id,
      ),
    ).toEqual(["title", "description", "pin", "address", "photos"]);
    await expect(
      publishHome(db, { ...own, photosRequired: false }),
    ).rejects.toMatchObject({ code: "INVALID" });
  });

  it("is invisible to anyone but the owner", async () => {
    const own = await draft(true);
    const other = await createUser("Other");
    const theirs = { ...own, ownerId: other.id };
    expect(await getOwnHome(db, theirs)).toBeNull();
    const { ok, codes } = await settle<unknown>([
      updateHome(db, {
        ...theirs,
        version: 3,
        section: "about",
        values: ABOUT,
      }),
      publishHome(db, { ...theirs, photosRequired: false }),
      removeHome(db, theirs),
      addPhoto(db, { ...theirs, ...photo() }),
      recordWifiTest(db, { ...theirs, mbps: 100 }),
      homeCalendar(db, { ...theirs, from: day(0), to: day(9) }),
      setClosedDates(db, {
        ...theirs,
        checkIn: day(1),
        checkOut: day(2),
        closed: true,
        now: NOW,
      }),
    ]);
    expect(ok).toEqual([]);
    expect(new Set(codes)).toEqual(new Set(["NOT_FOUND"]));
  });

  it("lets one of two simultaneous edits win", async () => {
    const own = await draft();
    const edit = (title: string) =>
      updateHome(db, {
        ...own,
        version: 1,
        section: "about",
        values: { ...ABOUT, title },
      });
    const { ok, codes } = await settle([
      edit("Written in the first tab"),
      edit("Written in the second tab"),
    ]);
    expect(ok).toHaveLength(1);
    expect(codes).toEqual(["STATE_CHANGED"]);
  });

  it("refuses contact details in public text", async () => {
    const own = await draft();
    await expect(
      updateHome(db, {
        ...own,
        version: 1,
        section: "about",
        values: {
          ...ABOUT,
          description: `${ABOUT.description} +40 722 123 456`,
        },
      }),
    ).rejects.toMatchObject({ code: "INVALID" });
  });

  it("keeps work and comfort amenities apart, and unmarks a retyped speed", async () => {
    const own = await draft();
    await recordWifiTest(db, { ...own, mbps: 210, now: NOW });
    await updateHome(db, {
      ...own,
      version: 2,
      section: "comforts",
      values: { amenities: ["balcony", "monitor"], houseRules: ["No smoking"] },
    });
    const work = {
      hasWorkspace: false,
      hasOfficeWithDoor: true,
      workspaceNote: null,
      amenities: ["monitor" as const],
    };
    await updateHome(db, {
      ...own,
      version: 3,
      section: "work",
      values: { ...work, wifiMbps: 210 },
    });
    let { home } = await load(own.ownerId, own.listingId);
    expect(home.amenities).toEqual(["balcony", "monitor"]);
    expect(home.hasWorkspace).toBe(true);
    expect(home.wifiTestedAt).toEqual(NOW);
    await updateHome(db, {
      ...own,
      version: 4,
      section: "work",
      values: { ...work, wifiMbps: 900 },
    });
    ({ home } = await load(own.ownerId, own.listingId));
    expect(home.wifiTestedAt).toBeNull();
  });

  it("stops at the limit even when created at once", async () => {
    const owner = await createUser("Many");
    const { ok, codes } = await settle(
      Array.from({ length: HOMES_MAX + 3 }, () =>
        createHome(db, { ...START, ownerId: owner.id }),
      ),
    );
    expect(ok).toHaveLength(HOMES_MAX);
    expect(codes).toEqual(["INVALID", "INVALID", "INVALID"]);
  });

  it("checks what forms send", () => {
    expect(
      homeTermsSchema
        .safeParse({
          acceptsSwaps: false,
          acceptsPoints: false,
          minNights: 30,
          maxNights: 7,
        })
        .error?.issues.map((issue) => issue.path[0]),
    ).toEqual(["acceptsSwaps", "maxNights"]);
    expect(homeAboutSchema.safeParse({ ...ABOUT, sleeps: 0 }).success).toBe(
      false,
    );
    expect(
      homeComfortsSchema.parse({
        amenities: [],
        houseRules: [" No  smoking ", "", "No smoking"],
      }).houseRules,
    ).toEqual(["No smoking"]);
  });
});

describe("publishing", () => {
  it("publishes, pauses and publishes again, keeping the first date", async () => {
    const own = await draft(true);
    await publishHome(db, { ...own, photosRequired: false, now: NOW });
    await pauseHome(db, own);
    expect((await load(own.ownerId, own.listingId)).home.status).toBe("paused");
    await publishHome(db, { ...own, photosRequired: true });
    expect((await load(own.ownerId, own.listingId)).home).toMatchObject({
      status: "published",
      publishedAt: NOW,
    });
  });

  it("needs photos once they can be stored", async () => {
    const own = await draft(true);
    await expect(
      publishHome(db, { ...own, photosRequired: true }),
    ).rejects.toThrow(/photos/);
    for (let i = 0; i < PHOTOS_MIN; i++)
      await addPhoto(db, { ...own, ...photo() });
    await publishHome(db, { ...own, photosRequired: true });
    const { photos } = await load(own.ownerId, own.listingId);
    await expect(
      removePhoto(db, { ...own, photoId: photos[0]!.id }),
    ).rejects.toMatchObject({ code: "INVALID" });
  });

  it("doesn't let an edit empty a public home", async () => {
    const own = await draft(true);
    await publishHome(db, { ...own, photosRequired: false });
    await expect(
      updateHome(db, {
        ...own,
        version: 4,
        section: "about",
        values: { ...ABOUT, description: "" },
      }),
    ).rejects.toMatchObject({ code: "INVALID" });
  });

  it("deletes an unused home, archives a used one, keeps a busy one", async () => {
    const own = await draft();
    await addPhoto(db, {
      ...own,
      largeUrl: "a",
      cardUrl: "b",
      width: 9,
      height: 9,
    });
    expect(await removeHome(db, own)).toEqual({
      archived: false,
      files: ["a", "b"],
    });
    expect(await getOwnHome(db, own)).toBeNull();

    const host = await createUser("Host");
    const guest = await createUser("Guest", 5000);
    const listing = await createListing(host.id);
    const busy = { ownerId: host.id, listingId: listing.id };
    await requestExchange(db, {
      requesterId: guest.id,
      hostListingId: listing.id,
      kind: "points",
      checkIn: day(30),
      checkOut: day(44),
      message: NOTE,
      now: NOW,
    });
    await expect(removeHome(db, { ...busy, now: NOW })).rejects.toMatchObject({
      code: "INVALID",
    });
    const later = new Date(NOW.getTime() + 30 * 86_400_000);
    expect(await removeHome(db, { ...busy, now: later })).toEqual({
      archived: true,
      files: [],
    });
  });
});

describe("photos", () => {
  it("keeps the owner's order and never passes the limit", async () => {
    const own = await draft();
    const { ok, codes } = await settle(
      Array.from({ length: PHOTOS_MAX + 2 }, () =>
        addPhoto(db, { ...own, ...photo() }),
      ),
    );
    expect(ok).toHaveLength(PHOTOS_MAX);
    expect(codes).toEqual(["INVALID", "INVALID"]);

    const before = (await load(own.ownerId, own.listingId)).photos;
    expect(before.map((p) => p.position)).toEqual(before.map((_, i) => i));
    const [first, second, third] = before;
    await orderPhotos(db, { ...own, photoIds: [third!.id, first!.id] });
    const after = (await load(own.ownerId, own.listingId)).photos;
    expect(after.slice(0, 3).map((p) => p.id)).toEqual([
      third!.id,
      first!.id,
      second!.id,
    ]);
    expect(await removePhoto(db, { ...own, photoId: third!.id })).toEqual([
      third!.largeUrl,
      third!.cardUrl,
    ]);
  });
});

describe("closing dates", () => {
  const closedRanges = async (own: { ownerId: string; listingId: string }) =>
    (await homeCalendar(db, { ...own, from: day(0), to: day(300), now: NOW }))
      .filter((entry) => entry.kind === "closed")
      .map((entry) => [entry.checkIn, entry.checkOut]);
  const set = (
    own: { ownerId: string; listingId: string },
    from: number,
    to: number,
    closed: boolean,
  ) =>
    setClosedDates(db, {
      ...own,
      checkIn: day(from),
      checkOut: day(to),
      closed,
      now: NOW,
    });

  it("joins what touches and splits what is opened", async () => {
    const own = await draft();
    await set(own, 10, 20, true);
    await set(own, 20, 30, true);
    await set(own, 5, 12, true);
    expect(await closedRanges(own)).toEqual([[day(5), day(30)]]);
    await set(own, 12, 15, false);
    expect(await closedRanges(own)).toEqual([
      [day(5), day(12)],
      [day(15), day(30)],
    ]);
    // Opening next to a closed range leaves it as it was.
    await set(own, 30, 40, false);
    await set(own, 0, 5, false);
    expect(await closedRanges(own)).toEqual([
      [day(5), day(12)],
      [day(15), day(30)],
    ]);
    await set(own, 0, 60, false);
    expect(await closedRanges(own)).toEqual([]);
    expect(await isAvailable(db, own.listingId, day(5), day(30))).toBe(true);
  });

  it("never closes over an agreed stay, and undoes nothing when refused", async () => {
    const host = await createUser("Host");
    const guest = await createUser("Guest", 5000);
    const listing = await createListing(host.id);
    const own = { ownerId: host.id, listingId: listing.id };
    const exchange = await requestExchange(db, {
      requesterId: guest.id,
      hostListingId: listing.id,
      kind: "points",
      checkIn: day(30),
      checkOut: day(44),
      message: NOTE,
      now: NOW,
    });
    const calendar = () =>
      homeCalendar(db, { ...own, from: day(0), to: day(90), now: NOW });
    expect(await calendar()).toMatchObject([
      { kind: "request", guestName: "Guest" },
    ]);
    await acceptExchange(db, {
      exchangeId: exchange.exchangeId,
      memberId: host.id,
      now: NOW,
    });
    await set(own, 20, 30, true);
    await expect(set(own, 25, 35, true)).rejects.toMatchObject({
      code: "DATES_UNAVAILABLE",
    });
    // Opening around a stay doesn't touch it.
    await set(own, 28, 50, false);
    expect(await calendar()).toMatchObject([
      { kind: "closed", checkIn: day(20), checkOut: day(28) },
      { kind: "stay", checkIn: day(30), checkOut: day(44) },
    ]);
  });

  it("stays consistent when many changes arrive at once", async () => {
    const own = await draft();
    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        set(own, 10 + i * 3, 16 + i * 3, i % 3 !== 0),
      ),
    );
    const rows = await db
      .select()
      .from(calendarEntries)
      .where(
        and(
          eq(calendarEntries.listingId, own.listingId),
          eq(calendarEntries.status, "confirmed"),
        ),
      )
      .orderBy(calendarEntries.checkIn);
    for (const [i, row] of rows.entries()) {
      if (i) expect(rows[i - 1]!.checkOut < row.checkIn).toBe(true);
    }
  });

  it("refuses the past", async () => {
    const own = await draft();
    await expect(set(own, -5, 3, true)).rejects.toMatchObject({
      code: "INVALID",
    });
  });
});

describe("points per night", () => {
  const price = async (listingId: string) => {
    const [home] = await db
      .select()
      .from(listings)
      .where(eq(listings.id, listingId));
    return home!;
  };

  it("follows what the owner saves about the home", async () => {
    const own = await draft();
    const before = await price(own.listingId);
    expect(before.pointsPerNight).toBe(nightPoints(before).perNight);
    await updateHome(db, {
      ...own,
      version: before.version,
      section: "about",
      values: { ...ABOUT, bedrooms: before.bedrooms + 1 },
    });
    const after = await price(own.listingId);
    expect(after.pointsPerNight).toBeGreaterThan(before.pointsPerNight);
    expect(after.pointsPerNight).toBe(nightPoints(after).perNight);
  });

  it("is worked out again for homes with an older price", async () => {
    const owner = await createUser("Old price");
    const old = await createListing(owner.id, { pointsPerNight: 40 });
    while (await repriceHomes(db));
    const home = await price(old.id);
    expect(home.pointsPerNight).toBe(nightPoints(home).perNight);
    // An editor that was open meanwhile can still save.
    expect(home.version).toBe(old.version);
  });

  it("grows with place, size and extras, within limits", () => {
    const home = {
      homeType: "apartment" as const,
      bedrooms: 1,
      city: "Iași",
      countryCode: "RO",
      hasOfficeWithDoor: false,
      amenities: [] as string[],
    };
    const of = (change: Partial<typeof home>) => {
      const points = nightPoints({ ...home, ...change });
      const { perNight, placePoints, sizePoints, extraPoints } = points;
      expect(placePoints + sizePoints + extraPoints).toBe(perNight);
      expect(perNight % 10).toBe(0);
      return perNight;
    };
    expect(of({})).toBe(500);
    expect(of({ city: "BUCUREŞTI " })).toBe(600);
    expect(of({ bedrooms: 0 })).toBeLessThan(500);
    expect(of({ bedrooms: 3 })).toBe(850);
    const all = of({ amenities: [...AMENITIES], hasOfficeWithDoor: true });
    expect(all).toBe(600);
    expect(of({ bedrooms: 20, countryCode: "CH", city: "Zürich" })).toBe(
      NIGHT_POINTS_MAX,
    );
  });
});
