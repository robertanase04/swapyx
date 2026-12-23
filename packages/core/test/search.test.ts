import {
  calendarEntries,
  identityVerifications,
  userProfiles,
} from "@swapyx/db";
import { listingSearchSchema, mapSearchSchema } from "@swapyx/validation";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  blockMember,
  countryCodeFor,
  matchStays,
  prefixQuery,
  searchListings,
  searchMap,
  suggestPlaces,
} from "../src";
import { createListing, createUser, day, db } from "./helpers";

/** Other test files share the database, so every search here is boxed in
 *  to its own corner of the world, far from anything else. */
let nextBox = 0;
function corner() {
  const lat = -40 + nextBox * 2;
  const lng = 160 - nextBox * 2;
  nextBox++;
  return {
    at: (dLat = 0, dLng = 0) => ({
      latitude: Math.round((lat + dLat) * 1e5),
      longitude: Math.round((lng + dLng) * 1e5),
    }),
    bbox: `${lng - 0.9},${lat - 0.9},${lng + 0.9},${lat + 0.9}`,
    center: `${lat},${lng}`,
  };
}

const search = (query: Record<string, unknown>, viewer?: string) =>
  searchListings(
    db,
    listingSearchSchema.parse(query),
    viewer ? { userId: viewer } : null,
  );

describe("text helpers", () => {
  it("folds accents and makes prefix queries", () => {
    expect(prefixQuery("Brașov  Șchei!")).toBe("brasov:* & schei:*");
    expect(prefixQuery("  ")).toBeNull();
  });

  it("knows country names in every language of the site", () => {
    expect(countryCodeFor("Portugal")).toBe("PT");
    expect(countryCodeFor("portugalia")).toBe("PT");
    expect(countryCodeFor("germania")).toBe("DE");
    expect(countryCodeFor("Allemagne")).toBe("DE");
    expect(countryCodeFor("Rumänien")).toBe("RO");
    expect(countryCodeFor("葡萄牙")).toBe("PT");
    expect(countryCodeFor("United Kingdom")).toBe("GB");
    expect(countryCodeFor("Frankreich")).toBe("FR");
    expect(countryCodeFor("Serbia")).toBe("RS");
    expect(countryCodeFor("ro")).toBe("RO");
    expect(countryCodeFor("uk")).toBe("GB");
    expect(countryCodeFor("Lisbon")).toBeNull();
  });
});

