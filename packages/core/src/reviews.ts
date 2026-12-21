import {
  conversations,
  exchanges,
  reviews,
  userProfiles,
  type Database,
} from "@swapyx/db";
import { and, desc, eq, isNotNull, lt, or, sql, type SQL } from "drizzle-orm";
import { redactContactInfo } from "./contact-filter";
import { DomainError } from "./errors";
import { postSystemMessage } from "./messaging";
import { enqueue } from "./outbox";
import { inTransaction, PG, pgCode, type Tx } from "./tx";

/**
 * Reviews after a completed exchange.
 *
 * Each member writes one review of the other within REVIEW_WINDOW_DAYS of
 * the exchange completing. A review stays hidden from the other member
 * until both have written, or until the window closes. Both are then
 * published together, so neither review can be a reaction to the other.
 *
 * The reveal is race safe: submitting locks the exchange row, so when both
 * members send at the same moment the second one to get the lock sees the
 * first review and publishes both.
 */

export const REVIEW_WINDOW_DAYS = 14;
const DAY_MS = 86_400_000;

export const REVIEW_BODY_MIN = 30;
export const REVIEW_BODY_MAX = 2000;
export const PRIVATE_NOTE_MAX = 1000;
export const RESPONSE_MAX = 1000;

/** What replaces contact details in public text. */
export const REMOVED = "[contact details removed]";

type Review = typeof reviews.$inferSelect;
type Exchange = typeof exchanges.$inferSelect;

export type SubRatings = {
  /** The home matched its listing. */
  accuracy?: number;
  cleanliness?: number;
  /** Desk, chair, light, Wi-Fi as promised. */
  workspace?: number;
  /** The guest left the home as they found it. */
  care?: number;
  houseRules?: number;
  communication?: number;
};

const HOME_RATINGS = ["accuracy", "cleanliness", "workspace"] as const;
const GUEST_RATINGS = ["care", "houseRules"] as const;

/** Who stayed where, seen from one member of the exchange. */
export function reviewRoles(
  exchange: Pick<
    Exchange,
    "kind" | "requesterId" | "hostId" | "hostListingId" | "requesterListingId"
  >,
  authorId: string,
): {
  subjectId: string;
  /** The subject's home the author stayed in, if any. */
  listingId: string | null;
  /** True when the subject stayed in the author's home. */
  hostedSubject: boolean;
} {
  const isRequester = exchange.requesterId === authorId;
  if (!isRequester && exchange.hostId !== authorId) {
    throw new DomainError("NOT_FOUND", "Swap not found.");
  }
  if (exchange.kind === "reciprocal") {
    return {
      subjectId: isRequester ? exchange.hostId : exchange.requesterId,
      listingId: isRequester
        ? exchange.hostListingId
        : exchange.requesterListingId,
      hostedSubject: true,
    };
  }
  // A points stay: the requester is the guest, the host only hosts.
  return isRequester
    ? {
        subjectId: exchange.hostId,
        listingId: exchange.hostListingId,
        hostedSubject: false,
      }
    : { subjectId: exchange.requesterId, listingId: null, hostedSubject: true };
}

export function reviewsCloseAt(completedAt: Date): Date {
  return new Date(completedAt.getTime() + REVIEW_WINDOW_DAYS * DAY_MS);
}

function checkStars(value: unknown, field: string): number {
  if (
    !Number.isInteger(value) ||
    (value as number) < 1 ||
    (value as number) > 5
  ) {
    throw new DomainError("INVALID", `${field} must be 1 to 5 stars.`);
  }
  return value as number;
}

function cleanText(
  value: string,
  field: string,
  min: number,
  max: number,
): string {
  const text = value.trim().replace(/\n{3,}/g, "\n\n");
  if (text.length < min) {
    throw new DomainError(
      "INVALID",
      min > 1
        ? `${field} needs at least ${min} characters.`
        : `${field} can't be empty.`,
    );
  }
  if (text.length > max) {
    throw new DomainError(
      "INVALID",
      `${field} can be at most ${max} characters.`,
    );
  }
  return redactContactInfo(text, REMOVED).text;
}

async function conversationIdFor(tx: Tx, exchangeId: string) {
  const [row] = await tx
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.exchangeId, exchangeId));
  return row?.id;
}

