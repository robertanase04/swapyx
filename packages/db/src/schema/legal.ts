import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { REPORT_CATEGORIES, REPORT_MEASURES } from "@swapyx/validation";
import { v7 as uuidv7 } from "uuid";
import { billingCheckouts, users } from "./account";
import { conversations, listings } from "./core";

/**
 * Proof of what each member agreed to, and reports about content (DSA
 * art. 16) with what we decided (art. 17). Both are append-mostly records
 * we may need to show an authority or a court.
 */

export const legalAcceptances = pgTable(
  "legal_acceptances",
  {
    id: uuid().primaryKey().$defaultFn(uuidv7),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Such as "terms"; see the legal module in the web app. */
    document: text().notNull(),
    version: text().notNull(),
    /** The separate tick box for Civil Code art. 1203 clauses. */
    expressClauses: boolean("express_clauses").notNull(),
    ip: text(),
    userAgent: text("user_agent"),
    acceptedAt: timestamp("accepted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("legal_acceptances_once_idx").on(
      t.userId,
      t.document,
      t.version,
    ),
  ],
);

export const reportCategory = pgEnum("report_category", REPORT_CATEGORIES);
export const reportStatus = pgEnum("report_status", [
  "received",
  "reviewing",
  /** We acted: removed, restricted or warned. */
  "actioned",
  /** Nothing illegal or against the rules found. */
  "no_action",
]);

/** What we did about it, from the mildest to the hardest. */
export const reportMeasure = pgEnum("report_measure", REPORT_MEASURES);

export const contentReports = pgTable(
  "content_reports",
  {
    id: uuid().primaryKey().$defaultFn(uuidv7),
    /** Null when the reporter is not signed in. */
    reporterId: uuid("reporter_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reporterName: text("reporter_name").notNull(),
    reporterEmail: text("reporter_email").notNull(),
    category: reportCategory().notNull(),
    targetUrl: text("target_url").notNull(),
    /** Read from targetUrl; null when it points to nothing we know. The
     *  conversation only if the reporter takes part in it. */
    reportedId: uuid("reported_id").references(() => users.id, {
      onDelete: "set null",
    }),
    listingId: uuid("listing_id").references(() => listings.id, {
      onDelete: "set null",
    }),
    conversationId: uuid("conversation_id").references(() => conversations.id, {
      onDelete: "set null",
    }),
    explanation: text().notNull(),
    goodFaith: boolean("good_faith").notNull(),
    status: reportStatus().notNull().default("received"),
    /** Null unless we acted. */
    measure: reportMeasure(),
    /** The rule or law broken, if we acted. */
    ground: text(),
    /** Our reasons. If we acted they go to the reported member (DSA art.
     *  17), and otherwise to the reporter: never to both. */
    decision: text(),
    decidedBy: uuid("decided_by").references(() => users.id, {
      onDelete: "set null",
    }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    /** When we took the measure back, such as after a complaint. */
    liftedAt: timestamp("lifted_at", { withTimezone: true }),
    ip: text(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("content_reports_open_idx")
      .on(t.createdAt)
      .where(sql`${t.status} in ('received', 'reviewing')`),
    index("content_reports_reported_idx").on(t.reportedId, t.createdAt.desc()),
    check(
      "content_reports_measure",
      sql`(${t.status} = 'actioned') = (${t.measure} is not null)`,
    ),
    check("content_reports_good_faith", sql`${t.goodFaith}`),
    check(
      "content_reports_decided",
      sql`(${t.status} in ('actioned', 'no_action')) = (${t.decidedAt} is not null)`,
    ),
  ],
);

/**
 * Members who withdrew from a purchase online (OUG 34/2014, art. 11^1). The
 * proof of what they sent and when, and of what we gave back, so it outlives
 * a deleted account, without the link to the member.
 */
export const contractWithdrawals = pgTable(
  "contract_withdrawals",
  {
    id: uuid().primaryKey().$defaultFn(uuidv7),
    /** Null when they weren't signed in, until our team finds them. */
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** The purchase; null while we only have their words for it. */
    checkoutId: uuid("checkout_id").references(() => billingCheckouts.id, {
      onDelete: "restrict",
    }),
    /** Their statement: who they are, which contract, where to confirm. */
    name: text().notNull(),
    details: text(),
    email: text().notNull(),
    locale: text().notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** Cents to give back; null while the purchase isn't known. */
    refundAmount: integer("refund_amount"),
    /** For a membership: what to end, and the invoice to refund. */
    stripeSubscriptionId: text("stripe_subscription_id"),
    stripeInvoiceId: text("stripe_invoice_id"),
    /** Null until the contract has ended and the money is on its way. */
    settledAt: timestamp("settled_at", { withTimezone: true }),
    /** Who on our team matched it to a purchase or closed it, and why. */
    handledBy: uuid("handled_by").references(() => users.id, {
      onDelete: "set null",
    }),
    note: text(),
  },
  (t) => [
    uniqueIndex("contract_withdrawals_checkout_idx").on(t.checkoutId),
    index("contract_withdrawals_user_idx").on(t.userId),
    index("contract_withdrawals_open_idx")
      .on(t.submittedAt)
      .where(sql`${t.settledAt} is null`),
    check(
      "contract_withdrawals_names_a_contract",
      sql`${t.checkoutId} is not null or ${t.details} is not null`,
    ),
  ],
);
