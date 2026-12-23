import { legalAcceptances } from "@swapyx/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { hasAccepted, hitRateLimit, recordAcceptance } from "../src";
import { createUser, db, settle } from "./helpers";

describe("accepting the terms", () => {
  it("records the version once, with the express clauses", async () => {
    const user = await createUser();
    expect(await hasAccepted(db, user.id, "terms", "2026-12-21")).toBe(false);

    const first = await recordAcceptance(db, {
      userId: user.id,
      document: "terms",
      version: "2026-12-21",
      expressClauses: true,
      ip: "203.0.113.1",
      userAgent: "test",
    });
    const again = await recordAcceptance(db, {
      userId: user.id,
      document: "terms",
      version: "2026-12-21",
      expressClauses: true,
    });
    expect(again.acceptedAt).toEqual(first.acceptedAt);
    expect(await hasAccepted(db, user.id, "terms", "2026-12-21")).toBe(true);
    // A new version needs a new acceptance.
    expect(await hasAccepted(db, user.id, "terms", "2027-06-01")).toBe(false);

    const rows = await db
      .select()
      .from(legalAcceptances)
      .where(eq(legalAcceptances.userId, user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ expressClauses: true, ip: "203.0.113.1" });
  });

  it("refuses terms without the separate clause acceptance", async () => {
    const user = await createUser();
    await expect(
      recordAcceptance(db, {
        userId: user.id,
        document: "terms",
        version: "2026-12-21",
        expressClauses: false,
      }),
    ).rejects.toMatchObject({ code: "INVALID" });
  });
});

describe("rate limits", () => {
  it("allows the limit within a window, then says when to retry", async () => {
    const key = `test:${Date.now()}`;
    const results = [];
    for (let i = 0; i < 4; i++)
      results.push(await hitRateLimit(db, key, 3, 60));
    expect(results.slice(0, 3).every((r) => r.allowed)).toBe(true);
    expect(results[3]).toMatchObject({ allowed: false });
    expect(
      (results[3] as { retryAfterSeconds: number }).retryAfterSeconds,
    ).toBeGreaterThan(55);
  });

  it("counts concurrent requests exactly", async () => {
    const key = `burst:${Date.now()}`;
    const { ok } = await settle(
      Array.from({ length: 25 }, () => hitRateLimit(db, key, 10, 60)),
    );
    expect(ok.filter((r) => r.value.allowed)).toHaveLength(10);
  });

  it("starts a fresh window once the old one passed", async () => {
    const key = `window:${Date.now()}`;
    expect(await hitRateLimit(db, key, 1, 1)).toMatchObject({ allowed: true });
    expect(await hitRateLimit(db, key, 1, 1)).toMatchObject({ allowed: false });
    await new Promise((r) => setTimeout(r, 1100));
    expect(await hitRateLimit(db, key, 1, 1)).toMatchObject({ allowed: true });
  });
});