/**
 * Recomputes the average shown on the homes reviewed in this exchange.
 * The listing rows are locked first, and the average read in a statement
 * after that, so two exchanges publishing at once can't both write a
 * count that misses the other's review.
 */
async function refreshListingRatings(tx: Tx, exchangeId: string) {
  const { rows } = await tx.execute<{ id: string }>(sql`
    select id from listings
    where id in (
      select listing_id from reviews
      where exchange_id = ${exchangeId} and listing_id is not null
    )
    order by id
    for update
  `);
  for (const { id } of rows) {
    await tx.execute(sql`
      update listings set
        rating_avg = (select avg(rating)::real from reviews
                      where listing_id = ${id} and published_at is not null),
        review_count = (select count(*)::int from reviews
                        where listing_id = ${id} and published_at is not null)
      where id = ${id}
    `);
  }
}

/** Publishes every unpublished review of an exchange, in one go. */
async function publishExchangeReviews(
  tx: Tx,
  exchange: Pick<Exchange, "id" | "requesterId" | "hostId">,
  reason: "both_written" | "window_closed",
): Promise<string[]> {
  const published = await tx
    .update(reviews)
    .set({ publishedAt: sql`now()` })
    .where(
      and(
        eq(reviews.exchangeId, exchange.id),
        sql`${reviews.publishedAt} is null`,
      ),
    )
    .returning({ id: reviews.id });
  if (published.length === 0) return [];
  await refreshListingRatings(tx, exchange.id);

  const conversationId = await conversationIdFor(tx, exchange.id);
  if (conversationId) {
    await postSystemMessage(
      tx,
      conversationId,
      reason === "both_written"
        ? "You've both written your reviews. They're now public."
        : "The review window closed. Reviews written for this swap are now public.",
    );
  }
  await enqueue(tx, "review.published", {
    exchangeId: exchange.id,
    requesterId: exchange.requesterId,
    hostId: exchange.hostId,
    reviewIds: published.map((r) => r.id),
    reason,
  });
  return published.map((r) => r.id);
}

// ── Writing ─────────────────────────────────────────────────────────────

export type SubmitReviewInput = {
  exchangeId: string;
  authorId: string;
  rating: number;
  ratings?: SubRatings;
  body: string;
  privateNote?: string | null;
  now?: Date;
};

export type SubmitReviewResult = {
  reviewId: string;
  /** True when the other member had already written: both are public now. */
  published: boolean;
};

export async function submitReview(
  db: Database,
  input: SubmitReviewInput,
): Promise<SubmitReviewResult> {
  const now = input.now ?? new Date();
  const rating = checkStars(input.rating, "The overall rating");
  const ratings = input.ratings ?? {};
  for (const [key, value] of Object.entries(ratings)) {
    if (value !== undefined && value !== null)
      checkStars(value, `The ${key} rating`);
  }
  const body = cleanText(
    input.body,
    "Your review",
    REVIEW_BODY_MIN,
    REVIEW_BODY_MAX,
  );
  const privateNote = input.privateNote?.trim()
    ? cleanText(input.privateNote, "The private note", 1, PRIVATE_NOTE_MAX)
    : null;

  try {
    return await inTransaction(db, async (tx) => {
      // The lock that makes the reveal race safe (see the top of the file).
      const [exchange] = await tx
        .select()
        .from(exchanges)
        .where(eq(exchanges.id, input.exchangeId))
        .for("update");
      if (
        !exchange ||
        (exchange.hostId !== input.authorId &&
          exchange.requesterId !== input.authorId)
      ) {
        throw new DomainError("NOT_FOUND", "Swap not found.");
      }
      if (exchange.status !== "completed" || !exchange.completedAt) {
        throw new DomainError(
          "INVALID",
          "You can write a review once the stay is over.",
        );
      }
      if (now >= reviewsCloseAt(exchange.completedAt)) {
        throw new DomainError(
          "REVIEW_CLOSED",
          `Reviews can be written for ${REVIEW_WINDOW_DAYS} days after a stay, and that time has passed.`,
        );
      }

      const roles = reviewRoles(exchange, input.authorId);
      if (!roles.listingId && HOME_RATINGS.some((k) => ratings[k] != null)) {
        throw new DomainError(
          "INVALID",
          "Rate the home only when you stayed in it.",
        );
      }
      if (
        !roles.hostedSubject &&
        GUEST_RATINGS.some((k) => ratings[k] != null)
      ) {
        throw new DomainError(
          "INVALID",
          "Rate them as a guest only when they stayed in your home.",
        );
      }

      const [review] = await tx
        .insert(reviews)
        .values({
          exchangeId: exchange.id,
          authorId: input.authorId,
          subjectId: roles.subjectId,
          listingId: roles.listingId,
          rating,
          ratingAccuracy: ratings.accuracy ?? null,
          ratingCleanliness: ratings.cleanliness ?? null,
          ratingWorkspace: ratings.workspace ?? null,
          ratingCare: ratings.care ?? null,
          ratingHouseRules: ratings.houseRules ?? null,
          ratingCommunication: ratings.communication ?? null,
          body,
          privateNote,
        })
        .returning({ id: reviews.id });

      const [{ count }] = (await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(reviews)
        .where(eq(reviews.exchangeId, exchange.id))) as [{ count: number }];

      await enqueue(tx, "review.submitted", {
        reviewId: review!.id,
        exchangeId: exchange.id,
        authorId: input.authorId,
        subjectId: roles.subjectId,
      });

      if (count >= 2) {
        await publishExchangeReviews(tx, exchange, "both_written");
        return { reviewId: review!.id, published: true };
      }

      const conversationId = await conversationIdFor(tx, exchange.id);
      if (conversationId) {
        await postSystemMessage(
          tx,
          conversationId,
          `A review was written. Write yours to read it: both appear once you've each written one, or after ${REVIEW_WINDOW_DAYS} days.`,
        );
      }
      return { reviewId: review!.id, published: false };
    });
  } catch (error) {
    if (pgCode(error) === PG.uniqueViolation) {
      throw new DomainError(
        "ALREADY_REVIEWED",
        "You've already reviewed this swap.",
      );
    }
    throw error;
  }
}

