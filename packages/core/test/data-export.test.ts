import {
  accounts,
  contentReports,
  passkeys,
  pointsLedger,
  reviews,
  sessions,
  twoFactors,
  userBlocks,
  userPrivate,
  userProfiles,
} from "@swapyx/db";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { acceptExchange, exportMemberData, requestExchange } from "../src";
import { createListing, createUser, day, db, NOTE, NOW } from "./helpers";

async function memberWithEverything() {
  const ana = await createUser("Ana", 5_000);
  const joao = await createUser("João");
  const home = await createListing(joao.id);
  await createListing(ana.id, { city: "Cluj-Napoca" });
  await db
    .insert(userPrivate)
    .values({ userId: ana.id, legalName: "Ana Maria Pop" });
  await db.insert(accounts).values({
    userId: ana.id,
    providerId: "credential",
    accountId: ana.id,
    password: "SECRET-hash",
    accessToken: "SECRET-access",
  });
  await db.insert(sessions).values({
    userId: ana.id,
    token: `SECRET-${ana.id}`,
    expiresAt: NOW,
    userAgent: "A browser",
  });
  await db
    .insert(twoFactors)
    .values({ userId: ana.id, secret: "SECRET", backupCodes: "SECRET" });
  await db.insert(passkeys).values({
    userId: ana.id,
    name: "My phone",
    publicKey: "SECRET-key",
    credentialID: `SECRET-${ana.id}`,
    counter: 0,
    deviceType: "multiDevice",
    backedUp: true,
  });
  const { exchangeId } = await requestExchange(db, {
    kind: "points",
    requesterId: ana.id,
    hostListingId: home.id,
    checkIn: day(2),
    checkOut: day(12),
    message: NOTE,
    now: NOW,
  });
  await acceptExchange(db, {
    exchangeId,
    memberId: joao.id,
    offerNumber: 1,
    now: NOW,
  });
  return { ana, joao, exchangeId };
}

describe("downloading your data", () => {
  it("has what the member knows, and nothing that opens the account", async () => {
    const { ana } = await memberWithEverything();
    const data = await exportMemberData(db, { userId: ana.id, now: NOW });
    expect(data).toMatchObject({
      exportedAt: NOW.toISOString(),
      account: { email: ana.email },
      profile: { display_name: "Ana" },
      personalInfo: { legal_name: "Ana Maria Pop" },
      waysToSignIn: [
        { type: "credential" },
        { type: "passkey", name: "My phone" },
      ],
      devices: [{ user_agent: "A browser" }],
      homes: [{ city: "Cluj-Napoca", photos: [], closedDates: [] }],
      swaps: [
        {
          status: "confirmed",
          youAre: "guest",
          with: "João",
          offers: [{ byYou: true, checkIn: day(2), checkOut: day(12) }],
        },
      ],
      securityActivity: [{ type: "data_export_requested" }],
      dataRequests: [{ kind: "export", status: "completed" }],
    });
    expect(data.messages).toContainEqual(
      expect.objectContaining({ from: "you", text: NOTE }),
    );
    const ledger = await db.$count(
      pointsLedger,
      eq(pointsLedger.userId, ana.id),
    );
    expect(data.pointsHistory).toHaveLength(ledger);
    expect(JSON.stringify(data)).not.toMatch(/SECRET/);
  });

  it("keeps other members' secrets: hidden reviews, reports, blocks", async () => {
    const { ana, joao, exchangeId } = await memberWithEverything();
    const review = {
      exchangeId,
      authorId: joao.id,
      subjectId: ana.id,
      rating: 2,
      body: "HIDDEN until both have written one, says the rule.",
    };
    await db.insert(reviews).values(review);
    await db.insert(contentReports).values({
      reporterId: joao.id,
      reporterName: "HIDDEN reporter",
      reporterEmail: "hidden@example.com",
      category: "other_rules_breach",
      targetUrl: "https://swapyx.test/HIDDEN",
      reportedId: ana.id,
      explanation: "HIDDEN explanation",
      goodFaith: true,
    });
    await db
      .insert(userBlocks)
      .values({ blockerId: joao.id, blockedId: ana.id });
    const read = () => exportMemberData(db, { userId: ana.id, now: NOW });
    const before = await read();
    expect(JSON.stringify(before)).not.toMatch(/HIDDEN/i);
    expect(before.membersYouBlocked).toEqual([]);

    await db
      .update(reviews)
      .set({ publishedAt: NOW })
      .where(eq(reviews.exchangeId, exchangeId));
    expect((await read()).reviewsReceived).toMatchObject([{ rating: 2 }]);
  });

  it("has nothing about anyone else's private details", async () => {
    const { ana, joao } = await memberWithEverything();
    await db
      .insert(userPrivate)
      .values({ userId: joao.id, phone: "+351 912 000 111" });
    await db
      .update(userProfiles)
      .set({ bio: "Bio of João" })
      .where(eq(userProfiles.userId, joao.id));
    const text = JSON.stringify(
      await exportMemberData(db, { userId: ana.id, now: NOW }),
    );
    expect(text).not.toContain(joao.email);
    expect(text).not.toContain("+351 912 000 111");
  });

  it("covers every table that points to a member", async () => {
    const { rows } = await db.execute<{ name: string }>(sql`
      select distinct c.conrelid::regclass::text as name
      from pg_constraint c
      where c.contype = 'f' and c.confrelid = 'users'::regclass
      order by 1
    `);
    expect(rows.map((row) => row.name)).toEqual(
      [
        "accounts",
        "billing_checkouts",
        // Closed dates of their homes; stays come with the swaps.
        "calendar_entries",
        "content_reports",
        "contract_withdrawals",
        "conversation_participants",
        "data_requests",
        "email_deliveries",
        // Each step of a swap: its offers, answer and end are in the swaps.
        "exchange_events",
        "exchange_offers",
        "exchanges",
        "home_checks",
        "identity_verifications",
        "legal_acceptances",
        "listings",
        "membership_bonuses",
        "messages",
        "notification_preferences",
        "passkeys",
        "points_accounts",
        "points_holds",
        "points_ledger",
        "reviews",
        "security_events",
        "sessions",
        "subscriptions",
        // Only secrets; the account says whether it is on.
        "two_factors",
        "user_blocks",
        "user_preferences",
        "user_private",
        "user_profiles",
      ].sort(),
    );
  });
});
