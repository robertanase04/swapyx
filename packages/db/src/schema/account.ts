import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  smallint,
  real,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";
// A cycle with ./core, safe because references() is read lazily.
import { exchanges } from "./core";

/**
 * Accounts, wallet, security and privacy.
 *
 * users doubles as Better Auth's user table; its sessions, linked logins,
 * passkeys and 2FA secrets are in ./auth.ts. Everything else here is data
 * Swapyx owns.
 */

const id = () => uuid().primaryKey().$defaultFn(uuidv7);
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const userRef = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

// ── Users ────────────────────────────────────────────────────────────────

export const accountStatus = pgEnum("account_status", [
  "active",
  "suspended",
  /** Deletion requested; recoverable until deleteAfter. */
  "pending_deletion",
  /** The data is gone. The row stays, without anything about the person,
   *  only while exchanges with other members point to it. */
  "erased",
]);

export const users = pgTable(
  "users",
  {
    id: id(),
    /** Always lowercase. */
    email: text().notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    /** The name from sign-up or the social login; the public one is
     *  user_profiles.display_name. */
    name: text().notNull().default(""),
    image: text(),
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    status: accountStatus().notNull().default("active"),
    /** Works for Swapyx: may open /admin. Only ever set in the database. */
    isStaff: boolean("is_staff").notNull().default(false),
    deleteAfter: timestamp("delete_after", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("users_email_lowercase", sql`${t.email} = lower(${t.email})`),
    check(
      "users_delete_after_matches_status",
      sql`(${t.status} = 'pending_deletion') = (${t.deleteAfter} is not null)`,
    ),
  ],
);

/** What other members see. Never holds private data. */
export const userProfiles = pgTable("user_profiles", {
  userId: userRef().primaryKey(),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url"),
  bio: text(),
  work: text(),
  languages: text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  wantsToVisit: text("wants_to_visit")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  updatedAt: updatedAt(),
});

/** Only the member and support can read this. Kept apart from the profile
 *  so it can't leak into a public API response by accident. */
export const userPrivate = pgTable("user_private", {
  userId: userRef().primaryKey(),
  legalName: text("legal_name"),
  phone: text(),
  phoneVerified: boolean("phone_verified").notNull().default(false),
  birthDate: date("birth_date"),
  address: jsonb().$type<{
    line1: string;
    line2?: string;
    city: string;
    postalCode: string;
    country: string;
  }>(),
  emergencyContact: jsonb("emergency_contact").$type<{
    name: string;
    relationship: string;
    phone: string;
  }>(),
  updatedAt: updatedAt(),
});

export const userPreferences = pgTable("user_preferences", {
  userId: userRef().primaryKey(),
  locale: text().notNull().default("en"),
  currency: text().notNull().default("EUR"),
  timeZone: text("time_zone").notNull().default("Europe/Bucharest"),
  units: text().notNull().default("metric"),
  /** Only members with a verified ID can send this member requests. */
  verifiedOnlyRequests: boolean("verified_only_requests")
    .notNull()
    .default(false),
  minStayWeeks: integer("min_stay_weeks").notNull().default(1),
  profileInSearchEngines: boolean("profile_in_search_engines")
    .notNull()
    .default(true),
  readReceipts: boolean("read_receipts").notNull().default(true),
  updatedAt: updatedAt(),
});

// ── Notifications ───────────────────────────────────────────────────────

export const notificationCategory = pgEnum("notification_category", [
  "swap_requests",
  "messages",
  "trip_reminders",
  "matches",
  "reviews",
  "points",
  "news",
]);
export const notificationChannel = pgEnum("notification_channel", [
  "email",
  "push",
  "sms",
]);

/** One row per switch the member changed; missing rows use the defaults.
 *  Security alerts are not a category: they always go out. */
export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    userId: userRef(),
    category: notificationCategory().notNull(),
    channel: notificationChannel().notNull(),
    enabled: boolean().notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.category, t.channel] })],
);

// ── Verification ────────────────────────────────────────────────────────

export const verificationKind = pgEnum("verification_kind", [
  "identity",
  "address",
  "linkedin",
]);
export const verificationStatus = pgEnum("verification_status", [
  "pending",
  "verified",
  "rejected",
  "expired",
]);

export const verificationMethod = pgEnum("verification_method", [
  /** A photo of the document and a selfie, compared by the provider. */
  "selfie",
  /** Without biometrics: a person at Swapyx looks at the document. */
  "video_call",
]);

/**
 * The result of a check only. Photos stay with the provider until
 * providerDataDueAt, when a job asks it to delete them. A row outlives a
 * deleted account, without the link to the member, until that is done.
 */
