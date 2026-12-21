import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";
import { users } from "./account";
import { exchanges, listings } from "./core";

/**
 * Reviews after a completed exchange. Each of the two members writes one
 * about the other. They are double blind: neither can read the other's
 * until both have written, or until the 14 day window closes, so nobody
 * can answer a bad review with a revenge one. publishedAt marks that
 * moment; before it, only the author can read a review.
 *
 * A review can't be edited or deleted by its author once sent. The member
 * it is about can answer it publicly, once, after it is published.
 */

const rating = (name: string) => smallint(name);
const between1and5 = (column: unknown) =>
  sql`${column} is null or ${column} between 1 and 5`;

export const reviews = pgTable(
  "reviews",
  {
    id: uuid().primaryKey().$defaultFn(uuidv7),
    exchangeId: uuid("exchange_id")
      .notNull()
      .references(() => exchanges.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The member the review is about. */
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The subject's home the author stayed in. Null when the author only
     *  hosted (the host of a points stay reviewing their guest). */
    listingId: uuid("listing_id").references(() => listings.id, {
      onDelete: "set null",
    }),

    /** Overall, 1 to 5 stars. The only rating that is required. */
    rating: rating("rating").notNull(),
    // About the home, only when the author stayed in it.
    ratingAccuracy: rating("rating_accuracy"),
    ratingCleanliness: rating("rating_cleanliness"),
    ratingWorkspace: rating("rating_workspace"),
    // About the guest, only when the subject stayed in the author's home.
    ratingCare: rating("rating_care"),
    ratingHouseRules: rating("rating_house_rules"),
    // Always allowed.
    ratingCommunication: rating("rating_communication"),

    /** Public. Contact details are removed before it is stored. */
    body: text().notNull(),
    /** Only the subject reads it, once the review is published. */
    privateNote: text("private_note"),

    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** The subject's public answer. */
    response: text(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    /** One review per member per exchange: a double submit writes once. */
    uniqueIndex("reviews_exchange_author_idx").on(t.exchangeId, t.authorId),
    index("reviews_subject_published_idx")
      .on(t.subjectId, t.publishedAt.desc())
      .where(sql`${t.publishedAt} is not null`),
    index("reviews_listing_published_idx")
      .on(t.listingId, t.publishedAt.desc())
      .where(sql`${t.publishedAt} is not null`),
    index("reviews_unpublished_idx")
      .on(t.exchangeId)
      .where(sql`${t.publishedAt} is null`),
    index("reviews_author_idx").on(t.authorId),
    check("reviews_not_self", sql`${t.authorId} <> ${t.subjectId}`),
    check("reviews_rating", sql`${t.rating} between 1 and 5`),
    check(
      "reviews_sub_ratings",
      sql`(${between1and5(t.ratingAccuracy)}) and (${between1and5(t.ratingCleanliness)})
        and (${between1and5(t.ratingWorkspace)}) and (${between1and5(t.ratingCare)})
        and (${between1and5(t.ratingHouseRules)}) and (${between1and5(t.ratingCommunication)})`,
    ),
    check(
      "reviews_home_ratings_need_home",
      sql`${t.listingId} is not null or (${t.ratingAccuracy} is null and ${t.ratingCleanliness} is null and ${t.ratingWorkspace} is null)`,
    ),
    check(
      "reviews_body_length",
      sql`char_length(${t.body}) between 1 and 2000`,
    ),
    check(
      "reviews_private_note_length",
      sql`${t.privateNote} is null or char_length(${t.privateNote}) between 1 and 1000`,
    ),
    check(
      "reviews_response",
      sql`(${t.response} is null) = (${t.respondedAt} is null)
        and (${t.response} is null or (${t.publishedAt} is not null and char_length(${t.response}) between 1 and 1000))`,
    ),
  ],
);