describe("searchListings", () => {
  it("finds homes in the map area and only published ones", async () => {
    const box = corner();
    const host = await createUser("Host");
    const inside = await createListing(host.id, box.at(0.1, 0.1));
    await createListing(host.id, { ...box.at(0.2, 0.2), status: "draft" });
    await createListing(host.id, box.at(5, 5));

    const page = await search({ bbox: box.bbox });
    expect(page.items.map((item) => item.id)).toEqual([inside.id]);
    expect(page.total).toBe(1);
    // The pin is about 100 m from the real place, never exact.
    expect(page.items[0]!.lat).toBeCloseTo(inside.latitude! / 1e5, 2);
  });

  it("searches by place without accents, by country name and with typos", async () => {
    const box = corner();
    const host = await createUser("Host");
    const town = `Brașov${randomUUID().slice(0, 4)}`;
    const home = await createListing(host.id, {
      ...box.at(),
      city: town,
      countryCode: "RO",
      neighborhood: "Șchei",
      title: "Quiet attic under the Tâmpa",
    });

    for (const q of [town.replace("ș", "s"), "schei", "tampa attic"]) {
      const page = await search({ q, bbox: box.bbox });
      expect(
        page.items.map((item) => item.id),
        q,
      ).toEqual([home.id]);
    }
    const country = await search({ q: "România", bbox: box.bbox });
    expect(country.items.map((item) => item.id)).toEqual([home.id]);
    const none = await search({ q: "Lisbon", bbox: box.bbox });
    expect(none.items).toEqual([]);
  });

  it("keeps out homes taken on the dates or that don't take that length", async () => {
    const box = corner();
    const host = await createUser("Host");
    const free = await createListing(host.id, box.at());
    const taken = await createListing(host.id, box.at(0.1));
    const longOnly = await createListing(host.id, {
      ...box.at(0.2),
      minNights: 30,
    });
    await db.insert(calendarEntries).values({
      listingId: taken.id,
      kind: "block",
      status: "confirmed",
      checkIn: day(40),
      checkOut: day(50),
    });
    // A tentative entry (an open request) doesn't hide the home.
    await db.insert(calendarEntries).values({
      listingId: free.id,
      kind: "block",
      status: "tentative",
      checkIn: day(40),
      checkOut: day(50),
    });

    const page = await search({
      bbox: box.bbox,
      checkIn: day(45),
      checkOut: day(55),
    });
    expect(page.items.map((item) => item.id)).toEqual([free.id]);

    const month = await search({ bbox: box.bbox, nights: 30 });
    expect(month.items.map((item) => item.id).sort()).toEqual(
      [free.id, taken.id, longOnly.id].sort(),
    );
  });

  it("filters on the home itself", async () => {
    const box = corner();
    const host = await createUser("Host");
    const office = await createListing(host.id, {
      ...box.at(),
      homeType: "house",
      sleeps: 5,
      bedrooms: 3,
      wifiMbps: 900,
      hasWorkspace: true,
      hasOfficeWithDoor: true,
      acceptsPoints: false,
      amenities: ["garden", "pets_allowed", "bikes"],
    });
    const studio = await createListing(host.id, {
      ...box.at(0.1),
      homeType: "studio",
      sleeps: 2,
      bedrooms: 0,
      wifiMbps: 80,
      hasWorkspace: false,
      acceptsSwaps: false,
      pointsPerNight: 30,
      amenities: ["pets_allowed"],
    });
    const ids = async (query: Record<string, unknown>) =>
      (await search({ bbox: box.bbox, ...query })).items.map((item) => item.id);

    expect(await ids({ guests: 4 })).toEqual([office.id]);
    expect(await ids({ bedrooms: 1 })).toEqual([office.id]);
    expect(await ids({ types: "studio,apartment" })).toEqual([studio.id]);
    expect(await ids({ wifi: 200 })).toEqual([office.id]);
    expect(await ids({ workspace: "1" })).toEqual([office.id]);
    expect(await ids({ office: "true" })).toEqual([office.id]);
    expect(await ids({ swap: "swap" })).toEqual([office.id]);
    expect(await ids({ swap: "points" })).toEqual([studio.id]);
    expect(await ids({ maxPoints: 40 })).toEqual([studio.id]);
    expect(await ids({ amenities: "pets_allowed,garden" })).toEqual([
      office.id,
    ]);
    expect((await ids({ amenities: ["pets_allowed"] })).sort()).toEqual(
      [office.id, studio.id].sort(),
    );
  });

  it("filters on the host: verified, rating, wants the viewer's city", async () => {
    const box = corner();
    const viewer = await createUser("Viewer");
    await createListing(viewer.id, { city: "Cluj-Napoca", countryCode: "RO" });
    const fan = await createUser("Fan of Cluj");
    await db
      .update(userProfiles)
      .set({ wantsToVisit: ["Cluj-Napoca", "Berlin"] })
      .where(eq(userProfiles.userId, fan.id));
    await db.insert(identityVerifications).values({
      userId: fan.id,
      kind: "identity",
      status: "verified",
      provider: "test",
      providerRef: randomUUID(),
    });
    const fanHome = await createListing(fan.id, {
      ...box.at(),
      ratingAvg: 4.9,
      reviewCount: 12,
    });
    const other = await createUser("Other");
    const otherHome = await createListing(other.id, {
      ...box.at(0.1),
      ratingAvg: 3.8,
      reviewCount: 4,
    });

    const ids = async (query: Record<string, unknown>, as = viewer.id) =>
      (await search({ bbox: box.bbox, ...query }, as)).items.map(
        (item) => item.id,
      );

    expect(await ids({ verified: "1" })).toEqual([fanHome.id]);
    expect(await ids({ rating: 4.5 })).toEqual([fanHome.id]);
    expect(await ids({ wantsMyCity: "1" })).toEqual([fanHome.id]);
    // Recommended puts the two-way match first and flags it.
    const page = await search({ bbox: box.bbox }, viewer.id);
    expect(page.items[0]!.id).toBe(fanHome.id);
    expect(page.items[0]!.wantsViewerCity).toBe(true);
    expect(page.items[1]!.id).toBe(otherHome.id);
    // Without a signed-in viewer, "wants my city" can't match anything.
    expect((await search({ bbox: box.bbox, wantsMyCity: "1" })).items).toEqual(
      [],
    );
  });

  it("hides the viewer's own homes and homes of blocked members", async () => {
    const box = corner();
    const viewer = await createUser("Viewer");
    const own = await createListing(viewer.id, box.at());
    const rude = await createUser("Rude");
    await createListing(rude.id, box.at(0.1));
    const fine = await createUser("Fine");
    const fineHome = await createListing(fine.id, box.at(0.2));
    await blockMember(db, { blockerId: rude.id, blockedId: viewer.id });

    const page = await search({ bbox: box.bbox }, viewer.id);
    expect(page.items.map((item) => item.id)).toEqual([fineHome.id]);
    const anonymous = await search({ bbox: box.bbox });
    expect(anonymous.items.map((item) => item.id)).toContain(own.id);
  });

  it("finds homes within a radius and sorts them by distance", async () => {
    const box = corner();
    const host = await createUser("Host");
    const far = await createListing(host.id, box.at(0.3));
    const near = await createListing(host.id, box.at(0.01));
    const mid = await createListing(host.id, box.at(0.1));

    const page = await search({
      near: box.center,
      radiusKm: 20,
      sort: "distance",
    });
    expect(page.items.map((item) => item.id)).toEqual([near.id, mid.id]);
    expect(page.items[0]!.distanceKm).toBeLessThan(2);
    expect(page.items[1]!.distanceKm).toBeGreaterThan(10);
    const wide = await search({
      near: box.center,
      radiusKm: 50,
      sort: "distance",
    });
    expect(wide.items.map((item) => item.id)).toEqual([
      near.id,
      mid.id,
      far.id,
    ]);
  });

  it("pages with a cursor through every home exactly once, in every sort", async () => {
    const box = corner();
    const host = await createUser("Host");
    const made = [];
    for (let i = 0; i < 13; i++) {
      made.push(
        await createListing(host.id, {
          ...box.at(i * 0.01),
          // Ties on purpose: the id breaks them.
          pointsPerNight: 40 + (i % 3) * 10,
          wifiMbps: 100 + (i % 4) * 50,
        }),
      );
    }
    for (const sort of [
      "recommended",
      "newest",
      "points_asc",
      "points_desc",
      "wifi",
      "rating",
    ]) {
      const seen: string[] = [];
      let cursor: string | undefined;
      let pages = 0;
      do {
        const page = await search({ bbox: box.bbox, sort, limit: 5, cursor });
        if (!cursor) expect(page.total).toBe(13);
        seen.push(...page.items.map((item) => item.id));
        cursor = page.nextCursor ?? undefined;
        pages++;
      } while (cursor && pages < 10);
      expect(seen.length, sort).toBe(13);
      expect(new Set(seen).size, sort).toBe(13);
    }
    const cheap = await search({
      bbox: box.bbox,
      sort: "points_asc",
      limit: 3,
    });
    expect(cheap.items.every((item) => item.pointsPerNight === 40)).toBe(true);
  });

  it("refuses a cursor from another sort", async () => {
    const box = corner();
    const host = await createUser("Host");
    await createListing(host.id, box.at());
    await createListing(host.id, box.at(0.1));
    const page = await search({ bbox: box.bbox, limit: 1, sort: "newest" });
    await expect(
      search({
        bbox: box.bbox,
        limit: 1,
        sort: "wifi",
        cursor: page.nextCursor,
      }),
    ).rejects.toMatchObject({ code: "INVALID" });
  });
});

