import { listings, schema, userProfiles, users } from "@swapyx/db";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import { afterAll, inject } from "vitest";
import { grantPoints } from "../src";

const pool = new Pool({ connectionString: inject("databaseUrl"), max: 40 });
export const db = drizzle(pool, { schema });
afterAll(() => pool.end());

/** Tests run as if it were this moment, so dates below are in the future. */
export const NOW = new Date("2027-01-10T10:00:00Z");

/** A date `days` after NOW, as YYYY-MM-DD. */
export function day(days: number): string {
  return new Date(NOW.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

export async function createUser(name = "Member", points = 0) {
  const [user] = await db
    .insert(users)
    .values({ email: `${randomUUID()}@test.swapyx.com`, emailVerified: true })
    .returning();
  await db.insert(userProfiles).values({ userId: user!.id, displayName: name });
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

export async function createListing(
  ownerId: string,
  overrides: Partial<typeof listings.$inferInsert> = {},
) {
  const [listing] = await db
    .insert(listings)
    .values({
      ownerId,
      status: "published",
      title: "Bright flat with a desk",
      homeType: "apartment",
      city: "Lisbon",
      countryCode: "PT",
      streetAddress: "Rua das Flores 12, 2E",
      timeZone: "Europe/Lisbon",
      bedrooms: 2,
      sleeps: 3,
      wifiMbps: 300,
      hasWorkspace: true,
      pointsPerNight: 50,
      minNights: 7,
      maxNights: 180,
      ...overrides,
    })
    .returning();
  return listing!;
}

export const NOTE =
  "Hi! I work remotely and would love to stay for a few weeks.";

/** Runs all promises and sorts out which ones won and which failed how. */
export async function settle<T>(promises: Promise<T>[]) {
  const results = await Promise.allSettled(promises);
  const ok = results.filter(
    (r): r is PromiseFulfilledResult<Awaited<T>> => r.status === "fulfilled",
  );
  const errors = results
    .filter((r): r is PromiseRejectedResult => r.status === "rejected")
    .map((r) => r.reason as { code?: string; message?: string });
  return { ok, errors, codes: errors.map((e) => e.code ?? e.message) };
}
