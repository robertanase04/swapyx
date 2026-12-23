import { listings, users } from "@swapyx/db";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  blockDates,
  inTransaction,
  pointsCoverage,
  type PointsCoverage,
} from "../src";
import { createListing, createUser, day, db, NOW } from "./helpers";

/** The measure covers everyone, so members of other tests are set aside for
 *  the length of a transaction that is rolled back. */
async function measure(memberIds: string[]): Promise<PointsCoverage> {
  let result: PointsCoverage | undefined;
  const undo = new Error("Undo");
  await inTransaction(db, async (tx) => {
    await tx.execute(sql`
      update users set status = 'suspended', delete_after = null
      where id not in (${sql.join(
        memberIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
    `);
    result = await pointsCoverage(tx, NOW);
    throw undo;
  }).catch((error: unknown) => {
    if (error !== undo) throw error;
  });
  return result!;
}

describe("how many months of offered nights the points need", () => {
  it("counts at most 6 nights a month for each home, with the fee", async () => {
    const host = await createUser("Ana");
    const guest = await createUser("Mira", 33_000);
    await createListing(host.id, { pointsPerNight: 1000 });
    // 6 nights x 1,100 points = 6,600 a month.
    expect(await measure([host.id, guest.id])).toEqual({
      points: 33_000,
      homes: 1,
      monthlyCapacity: 6_600,
      months: 5,
      tooHigh: true,
    });
  });

  it("is too high from exactly 3 months on", async () => {
    const host = await createUser("Ana");
    const under = await createUser("Mira", 39_599);
    const at = await createUser("Joe", 39_600);
    await createListing(host.id, { pointsPerNight: 2000 });
    expect((await measure([host.id, under.id])).tooHigh).toBe(false);
    expect(await measure([host.id, at.id])).toMatchObject({
      months: 3,
      tooHigh: true,
    });
  });

  it("leaves out nights the owner closed in the next 90 days", async () => {
    const host = await createUser("Ana", 1);
    const home = await createListing(host.id, { pointsPerNight: 1000 });
    // Free: the 9 nights before; the entry goes on past the 90 days.
    await blockDates(db, {
      ownerId: host.id,
      listingId: home.id,
      checkIn: day(9),
      checkOut: day(200),
    });
    expect((await measure([host.id])).monthlyCapacity).toBe(3_300);
  });

  it("leaves out homes that are hidden or take no points", async () => {
    const host = await createUser("Ana");
    const guest = await createUser("Mira", 20_000);
    await createListing(host.id, { status: "paused" });
    const home = await createListing(host.id, { pointsPerNight: 3000 });
    expect((await measure([host.id, guest.id])).homes).toBe(1);

    await db
      .update(listings)
      .set({ acceptsPoints: false })
      .where(eq(listings.id, home.id));
    expect(await measure([host.id, guest.id])).toMatchObject({
      homes: 0,
      months: null,
      tooHigh: true,
    });
  });

  it("leaves out members whose account isn't active", async () => {
    const guest = await createUser("Mira", 50_000);
    const other = await createUser("Joe", 700);
    await db
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.id, guest.id));
    // measure() doesn't touch the ones it is given.
    expect((await measure([guest.id, other.id])).points).toBe(700);
  });

  it("stays quiet about the few points of the first weeks", async () => {
    const guest = await createUser("Mira", 19_999);
    expect(await measure([guest.id])).toMatchObject({
      months: null,
      tooHigh: false,
    });
  });
});
