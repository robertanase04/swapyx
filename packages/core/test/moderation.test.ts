import { contentReports, listings, sessions, users } from "@swapyx/db";
import { contentReportSchema, type ReportMeasure } from "@swapyx/validation";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  acceptExchange,
  closeAccount,
  decideReport,
  getReport,
  liftMeasure,
  listReports,
  publishHome,
  requestExchange,
  submitReport,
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

type User = Awaited<ReturnType<typeof createUser>>;

const valid = {
  category: "scam_or_fraud",
  targetUrl: "https://swapyx.com/homes/abc",
  explanation: "The host asked me to pay a deposit by bank transfer.",
  reporterName: "Ana",
  reporterEmail: "Ana@Example.com",
  goodFaith: true,
};
const REASONS = "On 9 January you asked a guest for a bank transfer.";
const GROUND = "Community Guidelines, Be honest";

let staff: User;
let host: User;
let guest: User;
let home: Awaited<ReturnType<typeof createListing>>;
beforeEach(async () => {
  staff = await createUser("Team");
  await db.update(users).set({ isStaff: true }).where(eq(users.id, staff.id));
  host = await createUser("Vlad");
  guest = await createUser("Ana", 100_000);
  home = await createListing(host.id);
});

const file = async (targetPath: string | null, reporterId?: string) =>
  (
    await submitReport(db, {
      ...contentReportSchema.parse(valid),
      targetPath,
      reporterId,
    })
  ).id;

const decide = (
  reportId: string,
  measure: ReportMeasure | null,
  staffId = staff.id,
) =>
  decideReport(db, {
    reportId,
    staffId,
    measure,
    decision: REASONS,
    ground: GROUND,
    now: NOW,
  });

const ask = (checkIn = 30) =>
  requestExchange(db, {
    kind: "points",
    requesterId: guest.id,
    hostListingId: home.id,
    checkIn: day(checkIn),
    checkOut: day(checkIn + 10),
    message: NOTE,
    now: NOW,
  });

const reportRow = async (id: string) =>
  (await db.select().from(contentReports).where(eq(contentReports.id, id)))[0]!;
const homeRow = async () =>
  (await db.select().from(listings).where(eq(listings.id, home.id)))[0]!;
const userRow = async (id: string) =>
  (await db.select().from(users).where(eq(users.id, id)))[0]!;

describe("sending a report", () => {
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

  it("finds the member behind a link to a home", async () => {
    expect(await reportRow(await file(`/homes/${home.id}`))).toMatchObject({
      reportedId: host.id,
      listingId: home.id,
      conversationId: null,
      status: "received",
    });
  });

  it("keeps a report whose link leads nowhere", async () => {
    for (const path of [
      null,
      "/explore",
      "/homes/abc",
      `/homes/${randomUUID()}`,
    ]) {
      expect(await reportRow(await file(path, guest.id))).toMatchObject({
        reportedId: null,
        listingId: null,
      });
    }
  });

  it("opens a conversation only when someone in it reports it", async () => {
    const { conversationId } = await ask();
    const path = `/messages/${conversationId}`;
    const mine = await file(path, guest.id);
    expect(await reportRow(mine)).toMatchObject({
      reportedId: host.id,
      conversationId,
    });
    expect((await getReport(db, mine))!.messages.map((m) => m.body)).toContain(
      NOTE,
    );

    const stranger = await createUser("Stranger");
    for (const reporter of [stranger.id, undefined]) {
      const id = await file(path, reporter);
      expect(await reportRow(id)).toMatchObject({
        reportedId: null,
        conversationId: null,
      });
      expect((await getReport(db, id))!.messages).toEqual([]);
    }
  });
});