describe("listingSearchSchema", () => {
  it("rejects half a date range and nonsense values", () => {
    expect(listingSearchSchema.safeParse({ checkIn: day(1) }).success).toBe(
      false,
    );
    expect(listingSearchSchema.safeParse({ types: "castle" }).success).toBe(
      false,
    );
    expect(listingSearchSchema.safeParse({ bbox: "1,2,3" }).success).toBe(
      false,
    );
    expect(listingSearchSchema.safeParse({ sort: "distance" }).success).toBe(
      false,
    );
    expect(listingSearchSchema.parse({}).sort).toBe("recommended");
  });
});

describe("searchMap", () => {
  it("returns pins when few homes are in view and clusters when many", async () => {
    const box = corner();
    const host = await createUser("Host");
    // Two tight groups far apart, and one lone home.
    for (let i = 0; i < 5; i++) {
      await createListing(host.id, box.at(0.001 * i, 0.001 * i));
      await createListing(host.id, box.at(0.5 + 0.001 * i, 0.5));
    }
    const lone = await createListing(host.id, box.at(-0.5, -0.5));

    const pins = await searchMap(
      db,
      mapSearchSchema.parse({ bbox: box.bbox, zoom: 9 }),
    );
    expect(pins.kind).toBe("pins");
    expect(pins.total).toBe(11);

    const clustered = await searchMapForced(box.bbox);
    expect(clustered.kind).toBe("clusters");
    if (clustered.kind === "clusters") {
      // Cell edges can split a group, so check sums, not exact groups.
      expect(clustered.clusters.length).toBeGreaterThan(0);
      const inClusters = clustered.clusters.reduce((n, c) => n + c.count, 0);
      expect(inClusters + clustered.pins.length).toBe(11);
      expect(clustered.pins.map((p) => p.id)).toContain(lone.id);
      expect(clustered.total).toBe(11);
      for (const c of clustered.clusters) {
        expect(c.bounds[0]).toBeLessThanOrEqual(c.lng);
        expect(c.bounds[2]).toBeGreaterThanOrEqual(c.lng);
      }
    }
  });

  it("suggests places as the member types", async () => {
    const host = await createUser("Host");
    const town = `Zzyzx${randomUUID().slice(0, 4)}ville`;
    await createListing(host.id, {
      city: town,
      countryCode: "US",
      latitude: 3512345,
      longitude: -11612345,
    });
    const places = await suggestPlaces(db, town.slice(0, 7).toLowerCase());
    expect(places[0]).toMatchObject({ kind: "city", city: town, homes: 1 });
    const country = await suggestPlaces(db, "Portugal");
    expect(country[0]).toMatchObject({ kind: "country", countryCode: "PT" });
  });
});

