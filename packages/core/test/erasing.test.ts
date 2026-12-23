import {
  billingCheckouts,
  contentReports,
  emailDeliveries,
  exchanges,
  homeCheckPhotos,
  homeChecks,
  identityVerifications,
  listingPhotos,
  listings,
  messages,
  pointsLedger,
  sessions,
  userPrivate,
  userProfiles,
  users,
  waitlistSignups,
} from "@swapyx/db";
import { eq, inArray, sql } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  acceptExchange,
  closeAccount,
  eraseClosedAccounts,
  proposeDates,
  reopenAccount,
  requestExchange,
  sendMessage,
  type ErasedElsewhere,
} from "../src";
import { createListing, createUser, day, db, NOTE, NOW } from "./helpers";

const LATER = new Date(NOW.getTime() + 31 * 86_400_000);
afterEach(() => vi.restoreAllMocks());
// The database is shared: accounts other test files closed would count too.
beforeAll(async () => {
  while ((await erase()) > 0);
});

const erase = (
  eraseElsewhere: (data: ErasedElsewhere) => Promise<void> = async () => {},
  now = LATER,
) => eraseClosedAccounts(db, { eraseElsewhere, now });

const load = async (id: string) =>
  (await db.select().from(users).where(eq(users.id, id)))[0];

const close = (userId: string) => closeAccount(db, { userId, now: NOW });

const addPhoto = (listingId: string) =>
  db.insert(listingPhotos).values({
    listingId,
    position: 0,
    largeUrl: `https://photos.test/${listingId}-large.webp`,
    cardUrl: `https://photos.test/${listingId}-card.webp`,
    width: 2000,
    height: 1500,
  });

const request = async (guestId: string, hostListingId: string) =>
  (
    await requestExchange(db, {
      kind: "points",
      requesterId: guestId,
      hostListingId,
      checkIn: day(2),
      checkOut: day(12),
      message: NOTE,
      now: NOW,
    })
  ).exchangeId;

/** Every column with a foreign key to this table, as "table.column". */
async function columnsPointingTo(table: string): Promise<string[]> {
  const { rows } = await db.execute<{ name: string }>(sql`
    select c.conrelid::regclass::text || '.' || a.attname as name
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = ${table}::regclass
    order by 1
  `);
  return rows.map(({ name }) => name).sort();
}