/** The member a review is about answers it, once, after it is public. */
export async function respondToReview(
  db: Database,
  input: { reviewId: string; subjectId: string; body: string },
): Promise<void> {
  const body = cleanText(input.body, "Your response", 1, RESPONSE_MAX);
  await inTransaction(db, async (tx) => {
    const [review] = await tx
      .select()
      .from(reviews)
      .where(eq(reviews.id, input.reviewId))
      .for("update");
    if (
      !review ||
      review.subjectId !== input.subjectId ||
      !review.publishedAt
    ) {
      throw new DomainError("NOT_FOUND", "Review not found.");
    }
    if (review.response !== null) {
      throw new DomainError(
        "ALREADY_REVIEWED",
        "You've already answered this review.",
      );
    }
    await tx
      .update(reviews)
      .set({ response: body, respondedAt: sql`now()` })
      .where(eq(reviews.id, review.id));
    await enqueue(tx, "review.responded", {
      reviewId: review.id,
      authorId: review.authorId,
      subjectId: review.subjectId,
    });
  });
}

/**
 * Publishes the reviews of exchanges whose window has closed, when only
 * one member wrote. Run hourly; safe to rerun and to run on several
 * workers at once.
 */
export async function publishDueReviews(
  db: Database,
  now: Date = new Date(),
  batch = 200,
): Promise<number> {
  const cutoff = new Date(now.getTime() - REVIEW_WINDOW_DAYS * DAY_MS);
  return inTransaction(db, async (tx) => {
    const { rows } = await tx.execute<{
      id: string;
      requester_id: string;
      host_id: string;
    }>(sql`
      select e.id, e.requester_id, e.host_id from exchanges e
      where e.completed_at <= ${cutoff.toISOString()}::timestamptz
        and exists (
          select 1 from reviews r
          where r.exchange_id = e.id and r.published_at is null
        )
      order by e.id
      limit ${batch}
      for update of e skip locked
    `);
    let published = 0;
    for (const row of rows) {
      const ids = await publishExchangeReviews(
        tx,
        { id: row.id, requesterId: row.requester_id, hostId: row.host_id },
        "window_closed",
      );
      published += ids.length;
    }
    return published;
  });
}

// ── Reading ─────────────────────────────────────────────────────────────

export type PublicReview = {
  id: string;
  exchangeId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  subjectId: string;
  listingId: string | null;
  rating: number;
  ratings: SubRatings;
  body: string;
  publishedAt: Date;
  response: string | null;
  respondedAt: Date | null;
};