export const identityVerifications = pgTable(
  "identity_verifications",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    kind: verificationKind().notNull(),
    status: verificationStatus().notNull().default("pending"),
    provider: text().notNull(),
    providerRef: text("provider_ref").notNull(),
    failureReason: text("failure_reason"),
    method: verificationMethod(),
    /** When they agreed to the use of biometric data, and to which text. */
    consentAt: timestamp("consent_at", { withTimezone: true }),
    consentVersion: text("consent_version"),
    /** When their part was done; null while the check is only started. */
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    /** The day to have the provider delete the photos; null if it has none. */
    providerDataDueAt: timestamp("provider_data_due_at", {
      withTimezone: true,
    }),
    providerDataRequestedAt: timestamp("provider_data_requested_at", {
      withTimezone: true,
    }),
    /** When the provider confirmed that they are gone. */
    providerDataDeletedAt: timestamp("provider_data_deleted_at", {
      withTimezone: true,
    }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("identity_verifications_user_idx").on(t.userId, t.kind),
    uniqueIndex("identity_verifications_provider_ref_idx").on(
      t.provider,
      t.providerRef,
    ),
    index("identity_verifications_data_due_idx")
      .on(t.providerDataDueAt)
      .where(sql`${t.providerDataDeletedAt} is null`),
  ],
);

// ── Security ────────────────────────────────────────────────────────────

export const securityEventType = pgEnum("security_event_type", [
  "sign_in",
  "sign_in_failed",
  "sign_out",
  "new_device",
  "password_changed",
  "email_changed",
  "two_factor_enabled",
  "two_factor_disabled",
  "passkey_added",
  "passkey_removed",
  "session_revoked",
  "data_export_requested",
  "deletion_requested",
  "deletion_cancelled",
]);