describe("erasing closed accounts", () => {
  it("knows every place that points to a member or a home", async () => {
    // A new column fails here. Decide in src/erasing.ts what happens to it
    // when the account goes, and when an emptied row stays; then list it.
    expect(await columnsPointingTo("users")).toEqual(
      [
        // Deleted.
        "accounts.user_id",
        "data_requests.user_id",
        "email_deliveries.user_id",
        "legal_acceptances.user_id",
        "notification_preferences.user_id",
        "passkeys.user_id",
        "security_events.user_id",
        "sessions.user_id",
        "subscriptions.user_id",
        "two_factors.user_id",
        "user_blocks.blocked_id",
        "user_blocks.blocker_id",
        "user_preferences.user_id",
        "user_private.user_id",
        "user_profiles.user_id",
        // Deleted, or emptied if they had an exchange.
        "listings.owner_id",
        // Kept without the link to the member.
        "billing_checkouts.user_id",
        "contract_withdrawals.user_id",
        "identity_verifications.user_id",
        "membership_bonuses.user_id",
        // Kept, linked to the emptied row.
        "calendar_entries.guest_id",
        "content_reports.decided_by",
        "contract_withdrawals.handled_by",
        "content_reports.reported_id",
        "content_reports.reporter_id",
        "conversation_participants.user_id",
        // Of the staff member who answered.
        "home_checks.decided_by",
        "exchange_events.actor_id",
        "exchange_offers.proposer_id",
        "exchanges.cancelled_by",
        "exchanges.host_id",
        "exchanges.requester_id",
        "messages.sender_id",
        "points_accounts.user_id",
        "points_holds.user_id",
        "points_ledger.user_id",
        "reviews.author_id",
        "reviews.subject_id",
      ].sort(),
    );
    expect(await columnsPointingTo("listings")).toEqual(
      [
        // Deleted, but the stays of an emptied home are kept.
        "calendar_entries.listing_id",
        "home_checks.listing_id",
        "listing_photos.listing_id",
        // Kept.
        "content_reports.listing_id",
        "exchanges.host_listing_id",
        "exchanges.requester_listing_id",
        "reviews.listing_id",
      ].sort(),
    );
  });

  it("deletes everything of a member without exchanges", async () => {
    const leaving = await createUser("Greta", 500);
    const home = await createListing(leaving.id);
    await addPhoto(home.id);
    await db
      .update(userProfiles)
      .set({ avatarUrl: "https://photos.test/avatar.webp" })
      .where(eq(userProfiles.userId, leaving.id));
    await db.insert(billingCheckouts).values({
      userId: leaving.id,
      item: "pro_monthly",
      amount: 900,
      currency: "eur",
      immediateAccessAt: NOW,
    });
    await db.insert(identityVerifications).values({
      userId: leaving.id,
      kind: "identity",
      provider: "stripe",
      providerRef: leaving.id,
    });
    await db.insert(emailDeliveries).values({
      dedupeKey: leaving.id,
      toEmail: leaving.email,
      template: "code",
      subject: "Your code",
    });
    await db.insert(waitlistSignups).values({
      email: leaving.email,
      name: "Greta",
      hasHome: false,
      cityWishlist: [],
      stayLength: "1_to_3_months",
    });
    await close(leaving.id);

    const elsewhere = vi.fn(async () => {});
    // The 30 days aren't over.
    expect(await erase(elsewhere, NOW)).toBe(0);
    expect(await erase(elsewhere)).toBe(1);
    expect(elsewhere).toHaveBeenCalledExactlyOnceWith({
      stripeCustomerId: null,
      files: [
        `https://photos.test/${home.id}-large.webp`,
        `https://photos.test/${home.id}-card.webp`,
        "https://photos.test/avatar.webp",
      ],
    });

    expect(await load(leaving.id)).toBeUndefined();
    for (const { rows } of [
      await db.execute(sql`select 1 from listings where id = ${home.id}`),
      await db.execute(
        sql`select 1 from email_deliveries where to_email = ${leaving.email}`,
      ),
      await db.execute(
        sql`select 1 from waitlist_signups where email = ${leaving.email}`,
      ),
    ]) {
      expect(rows).toEqual([]);
    }
    const [check] = await db
      .select()
      .from(identityVerifications)
      .where(eq(identityVerifications.providerRef, leaving.id));
    expect(check!.userId).toBeNull();
  });

  it("empties the account and home that exchanges point to", async () => {
    const leaving = await createUser("Greta", 5000);
    const other = await createUser("Ana", 5000);
    const home = await createListing(leaving.id, {
      title: "Greta's flat",
      description: "Ring at Muster",
      latitude: 3871000,
      longitude: -914000,
    });
    const unused = await createListing(leaving.id);
    await addPhoto(home.id);
    await db
      .update(listings)
      .set({ verifiedAt: NOW })
      .where(eq(listings.id, home.id));
    const [check] = await db
      .insert(homeChecks)
      .values({ listingId: home.id, status: "verified", code: "ACDEFH" })
      .returning({ id: homeChecks.id });
    await db.insert(homeCheckPhotos).values({
      checkId: check!.id,
      kind: "door",
      image: Buffer.from("photo"),
    });
    await db
      .insert(userPrivate)
      .values({ userId: leaving.id, phone: "+40700000000" });
    await db.insert(sessions).values({
      userId: leaving.id,
      token: leaving.id,
      expiresAt: LATER,
    });
    const exchangeId = await request(other.id, home.id);
    for (const [offerNumber, memberId, start] of [
      [1, leaving.id, 3],
      [2, other.id, 4],
    ] as const) {
      await proposeDates(db, {
        exchangeId,
        memberId,
        offerNumber,
        checkIn: day(start),
        checkOut: day(start + 10),
        note: "How about these dates?",
        now: NOW,
      });
    }
    // Changed after her name was written in the conversation.
    await db
      .update(userProfiles)
      .set({ displayName: "Margareta" })
      .where(eq(userProfiles.userId, leaving.id));
    await close(leaving.id);
    expect(await erase()).toBe(1);

    expect(await load(leaving.id)).toMatchObject({
      status: "erased",
      email: `${leaving.id}@erased.invalid`,
      name: "",
      deleteAfter: null,
    });
    const homes = await db
      .select()
      .from(listings)
      .where(inArray(listings.id, [home.id, unused.id]));
    expect(homes).toHaveLength(1);
    expect(homes[0]).toMatchObject({
      status: "archived",
      title: "Lisbon",
      city: "Lisbon",
      description: "",
      streetAddress: null,
      latitude: null,
      longitude: null,
      verifiedAt: null,
    });
    expect(
      await db
        .select()
        .from(homeChecks)
        .where(eq(homeChecks.listingId, home.id)),
    ).toEqual([]);
    expect(
      await db
        .select({ id: homeCheckPhotos.id })
        .from(homeCheckPhotos)
        .where(eq(homeCheckPhotos.checkId, check!.id)),
    ).toEqual([]);
    for (const table of [userProfiles, userPrivate, sessions]) {
      expect(
        await db.select().from(table).where(eq(table.userId, leaving.id)),
      ).toEqual([]);
    }
    expect(
      await db
        .select()
        .from(listingPhotos)
        .where(eq(listingPhotos.listingId, home.id)),
    ).toEqual([]);

    // What the other member took part in stays, without the name.
    expect(
      await db.select().from(exchanges).where(eq(exchanges.id, exchangeId)),
    ).toHaveLength(1);
    expect(
      await db
        .select()
        .from(pointsLedger)
        .where(eq(pointsLedger.userId, leaving.id)),
    ).not.toEqual([]);
    const { rows } = await db.execute<{ body: string }>(sql`
      select m.body from ${messages} m
      join conversations c on c.id = m.conversation_id
      where c.exchange_id = ${exchangeId} order by m.seq
    `);
    const bodies = rows.map(({ body }) => body);
    expect(bodies).toContain("How about these dates?");
    expect(bodies.filter((body) => body.includes(" suggested "))).toEqual([
      expect.stringMatching(/^A member suggested other dates: /),
      expect.stringMatching(/^Ana suggested other dates: /),
    ]);
    const { rows: talks } = await db.execute<{ id: string }>(
      sql`select id from conversations where exchange_id = ${exchangeId}`,
    );
    await expect(
      sendMessage(db, {
        conversationId: talks[0]!.id,
        senderId: other.id,
        body: "Are you there?",
        clientId: "after-erasing",
      }),
    ).rejects.toMatchObject({ code: "BLOCKED" });
    expect(await erase()).toBe(0);
  });

  it("waits for a stay that has started", async () => {
    const leaving = await createUser("Greta", 5000);
    const host = await createUser("Ana");
    const home = await createListing(host.id);
    const exchangeId = await request(leaving.id, home.id);
    await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
    await closeAccount(db, {
      userId: leaving.id,
      now: new Date(NOW.getTime() + 3 * 86_400_000),
    });
    const later = new Date(LATER.getTime() + 5 * 86_400_000);
    expect(await erase(undefined, later)).toBe(0);
    await db
      .update(exchanges)
      .set({ status: "completed", completedAt: later })
      .where(eq(exchanges.id, exchangeId));
    expect(await erase(undefined, later)).toBe(1);
  });

  it("waits for an open report about the member or their home", async () => {
    const leaving = await createUser("Greta");
    const home = await createListing(leaving.id);
    const report = {
      reporterName: "Ana",
      reporterEmail: "ana@test.swapyx.com",
      category: "safety_risk" as const,
      targetUrl: "https://swapyx.test/homes/1",
      explanation: "Not a real home.",
      goodFaith: true,
    };
    await db.insert(contentReports).values([
      { ...report, reportedId: leaving.id },
      { ...report, listingId: home.id },
    ]);
    await close(leaving.id);
    const decide = (column: "reportedId" | "listingId", id: string) =>
      db
        .update(contentReports)
        .set({ status: "no_action", decidedAt: new Date() })
        .where(eq(contentReports[column], id));
    expect(await erase()).toBe(0);
    await decide("reportedId", leaving.id);
    expect(await erase()).toBe(0);
    await decide("listingId", home.id);
    expect(await erase()).toBe(1);
  });

  it("changes nothing when a file or Stripe fails, and goes on", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const [first, second, stays] = [
      await createUser("Greta"),
      await createUser("Mira"),
      await createUser("Ana"),
    ];
    const home = await createListing(first.id);
    await addPhoto(home.id);
    for (const { id } of [first, second, stays]) await close(id);
    await reopenAccount(db, { userId: stays.id });

    expect(
      await erase(async ({ files }) => {
        if (files.length > 0) throw new Error("Storage is down");
      }),
    ).toBe(1);
    expect(await load(first.id)).toMatchObject({ status: "pending_deletion" });
    expect(await load(second.id)).toBeUndefined();
    expect(log.mock.calls[0]![0]).toContain("Storage is down");
    expect(await erase()).toBe(1);
    expect(await load(first.id)).toBeUndefined();
    expect(await load(stays.id)).toMatchObject({ status: "active" });
  });

  it("erases each account once when two runs overlap", async () => {
    for (const name of ["Greta", "Mira", "Tom"]) {
      await close((await createUser(name)).id);
    }
    const elsewhere = vi.fn(
      () => new Promise<void>((resolve) => setTimeout(resolve, 20)),
    );
    const done = await Promise.all([erase(elsewhere), erase(elsewhere)]);
    expect(done[0]! + done[1]!).toBe(3);
    expect(elsewhere).toHaveBeenCalledTimes(3);
  });
});