describe("deciding", () => {
  it("is only for the team, and never about yourself", async () => {
    const id = await file(`/homes/${home.id}`);
    await expect(decide(id, "warning", guest.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await db.update(users).set({ isStaff: true }).where(eq(users.id, host.id));
    await expect(decide(id, null, host.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    // Nor can one of the team be suspended.
    await expect(decide(id, "account_suspended")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect((await reportRow(id)).status).toBe("received");
  });

  it("needs reasons, a rule when we act, and someone to act on", async () => {
    const id = await file(`/homes/${home.id}`);
    const input = {
      reportId: id,
      staffId: staff.id,
      measure: "warning" as const,
    };
    await expect(
      decideReport(db, { ...input, decision: "bad", ground: GROUND }),
    ).rejects.toMatchObject({ code: "INVALID" });
    await expect(
      decideReport(db, { ...input, decision: REASONS }),
    ).rejects.toMatchObject({ code: "INVALID" });
    await expect(decide(await file(null), "warning")).rejects.toMatchObject({
      code: "INVALID",
    });
    const { conversationId } = await ask();
    await expect(
      decide(
        await file(`/messages/${conversationId}`, guest.id),
        "home_hidden",
      ),
    ).rejects.toMatchObject({ code: "INVALID" });
  });

  it("records one decision, even when two are made at once", async () => {
    const id = await file(`/homes/${home.id}`);
    const { ok, codes } = await settle([
      decide(id, null),
      decide(id, "warning"),
    ]);
    expect(ok).toHaveLength(1);
    expect(codes).toEqual(["STATE_CHANGED"]);
    expect(await reportRow(id)).toMatchObject({
      decision: REASONS,
      decidedBy: staff.id,
    });
  });

  it("lists what is open, urgent first, and what is decided", async () => {
    const first = await file(`/homes/${home.id}`);
    const { id: urgent } = await submitReport(db, {
      ...contentReportSchema.parse({ ...valid, category: "safety_risk" }),
      targetPath: `/homes/${home.id}`,
    });
    const ids = async (open: boolean) =>
      (await listReports(db, { open, limit: 1000 })).map((r) => r.id);
    const open = await ids(true);
    expect(open.indexOf(urgent)).toBeLessThan(open.indexOf(first));
    await decide(first, null);
    expect(await ids(true)).not.toContain(first);
    expect((await ids(false))[0]).toBe(first);
    expect((await getReport(db, urgent))!.others).toMatchObject([
      { id: first, status: "no_action" },
    ]);
  });
});

describe("hiding a home", () => {
  it("keeps it hidden until we take it back", async () => {
    const id = await file(`/homes/${home.id}`);
    await decide(id, "home_hidden");
    expect(await homeRow()).toMatchObject({ status: "paused" });
    const publish = () =>
      publishHome(db, {
        ownerId: host.id,
        listingId: home.id,
        photosRequired: false,
      });
    await expect(publish()).rejects.toMatchObject({ code: "FORBIDDEN" });

    await liftMeasure(db, { reportId: id, staffId: staff.id });
    // The owner decides when it's public again; the rules for that apply.
    expect(await homeRow()).toMatchObject({
      status: "paused",
      moderationHiddenAt: null,
    });
    await expect(publish()).rejects.not.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      liftMeasure(db, { reportId: id, staffId: staff.id }),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });
  });

  it("doesn't come back with a membership", async () => {
    await db
      .update(listings)
      .set({ status: "paused", membershipPausedAt: NOW })
      .where(eq(listings.id, home.id));
    await decide(await file(`/homes/${home.id}`), "home_hidden");
    expect((await homeRow()).membershipPausedAt).toBeNull();
  });

  it("stays while another report still asks for it", async () => {
    const [one, two] = [
      await file(`/homes/${home.id}`),
      await file(`/homes/${home.id}`),
    ];
    await decide(one, "home_hidden");
    await decide(two, "home_hidden");
    // Both at once: exactly the last one brings it back.
    await Promise.all(
      [one, two].map((reportId) =>
        liftMeasure(db, { reportId, staffId: staff.id }),
      ),
    );
    expect((await homeRow()).moderationHiddenAt).toBeNull();
  });
});

describe("suspending an account", () => {
  it("signs them out, ends what hasn't started, and can be taken back", async () => {
    const agreed = await ask(30);
    await acceptExchange(db, {
      exchangeId: agreed.exchangeId,
      memberId: host.id,
      now: NOW,
    });
    await ask(60);
    await db.insert(sessions).values({
      userId: host.id,
      token: randomUUID(),
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    const id = await file(`/homes/${home.id}`);
    expect((await getReport(db, id))!.member).toMatchObject({
      name: "Vlad",
      publicHomes: 1,
      comingStays: 1,
    });

    expect(await decide(id, "account_suspended")).toEqual({
      suspendedId: host.id,
    });
    expect((await userRow(host.id)).status).toBe("suspended");
    expect(
      await db.select().from(sessions).where(eq(sessions.userId, host.id)),
    ).toEqual([]);
    const { rows } = await db.execute<{ status: string; close_reason: string }>(
      `select status, close_reason from exchanges where host_id = '${host.id}' order by created_at`,
    );
    expect(rows).toMatchObject([
      {
        status: "cancelled",
        // Read by the guest, who shouldn't learn about the suspension.
        close_reason: "Their Swapyx account is no longer active.",
      },
      { status: "declined" },
    ]);

    await liftMeasure(db, { reportId: id, staffId: staff.id });
    expect((await userRow(host.id)).status).toBe("active");
  });

  it("also stops a member who is closing their account", async () => {
    await closeAccount(db, { userId: host.id, now: NOW });
    await decide(await file(`/homes/${home.id}`), "account_suspended");
    expect(await userRow(host.id)).toMatchObject({
      status: "suspended",
      deleteAfter: null,
    });
  });
});