function subRatingsOf(review: Review): SubRatings {
  const out: SubRatings = {};
  if (review.ratingAccuracy !== null) out.accuracy = review.ratingAccuracy;
  if (review.ratingCleanliness !== null)
    out.cleanliness = review.ratingCleanliness;
  if (review.ratingWorkspace !== null) out.workspace = review.ratingWorkspace;
  if (review.ratingCare !== null) out.care = review.ratingCare;
  if (review.ratingHouseRules !== null)
    out.houseRules = review.ratingHouseRules;
  if (review.ratingCommunication !== null) {
    out.communication = review.ratingCommunication;
  }
  return out;
}

export type ReviewCursor = { publishedAt: Date; id: string };

async function listPublished(
  db: Database,
  filter: SQL,
  options: { limit?: number; before?: ReviewCursor },
): Promise<{ reviews: PublicReview[]; next: ReviewCursor | null }> {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 100);
  const before = options.before
    ? or(
        lt(reviews.publishedAt, options.before.publishedAt),
        and(
          eq(reviews.publishedAt, options.before.publishedAt),
          lt(reviews.id, options.before.id),
        ),
      )
    : undefined;
  const rows = await db
    .select({
      review: reviews,
      authorName: userProfiles.displayName,
      authorAvatarUrl: userProfiles.avatarUrl,
    })
    .from(reviews)
    .leftJoin(userProfiles, eq(userProfiles.userId, reviews.authorId))
    .where(and(filter, isNotNull(reviews.publishedAt), before))
    .orderBy(desc(reviews.publishedAt), desc(reviews.id))
    .limit(limit + 1);

  const page = rows
    .slice(0, limit)
    .map(({ review, authorName, authorAvatarUrl }): PublicReview => ({
      id: review.id,
      exchangeId: review.exchangeId,
      authorId: review.authorId,
      authorName: authorName ?? "Swapyx member",
      authorAvatarUrl: authorAvatarUrl ?? null,
      subjectId: review.subjectId,
      listingId: review.listingId,
      rating: review.rating,
      ratings: subRatingsOf(review),
      body: review.body,
      publishedAt: review.publishedAt!,
      response: review.response,
      respondedAt: review.respondedAt,
    }));
  const last = page.at(-1);
  return {
    reviews: page,
    next:
      rows.length > limit && last
        ? { publishedAt: last.publishedAt, id: last.id }
        : null,
  };
}

/** Public reviews about a member, newest first. Never the private notes. */
export function listReviewsAbout(
  db: Database,
  input: { userId: string; limit?: number; before?: ReviewCursor },
) {
  return listPublished(db, eq(reviews.subjectId, input.userId), input);
}

/** Public reviews of stays in a home, newest first. */
export function listListingReviews(
  db: Database,
  input: { listingId: string; limit?: number; before?: ReviewCursor },
) {
  return listPublished(db, eq(reviews.listingId, input.listingId), input);
}

export type RatingSummary = {
  count: number;
  /** Rounded to two decimals; null with no reviews. */
  average: number | null;
  averages: Record<keyof SubRatings, number | null>;
};

/** Averages over published reviews of a member or of a home. */
export async function ratingSummary(
  db: Database,
  target: { userId: string } | { listingId: string },
): Promise<RatingSummary> {
  const filter =
    "userId" in target
      ? eq(reviews.subjectId, target.userId)
      : eq(reviews.listingId, target.listingId);
  const avg = (column: unknown) => sql<string | null>`round(avg(${column}), 2)`;
  const [row] = await db
    .select({
      count: sql<number>`count(*)::int`,
      average: avg(reviews.rating),
      accuracy: avg(reviews.ratingAccuracy),
      cleanliness: avg(reviews.ratingCleanliness),
      workspace: avg(reviews.ratingWorkspace),
      care: avg(reviews.ratingCare),
      houseRules: avg(reviews.ratingHouseRules),
      communication: avg(reviews.ratingCommunication),
    })
    .from(reviews)
    .where(and(filter, isNotNull(reviews.publishedAt)));
  const num = (value: string | null | undefined) =>
    value === null || value === undefined ? null : Number(value);
  return {
    count: row?.count ?? 0,
    average: num(row?.average),
    averages: {
      accuracy: num(row?.accuracy),
      cleanliness: num(row?.cleanliness),
      workspace: num(row?.workspace),
      care: num(row?.care),
      houseRules: num(row?.houseRules),
      communication: num(row?.communication),
    },
  };
}