/** searchMap with the pin limit lowered, to test clustering cheaply. */
function searchMapForced(bbox: string) {
  return searchMap(db, mapSearchSchema.parse({ bbox, zoom: 8 }), null, {
    pinLimit: 3,
  });
}

describe("matchStays", () => {
  it("finds a free home near each place, for its dates and nights", async () => {
    const box = corner();
    const far = corner();
    const host = await createUser("Host");
    const [lat, lng] = box.center.split(",").map(Number) as [number, number];
    const [farLat, farLng] = far.center.split(",").map(Number) as [
      number,
      number,
    ];
    const home = await createListing(host.id, box.at(0.3, 0));
    await createListing(host.id, { ...box.at(), status: "draft" });
    await db.insert(calendarEntries).values({
      listingId: home.id,
      kind: "block",
      status: "confirmed",
      checkIn: day(40),
      checkOut: day(50),
    });

    const ids = async (viewer?: string) =>
      (
        await matchStays(
          db,
          [
            { lat, lng, checkIn: day(20), checkOut: day(30) },
            // Too short for the home, then taken, then right after.
            { lat, lng, checkIn: day(20), checkOut: day(23) },
            { lat, lng, checkIn: day(35), checkOut: day(45) },
            { lat, lng, checkIn: day(50), checkOut: day(60) },
            // Nobody lives there.
            { lat: farLat, lng: farLng, checkIn: day(20), checkOut: day(30) },
          ],
          viewer ? { userId: viewer } : null,
        )
      ).map((homes) => homes.map((item) => item.id));

    expect(await ids()).toEqual([[home.id], [], [], [home.id], []]);
    // Never the member's own home.
    expect((await ids(host.id)).flat()).toEqual([]);
    const guest = await createUser("Guest");
    expect((await ids(guest.id))[0]).toEqual([home.id]);
    await blockMember(db, { blockerId: host.id, blockedId: guest.id });
    expect((await ids(guest.id)).flat()).toEqual([]);
    expect(await matchStays(db, [])).toEqual([]);
  });

  it("puts hosts who want the member's city first", async () => {
    const box = corner();
    const [lat, lng] = box.center.split(",").map(Number) as [number, number];
    const [plain, keen, me] = [
      await createUser("Plain"),
      await createUser("Keen"),
      await createUser("Me"),
    ];
    await createListing(plain.id, box.at());
    const wanted = await createListing(keen.id, box.at());
    await createListing(me.id, { city: "Matchville" });
    await db
      .update(userProfiles)
      .set({ wantsToVisit: ["Matchville"] })
      .where(eq(userProfiles.userId, keen.id));
    const [homes] = await matchStays(
      db,
      [{ lat, lng, checkIn: day(20), checkOut: day(30) }],
      { userId: me.id },
    );
    expect(homes).toHaveLength(2);
    expect(homes![0]).toMatchObject({ id: wanted.id, wantsViewerCity: true });
  });
});