/** Append only. Shown to the member as their security activity. */
export const securityEvents = pgTable(
  "security_events",
  {
    id: id(),
    userId: userRef(),
    type: securityEventType().notNull(),
    ip: text(),
    userAgent: text("user_agent"),
    /** Approximate place from the IP, such as "Cluj-Napoca, RO". */
    location: text(),
    metadata: jsonb().$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [
    index("security_events_user_time_idx").on(t.userId, t.createdAt.desc()),
  ],
);

// ── Points wallet ───────────────────────────────────────────────────────

export const pointsEntryKind = pgEnum("points_entry_kind", [
  "hosting_earned",
  "stay_spent",
  "welcome_bonus",
  "referral_bonus",
  "membership_bonus",
  "home_bonus",
  "purchase",
  "refund",
  "expiry",
  "adjustment",
]);

/**
 * Every change to a balance. A balance is the sum of a member's rows;
 * rows are never updated or deleted. The idempotency key makes a retried
 * request (a double click, a replayed webhook) write once.
 */
export const pointsLedger = pgTable(
  "points_ledger",
  {
    id: id(),
    userId: userRef(),
    kind: pointsEntryKind().notNull(),
    /** Positive adds points, negative removes them. */
    amount: integer().notNull(),
    exchangeId: uuid("exchange_id").references(() => exchanges.id, {
      onDelete: "restrict",
    }),
    description: text().notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("points_ledger_user_time_idx").on(t.userId, t.createdAt.desc()),
    index("points_ledger_expires_idx")
      .on(t.expiresAt)
      .where(sql`${t.expiresAt} is not null`),
    check("points_ledger_amount_not_zero", sql`${t.amount} <> 0`),
  ],
);

export const pointsHoldStatus = pgEnum("points_hold_status", [
  "held",
  "captured",
  "released",
]);

/** Points set aside for a confirmed stay until check-in. */
export const pointsHolds = pgTable(
  "points_holds",
  {
    id: id(),
    userId: userRef(),
    exchangeId: uuid("exchange_id")
      .notNull()
      .references(() => exchanges.id, { onDelete: "restrict" }),
    amount: integer().notNull(),
    status: pointsHoldStatus().notNull().default("held"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("points_holds_exchange_user_idx").on(t.exchangeId, t.userId),
    check("points_holds_amount_positive", sql`${t.amount} > 0`),
  ],
);

// ── Billing ─────────────────────────────────────────────────────────────

export const plan = pgEnum("plan", ["free", "pro"]);
export const subscriptionStatus = pgEnum("subscription_status", [
  "active",
  "trialing",
  "past_due",
  "canceled",
]);

/** Mirrors Stripe, updated only from its webhooks. No card data here. */
export const subscriptions = pgTable("subscriptions", {
  userId: userRef().primaryKey(),
  plan: plan().notNull().default("free"),
  status: subscriptionStatus().notNull().default("active"),
  stripeCustomerId: text("stripe_customer_id").unique(),
  stripeSubscriptionId: text("stripe_subscription_id").unique(),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  /** Set by the first trial. A member gets one, so a second has no trial. */
  trialUsedAt: timestamp("trial_used_at", { withTimezone: true }),
  /** The free months for one of the first homes: when given, until when. */
  foundingAt: timestamp("founding_at", { withTimezone: true }),
  freeUntil: timestamp("free_until", { withTimezone: true }),
  updatedAt: updatedAt(),
});

export const checkoutStatus = pgEnum("checkout_status", [
  "pending",
  /** Finished by the member, but the bank confirms the money later. */
  "processing",
  "paid",
  "failed",
  "expired",
]);

/**
 * One row for each time a member starts to pay, written before Stripe is
 * called. It is also the record of what they agreed to, so it outlives a
 * deleted account, without the link to the member.
 */
export const billingCheckouts = pgTable(
  "billing_checkouts",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** "booking" for the points missing for a stay, or a key of the catalog
     *  in packages/billing. Older rows may name a points pack. */
    item: text().notNull(),
    status: checkoutStatus().notNull().default("pending"),
    /** Points this purchase credits; 0 for a subscription. */
    points: integer().notNull().default(0),
    /** Points taken back so far after a refund or a dispute. */
    pointsReversed: integer("points_reversed").notNull().default(0),
    /** For a booking: the stay, its dates' number, and how many of its
     *  nights these points pay for (the yearly limit counts them). */
    exchangeId: uuid("exchange_id").references(() => exchanges.id, {
      onDelete: "set null",
    }),
    offerNumber: smallint("offer_number"),
    boughtNights: real("bought_nights").notNull().default(0),
    /** The stay won't happen: the money goes back, then refundedAt is set. */
    refundDueAt: timestamp("refund_due_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    /** The final price shown, VAT included, in cents. */
    amount: integer().notNull(),
    currency: text().notNull(),
    /** When they asked for access before the 14 days to withdraw end. */
    immediateAccessAt: timestamp("immediate_access_at", {
      withTimezone: true,
    }).notNull(),
    stripeSessionId: text("stripe_session_id").unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id").unique(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("billing_checkouts_user_time_idx").on(t.userId, t.createdAt.desc()),
    index("billing_checkouts_exchange_idx").on(t.exchangeId),
    index("billing_checkouts_refund_due_idx")
      .on(t.refundDueAt)
      .where(sql`${t.refundDueAt} is not null and ${t.refundedAt} is null`),
    check(
      "billing_checkouts_reversed_in_range",
      sql`${t.pointsReversed} between 0 and ${t.points}`,
    ),
  ],
);

export const membershipBonusKind = pgEnum("membership_bonus_kind", [
  /** The first real payment for a membership, monthly or yearly. */
  "first_payment",
  /** The first payment for a yearly one. */
  "yearly",
]);

/**
 * Points given for paying for a membership: each kind once per member and
 * once per card, so that new accounts on the same card earn nothing. Rows
 * outlive a deleted account, without the link to the member.
 */
export const membershipBonuses = pgTable(
  "membership_bonuses",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    kind: membershipBonusKind().notNull(),
    /** Stripe's fingerprint of the card or account, never its number. Null
     *  when the way of paying has none. */
    card: text(),
    invoiceId: text("invoice_id").notNull(),
    points: integer().notNull(),
    /** Set when the payment went back and the points with it. */
    reversedAt: timestamp("reversed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("membership_bonuses_user_kind_idx").on(t.userId, t.kind),
    uniqueIndex("membership_bonuses_card_kind_idx").on(t.card, t.kind),
    index("membership_bonuses_invoice_idx").on(t.invoiceId),
  ],
);

/** Stripe events already applied, so one delivered twice counts once. */
export const stripeEvents = pgTable("stripe_events", {
  id: text().primaryKey(),
  type: text().notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ── Privacy ─────────────────────────────────────────────────────────────

export const dataRequestKind = pgEnum("data_request_kind", [
  "export",
  "deletion",
]);
export const dataRequestStatus = pgEnum("data_request_status", [
  "requested",
  "processing",
  "ready",
  "completed",
  "cancelled",
]);

/** GDPR export and deletion requests, worked by background jobs. */
export const dataRequests = pgTable(
  "data_requests",
  {
    id: id(),
    userId: userRef(),
    kind: dataRequestKind().notNull(),
    status: dataRequestStatus().notNull().default("requested"),
    /** Signed download link for an export; expires after 7 days. */
    downloadUrl: text("download_url"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("data_requests_user_idx").on(t.userId, t.createdAt.desc())],
);
