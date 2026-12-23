import { identityVerifications, userPreferences } from "@swapyx/db";
import { listingSearchSchema } from "@swapyx/validation";
import { describe, expect, it } from "vitest";
import { proposeDates, requestExchange, searchListings } from "../src";
import { createListing, createUser, day, db, NOTE, NOW } from "./helpers";

type Rules = Partial<typeof userPreferences.$inferInsert>;

/** One for each home. Search forgives typos, so names made from ids, which
 *  start alike when made at the same moment, would match each other. */
const TOWNS = [
  "Quellmarsch",
  "Vintorpe",
  "Ostrabykh",
  "Zelgouda",
  "Fjurwick",
  "Hamblecott",
  "Pruzdany",
  "Isquilla",
];

/** A home whose owner has these rules, in a city of its own. */
async function hostWith(
  rules: Rules,
  home: Parameters<typeof createListing>[1] = {},
) {
  const host = await createUser("Host");
  await db.insert(userPreferences).values({ ...rules, userId: host.id });
  const city = TOWNS.pop()!;
  return {
    host,
    city,
    home: await createListing(host.id, { city, ...home }),
  };
}

const verify = (userId: string) =>
  db.insert(identityVerifications).values({
    userId,
    kind: "identity",
    status: "verified",
    provider: "test",
    providerRef: `test-${userId}`,
  });

const ask = (requesterId: string, hostListingId: string, nights: number) =>
  requestExchange(db, {
    kind: "points",
    requesterId,
    hostListingId,
    checkIn: day(2),
    checkOut: day(2 + nights),
    message: NOTE,
    now: NOW,
  });

const nightsFound = async (city: string, nights: number) =>
  (
    await searchListings(db, listingSearchSchema.parse({ q: city, nights }))
  ).items.map((item) => item.minNights);

describe("the shortest stay a member accepts", () => {
  it("counts over what a home allows, in requests and in search", async () => {
    const { home, city } = await hostWith({ minStayWeeks: 3 });
    const guest = await createUser("Guest", 10_000);
    await expect(ask(guest.id, home.id, 14)).rejects.toMatchObject({
      message: "This home takes stays of 21 to 180 nights.",
    });
    expect(await nightsFound(city, 14)).toEqual([]);
    expect(await nightsFound(city, 21)).toEqual([21]);
    await expect(ask(guest.id, home.id, 21)).resolves.toBeDefined();
  });

  it("leaves the first choice to each home, which may take less", async () => {
    const { home } = await hostWith({ minStayWeeks: 1 }, { minNights: 3 });
    const guest = await createUser("Guest", 10_000);
    await expect(ask(guest.id, home.id, 3)).resolves.toBeDefined();
  });

  it("never closes a home whose longest stay is shorter", async () => {
    const { home, city } = await hostWith(
      { minStayWeeks: 8 },
      { maxNights: 30 },
    );
    const guest = await createUser("Guest", 10_000);
    expect(await nightsFound(city, 30)).toEqual([30]);
    await expect(ask(guest.id, home.id, 30)).resolves.toBeDefined();
  });

  it("binds the guest's other dates, not the host's own offer", async () => {
    const { host, home } = await hostWith({ minStayWeeks: 3 });
    const guest = await createUser("Guest", 10_000);
    const { exchangeId } = await ask(guest.id, home.id, 21);
    const suggest = (memberId: string, offerNumber: number) =>
      proposeDates(db, {
        exchangeId,
        memberId,
        offerNumber,
        checkIn: day(3),
        checkOut: day(13),
        now: NOW,
      });
    await expect(suggest(guest.id, 1)).rejects.toMatchObject({
      code: "INVALID",
    });
    await expect(suggest(host.id, 1)).resolves.toMatchObject({
      offerNumber: 2,
    });
  });
});

describe("only verified members can ask", () => {
  it("turns away a guest without a checked ID, and lets others in", async () => {
    const { home } = await hostWith({ verifiedOnlyRequests: true });
    const guest = await createUser("Guest", 10_000);
    await expect(ask(guest.id, home.id, 10)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await verify(guest.id);
    await expect(ask(guest.id, home.id, 10)).resolves.toBeDefined();
  });
});

describe("verified members in search", () => {
  it("come first among equal homes, but not before better ones", async () => {
    const plain = await createUser("Plain");
    const checked = await createUser("Checked");
    const loved = await createUser("Loved");
    await verify(checked.id);
    const city = TOWNS.pop()!;
    const ids = {
      // The newest of equals would otherwise win.
      checked: (await createListing(checked.id, { city })).id,
      plain: (await createListing(plain.id, { city })).id,
      loved: (
        await createListing(loved.id, { city, ratingAvg: 5, reviewCount: 40 })
      ).id,
    };
    const { items } = await searchListings(
      db,
      listingSearchSchema.parse({ q: city }),
    );
    expect(items.map((item) => item.id)).toEqual([
      ids.loved,
      ids.checked,
      ids.plain,
    ]);
  });
});
