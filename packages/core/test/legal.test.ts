import { contentReports, legalAcceptances } from "@swapyx/db";
import { contentReportSchema } from "@swapyx/validation";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  decideReport,
  hasAccepted,
  hitRateLimit,
  processOutbox,
  recordAcceptance,
  submitReport,
} from "../src";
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

describe("reports", () => {
  const valid = {
    category: "scam_or_fraud",
    targetUrl: "https://swapyx.com/homes/abc",
    explanation: "The host asked me to pay a deposit by bank transfer.",
    reporterName: "Ana",
    reporterEmail: "Ana@Example.com",
    goodFaith: true,
  };

  it("validates a notice as the DSA asks", () => {
    expect(contentReportSchema.parse(valid).reporterEmail).toBe(
      "ana@example.com",
    );
    for (const broken of [
      { ...valid, goodFaith: false },
      { ...valid, targetUrl: "not a link" },
      { ...valid, explanation: "bad" },
      { ...valid, category: "boring" },
    ]) {
      expect(contentReportSchema.safeParse(broken).success).toBe(false);
    }
  });

  it("stores a report, queues an acknowledgement, and records one decision", async () => {
    const { id } = await submitReport(db, {
      ...contentReportSchema.parse(valid),
      ip: "198.51.100.9",
    });
    const topics: string[] = [];
    // Earlier tests may have left many events queued: drain them all.
    for (;;) {
      const { delivered } = await processOutbox(
        db,
        async (event) => {
          if (event.payload.reportId === id) topics.push(event.topic);
        },
        500,
      );
      if (delivered === 0) break;
    }
    expect(topics).toEqual(["report.received"]);

    await expect(
      decideReport(db, { reportId: id, outcome: "actioned", decision: "ok" }),
    ).rejects.toMatchObject({ code: "INVALID" });
    await decideReport(db, {
      reportId: id,
      outcome: "actioned",
      decision: "Listing removed: requested off-platform payment.",
    });
    await expect(
      decideReport(db, {
        reportId: id,
        outcome: "no_action",
        decision: "Changed our mind here.",
      }),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });
    const [row] = await db
      .select()
      .from(contentReports)
      .where(eq(contentReports.id, id));
    expect(row).toMatchObject({ status: "actioned" });
    expect(row!.decidedAt).not.toBeNull();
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
