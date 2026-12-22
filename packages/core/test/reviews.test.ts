import {
  calendarEntries,
  conversations,
  exchanges,
  listings,
  messages,
  outboxEvents,
  reviews,
} from "@swapyx/db";
import { and, eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  acceptExchange,
  completeFinishedExchanges,
  getExchangeReviews,
  listListingReviews,
  listReviewsAbout,
  pendingReviews,
  publishDueReviews,
  ratingSummary,
  REMOVED,
  requestExchange,
  respondToReview,
  submitReview,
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

const DAY = 86_400_000;
const GOOD =
  "Lovely home, the desk by the window was perfect for calls. Would swap again.";
const FINE =
  "Easy guest, left the flat tidy and watered the plants. Thank you!";

/** A points stay or a reciprocal swap, already accepted. */
async function confirmedSwap(kind: "points" | "reciprocal" = "points") {
  const host = await createUser("Ana", 0);
  const guest = await createUser("Mira", 2000);
  const hostHome = await createListing(host.id);
  const guestHome =
    kind === "reciprocal"
      ? await createListing(guest.id, {
          city: "Cluj-Napoca",
          countryCode: "RO",
        })
      : null;
  const { exchangeId } = await requestExchange(db, {
    requesterId: guest.id,
    hostListingId: hostHome.id,
    kind,
    checkIn: day(30),
    checkOut: day(44),
    ...(guestHome
      ? {
          requesterListingId: guestHome.id,
          hostCheckIn: day(50),
          hostCheckOut: day(60),
        }
      : {}),
    message: NOTE,
    now: NOW,
  });
  await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
  return { host, guest, hostHome, guestHome, exchangeId };
}

/** Marks just this exchange completed, at `completedAt`. */
async function completedSwap(
  kind: "points" | "reciprocal" = "points",
  completedAt = new Date(),
) {
  const swap = await confirmedSwap(kind);
  await db
    .update(exchanges)
    .set({ status: "completed", completedAt })
    .where(eq(exchanges.id, swap.exchangeId));
  return swap;
}

const reviewsOf = (exchangeId: string) =>
  db.select().from(reviews).where(eq(reviews.exchangeId, exchangeId));

async function systemMessages(exchangeId: string) {
  const rows = await db
    .select({ body: messages.body })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(
      and(
        eq(conversations.exchangeId, exchangeId),
        eq(messages.kind, "system"),
      ),
    );
  return rows.map((r) => r.body);
}

describe("writing a review", () => {
  it("only after the stay is over", async () => {
    const s = await confirmedSwap();
    await expect(
      submitReview(db, {
        exchangeId: s.exchangeId,
        authorId: s.guest.id,
        rating: 5,
        body: GOOD,
      }),
    ).rejects.toMatchObject({ code: "INVALID" });
  });

  it("sets completedAt when the daily job completes a swap", async () => {
    const s = await confirmedSwap();
    await completeFinishedExchanges(db, day(44));
    const [row] = await db
      .select()
      .from(exchanges)
      .where(eq(exchanges.id, s.exchangeId));
    expect(row!.status).toBe("completed");
    expect(row!.completedAt).toBeInstanceOf(Date);
    const state = await getExchangeReviews(db, {
      exchangeId: s.exchangeId,
      viewerId: s.guest.id,
    });
    expect(state.canWrite).toBe(true);
  });

  it("only by the two members", async () => {
    const s = await completedSwap();
    const stranger = await createUser("Stranger");
    await expect(
      submitReview(db, {
        exchangeId: s.exchangeId,
        authorId: stranger.id,
        rating: 1,
        body: GOOD,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("closes 14 days after the swap completed", async () => {
    const s = await completedSwap("points", new Date(Date.now() - 15 * DAY));
    await expect(
      submitReview(db, {
        exchangeId: s.exchangeId,
        authorId: s.guest.id,
        rating: 4,
        body: GOOD,
      }),
    ).rejects.toMatchObject({ code: "REVIEW_CLOSED" });
  });

  it("writes once, even on a double submit", async () => {
    const s = await completedSwap();
    const input = {
      exchangeId: s.exchangeId,
      authorId: s.guest.id,
      rating: 5,
      body: GOOD,
    };
    const { ok, codes } = await settle([
      submitReview(db, input),
      submitReview(db, input),
    ]);
    expect(ok).toHaveLength(1);
    expect(codes).toEqual(["ALREADY_REVIEWED"]);
    expect(await reviewsOf(s.exchangeId)).toHaveLength(1);
  });

  it.each([
    ["no stars", { rating: 0 }],
    ["half a star", { rating: 4.5 }],
    ["six stars", { rating: 6 }],
    ["a bad sub-rating", { ratings: { communication: 9 } }],
    ["too short", { body: "Nice." }],
    ["too long", { body: "a".repeat(2001) }],
  ])("refuses %s", async (_name, overrides) => {
    const s = await completedSwap();
    await expect(
      submitReview(db, {
        exchangeId: s.exchangeId,
        authorId: s.guest.id,
        rating: 5,
        body: GOOD,
        ...overrides,
      }),
    ).rejects.toMatchObject({ code: "INVALID" });
  });

  it("asks a points guest about the home, and its host about the guest", async () => {
    const s = await completedSwap();
    // The host never stayed anywhere: no home questions for them.
    await expect(
      submitReview(db, {
        exchangeId: s.exchangeId,
        authorId: s.host.id,
        rating: 5,
        ratings: { workspace: 5 },
        body: FINE,
      }),
    ).rejects.toMatchObject({ code: "INVALID" });
    // The guest didn't host: no guest questions for them.
    await expect(
      submitReview(db, {
        exchangeId: s.exchangeId,
        authorId: s.guest.id,
        rating: 5,
        ratings: { houseRules: 5 },
        body: GOOD,
      }),
    ).rejects.toMatchObject({ code: "INVALID" });

    await submitReview(db, {
      exchangeId: s.exchangeId,
      authorId: s.guest.id,
      rating: 5,
      ratings: { accuracy: 5, cleanliness: 4, workspace: 5, communication: 5 },
      body: GOOD,
    });
    await submitReview(db, {
      exchangeId: s.exchangeId,
      authorId: s.host.id,
      rating: 5,
      ratings: { care: 5, houseRules: 5, communication: 4 },
      body: FINE,
    });
    const rows = await reviewsOf(s.exchangeId);
    expect(rows.find((r) => r.authorId === s.guest.id)).toMatchObject({
      subjectId: s.host.id,
      listingId: s.hostHome.id,
    });
    expect(rows.find((r) => r.authorId === s.host.id)).toMatchObject({
      subjectId: s.guest.id,
      listingId: null,
    });
  });

  it("in a reciprocal swap, each reviews the other's home and stay", async () => {
    const s = await completedSwap("reciprocal");
    const state = await getExchangeReviews(db, {
      exchangeId: s.exchangeId,
      viewerId: s.host.id,
    });
    expect(state.rates).toEqual({ home: true, guest: true });
    await submitReview(db, {
      exchangeId: s.exchangeId,
      authorId: s.host.id,
      rating: 4,
      ratings: { workspace: 3, care: 5 },
      body: FINE,
    });
    const [row] = await reviewsOf(s.exchangeId);
    expect(row).toMatchObject({
      subjectId: s.guest.id,
      listingId: s.guestHome!.id,
    });
  });

  it("removes contact details from the public text", async () => {
    const s = await completedSwap();
    await submitReview(db, {
      exchangeId: s.exchangeId,
      authorId: s.guest.id,
      rating: 5,
      body: `${GOOD} Write me at mira@example.com or +40 722 123 456.`,
    });
    const [row] = await reviewsOf(s.exchangeId);
    expect(row!.body).not.toContain("example.com");
    expect(row!.body).not.toContain("722");
    expect(row!.body).toContain(REMOVED);
  });
});

describe("the double-blind reveal", () => {
  it("hides the first review until the other is written, then shows both", async () => {
    const s = await completedSwap();
    const first = await submitReview(db, {
      exchangeId: s.exchangeId,
      authorId: s.guest.id,
      rating: 2,
      body: GOOD,
      privateNote: "The shower drain was slow, worth a plumber.",
    });
    expect(first.published).toBe(false);

    // The host knows a review exists, but can't read it.
    const hostView = await getExchangeReviews(db, {
      exchangeId: s.exchangeId,
      viewerId: s.host.id,
    });
    expect(hostView).toMatchObject({ theirsWritten: true, theirs: null });
    expect(hostView.canWrite).toBe(true);
    // Nor can anyone else.
    expect((await listReviewsAbout(db, { userId: s.host.id })).reviews).toEqual(
      [],
    );
    // The author sees their own, marked as not yet public.
    const guestView = await getExchangeReviews(db, {
      exchangeId: s.exchangeId,
      viewerId: s.guest.id,
    });
    expect(guestView.mine).toMatchObject({ rating: 2, published: false });
    expect(guestView.canWrite).toBe(false);

    const second = await submitReview(db, {
      exchangeId: s.exchangeId,
      authorId: s.host.id,
      rating: 5,
      body: FINE,
    });
    expect(second.published).toBe(true);
    expect(
      (await reviewsOf(s.exchangeId)).every((r) => r.publishedAt !== null),
    ).toBe(true);

    const after = await getExchangeReviews(db, {
      exchangeId: s.exchangeId,
      viewerId: s.host.id,
    });
    expect(after.theirs).toMatchObject({
      rating: 2,
      authorName: "Mira",
      privateNote: "The shower drain was slow, worth a plumber.",
    });
    const texts = await systemMessages(s.exchangeId);
    expect(texts.some((t) => t.startsWith("A review was written"))).toBe(true);
    expect(texts.some((t) => t.includes("now public"))).toBe(true);
  });

  it("publishes both when the two members send at the same moment", async () => {
    for (let round = 0; round < 5; round++) {
      const s = await completedSwap();
      const { ok } = await settle([
        submitReview(db, {
          exchangeId: s.exchangeId,
          authorId: s.guest.id,
          rating: 5,
          body: GOOD,
        }),
        submitReview(db, {
          exchangeId: s.exchangeId,
          authorId: s.host.id,
          rating: 5,
          body: FINE,
        }),
      ]);
      expect(ok).toHaveLength(2);
      const rows = await reviewsOf(s.exchangeId);
      expect(rows.every((r) => r.publishedAt !== null)).toBe(true);
    }
  });

  it("publishes a lone review when the window closes, exactly once", async () => {
    const completedAt = new Date(Date.now() - 2 * DAY);
    const s = await completedSwap("points", completedAt);
    const { reviewId } = await submitReview(db, {
      exchangeId: s.exchangeId,
      authorId: s.guest.id,
      rating: 4,
      body: GOOD,
    });

    // Not yet: 13 days after completion.
    await publishDueReviews(db, new Date(completedAt.getTime() + 13 * DAY));
    expect((await reviewsOf(s.exchangeId))[0]!.publishedAt).toBeNull();

    const later = new Date(completedAt.getTime() + 14 * DAY + 60_000);
    const runs = await Promise.all([
      publishDueReviews(db, later),
      publishDueReviews(db, later),
    ]);
    expect((await reviewsOf(s.exchangeId))[0]!.publishedAt).not.toBeNull();
    expect(runs.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(1);
    const events = await db
      .select()
      .from(outboxEvents)
      .where(
        and(
          eq(outboxEvents.topic, "review.published"),
          sql`${outboxEvents.payload}->>'exchangeId' = ${s.exchangeId}`,
        ),
      );
    expect(events).toHaveLength(1);
    expect(events[0]!.payload).toMatchObject({ reviewIds: [reviewId] });

    // And the host can no longer write one.
    await expect(
      submitReview(db, {
        exchangeId: s.exchangeId,
        authorId: s.host.id,
        rating: 1,
        body: FINE,
        now: later,
      }),
    ).rejects.toMatchObject({ code: "REVIEW_CLOSED" });
  });
});

describe("after publication", () => {
  async function publishedPair() {
    const s = await completedSwap();
    const a = await submitReview(db, {
      exchangeId: s.exchangeId,
      authorId: s.guest.id,
      rating: 4,
      ratings: { workspace: 3, communication: 5 },
      body: GOOD,
      privateNote: "Spare key is still in my bag, posting it back.",
    });
    const b = await submitReview(db, {
      exchangeId: s.exchangeId,
      authorId: s.host.id,
      rating: 5,
      ratings: { care: 5 },
      body: FINE,
    });
    return { ...s, guestReviewId: a.reviewId, hostReviewId: b.reviewId };
  }

  it("lists public reviews of a member and a home, without private notes", async () => {
    const s = await publishedPair();
    const about = await listReviewsAbout(db, { userId: s.host.id });
    expect(about.reviews).toHaveLength(1);
    expect(about.reviews[0]).toMatchObject({ authorName: "Mira", rating: 4 });
    expect(about.reviews[0]).not.toHaveProperty("privateNote");
    const home = await listListingReviews(db, { listingId: s.hostHome.id });
    expect(home.reviews.map((r) => r.id)).toEqual([s.guestReviewId]);
  });

  it("pages newest first", async () => {
    const host = await createUser("Busy host");
    const home = await createListing(host.id);
    // Three published reviews about one host, written directly.
    for (let i = 0; i < 3; i++) {
      const guest = await createUser(`Guest ${i}`);
      const [ex] = await db
        .insert(exchanges)
        .values({
          kind: "reciprocal",
          status: "completed",
          completedAt: new Date(),
          requesterId: guest.id,
          hostId: host.id,
          hostListingId: home.id,
          requesterListingId: (await createListing(guest.id)).id,
          expiresAt: new Date(),
        })
        .returning();
      // A completed swap always has its confirmed stay on the calendar.
      await db.insert(calendarEntries).values({
        listingId: home.id,
        kind: "stay",
        status: "confirmed",
        checkIn: day(200 + i * 20),
        checkOut: day(210 + i * 20),
        exchangeId: ex!.id,
        guestId: guest.id,
      });
      await db.insert(reviews).values({
        exchangeId: ex!.id,
        authorId: guest.id,
        subjectId: host.id,
        listingId: home.id,
        rating: 3 + (i % 3),
        body: GOOD,
        publishedAt: new Date(Date.now() - i * DAY),
      });
    }
    const first = await listReviewsAbout(db, { userId: host.id, limit: 2 });
    expect(first.reviews.map((r) => r.authorName)).toEqual([
      "Guest 0",
      "Guest 1",
    ]);
    const second = await listReviewsAbout(db, {
      userId: host.id,
      limit: 2,
      before: first.next!,
    });
    expect(second.reviews.map((r) => r.authorName)).toEqual(["Guest 2"]);
    expect(second.next).toBeNull();
    expect(await ratingSummary(db, { userId: host.id })).toMatchObject({
      count: 3,
      average: 4,
    });
  });

  it("averages only published reviews", async () => {
    const s = await publishedPair();
    expect(await ratingSummary(db, { listingId: s.hostHome.id })).toEqual({
      count: 1,
      average: 4,
      averages: {
        accuracy: null,
        cleanliness: null,
        workspace: 3,
        care: null,
        houseRules: null,
        communication: 5,
      },
    });
    const lone = await completedSwap();
    await submitReview(db, {
      exchangeId: lone.exchangeId,
      authorId: lone.guest.id,
      rating: 1,
      body: GOOD,
    });
    expect(
      await ratingSummary(db, { listingId: lone.hostHome.id }),
    ).toMatchObject({ count: 0, average: null });
  });

  it("lets the member reviewed answer once, publicly", async () => {
    const s = await publishedPair();
    await expect(
      respondToReview(db, {
        reviewId: s.guestReviewId,
        subjectId: s.guest.id, // the author, not the subject
        body: "Thanks!",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await respondToReview(db, {
      reviewId: s.guestReviewId,
      subjectId: s.host.id,
      body: "Thanks Mira! New chair arrives next week.",
    });
    await expect(
      respondToReview(db, {
        reviewId: s.guestReviewId,
        subjectId: s.host.id,
        body: "Again",
      }),
    ).rejects.toMatchObject({ code: "ALREADY_REVIEWED" });
    const { reviews: list } = await listReviewsAbout(db, { userId: s.host.id });
    expect(list[0]!.response).toBe("Thanks Mira! New chair arrives next week.");
  });

  it("can't answer a review that is still hidden", async () => {
    const s = await completedSwap();
    const { reviewId } = await submitReview(db, {
      exchangeId: s.exchangeId,
      authorId: s.guest.id,
      rating: 3,
      body: GOOD,
    });
    await expect(
      respondToReview(db, { reviewId, subjectId: s.host.id, body: "Hm." }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("reminders", () => {
  it("lists swaps the member still has to review, until the window closes", async () => {
    const s = await completedSwap("points", new Date(Date.now() - DAY));
    const old = await completedSwap("points", new Date(Date.now() - 20 * DAY));
    const pending = await pendingReviews(db, { userId: s.guest.id });
    expect(pending.map((p) => p.exchangeId)).toEqual([s.exchangeId]);
    expect(pending[0]!.otherId).toBe(s.host.id);

    await submitReview(db, {
      exchangeId: s.exchangeId,
      authorId: s.guest.id,
      rating: 5,
      body: GOOD,
    });
    expect(await pendingReviews(db, { userId: s.guest.id })).toEqual([]);
    expect(
      (await pendingReviews(db, { userId: old.host.id })).map(
        (p) => p.exchangeId,
      ),
    ).toEqual([]);
    // The host of the first still has theirs to write.
    expect(
      (await pendingReviews(db, { userId: s.host.id })).map(
        (p) => p.exchangeId,
      ),
    ).toEqual([s.exchangeId]);
  });
});

describe("the rating shown in search", () => {
  it("is the average of published reviews of the home, kept up to date", async () => {
    const first = await completedSwap();
    const [before] = await db
      .select({ avg: listings.ratingAvg, n: listings.reviewCount })
      .from(listings)
      .where(eq(listings.id, first.hostHome.id));
    expect(before).toEqual({ avg: null, n: 0 });

    // A review waiting for the other side doesn't count yet.
    await submitReview(db, {
      exchangeId: first.exchangeId,
      authorId: first.guest.id,
      rating: 4,
      body: GOOD,
    });
    const hidden = await db
      .select({ n: listings.reviewCount })
      .from(listings)
      .where(eq(listings.id, first.hostHome.id));
    expect(hidden[0]!.n).toBe(0);

    await submitReview(db, {
      exchangeId: first.exchangeId,
      authorId: first.host.id,
      rating: 5,
      body: FINE,
    });
    const [after] = await db
      .select({ avg: listings.ratingAvg, n: listings.reviewCount })
      .from(listings)
      .where(eq(listings.id, first.hostHome.id));
    // Only the guest's review is about the home; the host's is about the guest.
    expect(after).toEqual({ avg: 4, n: 1 });
  });
});