export type ExchangeReviewState = {
  /** Null until the exchange is completed. */
  closesAt: Date | null;
  canWrite: boolean;
  /** What the viewer may rate, so the form shows only those questions. */
  rates: { home: boolean; guest: boolean };
  mine:
    (PublicReview & { privateNote: string | null; published: boolean }) | null;
  /** True once the other member has written, even while it is hidden. */
  theirsWritten: boolean;
  /** Their review, only once published, with the note they left the viewer. */
  theirs: (PublicReview & { privateNote: string | null }) | null;
};

/** Everything one member of an exchange may see about its reviews. */
export async function getExchangeReviews(
  db: Database,
  input: { exchangeId: string; viewerId: string; now?: Date },
): Promise<ExchangeReviewState> {
  const now = input.now ?? new Date();
  const [exchange] = await db
    .select()
    .from(exchanges)
    .where(eq(exchanges.id, input.exchangeId));
  if (!exchange) throw new DomainError("NOT_FOUND", "Swap not found.");
  const roles = reviewRoles(exchange, input.viewerId);

  const rows = await db
    .select({
      review: reviews,
      authorName: userProfiles.displayName,
      authorAvatarUrl: userProfiles.avatarUrl,
    })
    .from(reviews)
    .leftJoin(userProfiles, eq(userProfiles.userId, reviews.authorId))
    .where(eq(reviews.exchangeId, exchange.id));

  const shape = (row: (typeof rows)[number]) => ({
    id: row.review.id,
    exchangeId: row.review.exchangeId,
    authorId: row.review.authorId,
    authorName: row.authorName ?? "Swapyx member",
    authorAvatarUrl: row.authorAvatarUrl ?? null,
    subjectId: row.review.subjectId,
    listingId: row.review.listingId,
    rating: row.review.rating,
    ratings: subRatingsOf(row.review),
    body: row.review.body,
    publishedAt: row.review.publishedAt ?? row.review.createdAt,
    response: row.review.response,
    respondedAt: row.review.respondedAt,
    privateNote: row.review.privateNote,
  });

  const mineRow = rows.find((r) => r.review.authorId === input.viewerId);
  const theirsRow = rows.find((r) => r.review.authorId !== input.viewerId);
  const closesAt = exchange.completedAt
    ? reviewsCloseAt(exchange.completedAt)
    : null;

  return {
    closesAt,
    canWrite:
      exchange.status === "completed" &&
      closesAt !== null &&
      now < closesAt &&
      !mineRow,
    rates: { home: roles.listingId !== null, guest: roles.hostedSubject },
    mine: mineRow
      ? { ...shape(mineRow), published: mineRow.review.publishedAt !== null }
      : null,
    theirsWritten: Boolean(theirsRow),
    theirs: theirsRow && theirsRow.review.publishedAt ? shape(theirsRow) : null,
  };
}

/** Completed exchanges the member can still review, soonest to close first. */
export async function pendingReviews(
  db: Database,
  input: { userId: string; now?: Date },
): Promise<{ exchangeId: string; otherId: string; closesAt: Date }[]> {
  const now = input.now ?? new Date();
  const cutoff = new Date(now.getTime() - REVIEW_WINDOW_DAYS * DAY_MS);
  const rows = await db
    .select({
      id: exchanges.id,
      requesterId: exchanges.requesterId,
      hostId: exchanges.hostId,
      completedAt: exchanges.completedAt,
    })
    .from(exchanges)
    .where(
      and(
        eq(exchanges.status, "completed"),
        or(
          eq(exchanges.requesterId, input.userId),
          eq(exchanges.hostId, input.userId),
        ),
        sql`${exchanges.completedAt} > ${cutoff.toISOString()}::timestamptz`,
        sql`not exists (select 1 from reviews r where r.exchange_id = ${exchanges.id} and r.author_id = ${input.userId})`,
      ),
    )
    .orderBy(exchanges.completedAt);
  return rows.map((row) => ({
    exchangeId: row.id,
    otherId: row.requesterId === input.userId ? row.hostId : row.requesterId,
    closesAt: reviewsCloseAt(row.completedAt!),
  }));
}
