import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  real,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";
import { users } from "./account";

/**
 * The marketplace core: homes, their calendars, exchanges between members,
 * and the conversations around them.
 *
 * Two rules hold here whatever the application code does:
 *  - a listing can never have two confirmed calendar entries that overlap
 *    (an exclusion constraint, added in migration 0002);
 *  - a points account can never go below zero (check constraints).
 */

const id = () => uuid().primaryKey().$defaultFn(uuidv7);
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/** Postgres daterange, always half open: [check_in, check_out). */
const daterange = customType<{ data: string; driverData: string }>({
  dataType: () => "daterange",
});

/** A PostGIS point in WGS 84 (longitude, latitude). Map boxes use it as
 *  is; distances cast it to geography, which measures in metres. */
const geometryPoint = customType<{ data: string; driverData: string }>({
  dataType: () => "geometry(Point,4326)",
});

/** Full-text search document. */
const tsvector = customType<{ data: string; driverData: string }>({
  dataType: () => "tsvector",
});

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

/** Amenity words (listings.amenities) are listed in @swapyx/validation. */

// ── Listings ────────────────────────────────────────────────────────────

export const listingStatus = pgEnum("listing_status", [
  "draft",
  "published",
  "paused",
  "archived",
]);
export const homeType = pgEnum("home_type", ["apartment", "house", "studio"]);

export const listings = pgTable(
  "listings",
  {
    id: id(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: listingStatus().notNull().default("draft"),
    title: text().notNull(),
    description: text().notNull().default(""),
    homeType: homeType("home_type").notNull(),
    city: text().notNull(),
    /** ISO 3166-1 alpha-2, upper case. */
    countryCode: char("country_code", { length: 2 }).notNull(),
    /** Shown on the map, rounded; the exact address is in streetAddress. */
    latitude: integer("latitude_e5"),
    longitude: integer("longitude_e5"),
    /** Private: only the guest of a confirmed exchange sees it. */
    streetAddress: text("street_address"),
    /** Public, such as "Alfama". */
    neighborhood: text(),
    /** From latitude/longitude, for map and distance search (PostGIS). */
    location: geometryPoint("location").generatedAlwaysAs(
      sql`case when latitude_e5 is not null and longitude_e5 is not null
        then st_setsrid(st_makepoint(longitude_e5 / 1e5, latitude_e5 / 1e5), 4326) end`,
    ),
    timeZone: text("time_zone").notNull(),
    bedrooms: smallint().notNull(),
    beds: smallint(),
    sleeps: smallint().notNull(),
    sizeM2: smallint("size_m2"),
    wifiMbps: smallint("wifi_mbps"),
    /** When the owner last ran a speed test from the listing editor. */
    wifiTestedAt: timestamp("wifi_tested_at", { withTimezone: true }),
    /** Such as "Separate office with a door, 27-inch monitor". */
    workspaceNote: text("workspace_note"),
    /** Words from AMENITIES. */
    amenities: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    houseRules: text("house_rules")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    hasWorkspace: boolean("has_workspace").notNull().default(false),
    hasOfficeWithDoor: boolean("has_office_with_door").notNull().default(false),
    acceptsSwaps: boolean("accepts_swaps").notNull().default(true),
    acceptsPoints: boolean("accepts_points").notNull().default(true),
    /** Worked out by nightPoints() in @swapyx/validation, never typed in. */
    pointsPerNight: integer("points_per_night").notNull(),
    /** The PRICING_VERSION behind pointsPerNight; an older one is worked
     *  out again by a timed job. */
    pointsFormula: smallint("points_formula").notNull().default(0),
    minNights: smallint("min_nights").notNull().default(7),
    maxNights: smallint("max_nights").notNull().default(180),
    /** Average of published reviews of this home; kept by reviews.ts. */
    ratingAvg: real("rating_avg"),
    reviewCount: integer("review_count").notNull().default(0),
    /** What the search box matches: title, place and description, without
     *  accents, so "Brasov" finds "Brașov". */
    searchDocument: tsvector("search_document").generatedAlwaysAs(
      sql`to_tsvector('simple', swapyx_unaccent(coalesce(title, '') || ' ' || city || ' ' || coalesce(neighborhood, '') || ' ' || coalesce(description, '')))`,
    ),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** Set while the home is paused because its owner's membership ended, not
     *  by the owner: it becomes public again with the membership. */
    membershipPausedAt: timestamp("membership_paused_at", {
      withTimezone: true,
    }),
    /** Set while we keep the home hidden after a report. Its owner can edit
     *  it but not make it public. */
    moderationHiddenAt: timestamp("moderation_hidden_at", {
      withTimezone: true,
    }),
    /** Since when the home is verified (see homeChecks); null once it moves
     *  or we take it back. */
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    /** Bumped on every edit, so two tabs editing at once can't overwrite
     *  each other: an update must name the version it started from. */
    version: integer().notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "listings_membership_pause_is_paused",
      sql`${t.membershipPausedAt} is null or ${t.status} = 'paused'`,
    ),
    check(
      "listings_moderation_hidden_not_public",
      sql`${t.moderationHiddenAt} is null or ${t.status} <> 'published'`,
    ),
    index("listings_owner_idx").on(t.ownerId),
    index("listings_search_idx").on(t.status, t.countryCode, t.city),
    /** For the map: points inside the visible box. */
    index("listings_location_idx")
      .using("gist", t.location)
      .where(sql`${t.status} = 'published'`),
    /** For "within N km of": distances on the sphere, in metres. */
    index("listings_location_geog_idx")
      .using("gist", sql`(${t.location}::geography)`)
      .where(sql`${t.status} = 'published'`),
    index("listings_search_document_idx")
      .using("gin", t.searchDocument)
      .where(sql`${t.status} = 'published'`),
    index("listings_amenities_idx")
      .using("gin", t.amenities)
      .where(sql`${t.status} = 'published'`),
    index("listings_city_trgm_idx")
      .using("gin", sql`swapyx_unaccent(lower(${t.city})) gin_trgm_ops`)
      .where(sql`${t.status} = 'published'`),
    index("listings_published_idx")
      .on(t.publishedAt.desc(), t.id)
      .where(sql`${t.status} = 'published'`),
    check(
      "listings_coordinates",
      sql`(${t.latitude} is null) = (${t.longitude} is null)
        and (${t.latitude} is null or (${t.latitude} between -9000000 and 9000000 and ${t.longitude} between -18000000 and 18000000))`,
    ),
    check("listings_points_per_night_positive", sql`${t.pointsPerNight} > 0`),
    check(
      "listings_nights_range",
      sql`${t.minNights} >= 1 and ${t.maxNights} >= ${t.minNights}`,
    ),
    check(
      "listings_country_code_upper",
      sql`${t.countryCode} = upper(${t.countryCode})`,
    ),
    check(
      "listings_accepts_something",
      sql`${t.acceptsSwaps} or ${t.acceptsPoints}`,
    ),
  ],
);

/**
 * Photos of a home, in the order the owner chose; the first one is the
 * cover. The files live in object storage in two sizes, already resized and
 * without the metadata cameras add (such as GPS); only addresses are here.
 */
export const listingPhotos = pgTable(
  "listing_photos",
  {
    id: id(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    position: smallint().notNull(),
    /** Word from PHOTO_ROOMS in @swapyx/validation, such as "workspace". */
    room: text(),
    /** Up to 2000 px, for the gallery. */
    largeUrl: text("large_url").notNull(),
    /** Up to 900 px, for cards and thumbnails. */
    cardUrl: text("card_url").notNull(),
    width: smallint().notNull(),
    height: smallint().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("listing_photos_listing_idx").on(t.listingId, t.position),
    check("listing_photos_position", sql`${t.position} >= 0`),
    check("listing_photos_size", sql`${t.width} > 0 and ${t.height} > 0`),
  ],
);

// ── Checks of homes ─────────────────────────────────────────────────────

export const homeCheckStatus = pgEnum("home_check_status", [
  /** The owner has a code and hasn't sent photos with it yet. */
  "started",
  "submitted",
  "verified",
  "rejected",
  /** Withdrawn, replaced, or the home moved. */
  "ended",
  /** Verified once, then taken back by us. */
  "revoked",
]);

/**
 * A check that a home is real and its owner can get into it: they take
 * photos there with a code we gave them, and a person at Swapyx compares
 * those with the listing.
 */
export const homeChecks = pgTable(
  "home_checks",
  {
    id: id(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    status: homeCheckStatus().notNull().default("started"),
    code: text().notNull(),
    /** From the pin to where the owner's phone said it was; null if they
     *  didn't share it. The place itself is never stored. */
    distanceM: integer("distance_m"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    /** Why not, or why it was taken back; the owner reads it. */
    reason: text(),
    decidedBy: uuid("decided_by").references(() => users.id, {
      onDelete: "set null",
    }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("home_checks_listing_idx").on(t.listingId, t.createdAt.desc()),
    uniqueIndex("home_checks_one_open_idx")
      .on(t.listingId)
      .where(sql`${t.status} in ('started', 'submitted')`),
    index("home_checks_waiting_idx")
      .on(t.submittedAt)
      .where(sql`${t.status} = 'submitted'`),
  ],
);

/**
 * The photos of a check. Here and not in the photo storage, which is public;
 * they are deleted as soon as the check is decided or ends.
 */
export const homeCheckPhotos = pgTable(
  "home_check_photos",
  {
    id: id(),
    checkId: uuid("check_id")
      .notNull()
      .references(() => homeChecks.id, { onDelete: "cascade" }),
    /** Word from HOME_CHECK_PHOTOS in @swapyx/validation. */
    kind: text().notNull(),
    /** WebP, without the metadata cameras add. */
    image: bytea().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("home_check_photos_kind_idx").on(t.checkId, t.kind)],
);

// ── Exchanges ───────────────────────────────────────────────────────────

export const exchangeKind = pgEnum("exchange_kind", [
  /** Each member stays at the other's home, at the same or other dates. */
  "reciprocal",
  /** The guest pays the host in points. */
  "points",
]);

export const exchangeStatus = pgEnum("exchange_status", [
  "requested",
  "confirmed",
  "declined",
  "withdrawn",
  "expired",
  "cancelled",
  "completed",
]);

export const exchanges = pgTable(
  "exchanges",
  {
    id: id(),
    kind: exchangeKind().notNull(),
    status: exchangeStatus().notNull().default("requested"),
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    hostId: uuid("host_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    hostListingId: uuid("host_listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "restrict" }),
    /** Only for reciprocal exchanges: where the host will stay. */
    requesterListingId: uuid("requester_listing_id").references(
      () => listings.id,
      { onDelete: "restrict" },
    ),
    /** What is paid, service fee included: the whole stay, or in a swap
     *  the difference between the two stays, 0 if they waive it. Set by the
     *  server from the homes' prices, never by the client. */
    pointsTotal: integer("points_total").notNull().default(0),
    /** The part of pointsTotal nobody receives. */
    pointsFee: integer("points_fee").notNull().default(0),
    /** Swaps only: the host gets the better stay, so the host pays. */
    pointsFromHost: boolean("points_from_host").notNull().default(false),
    /** Points a night of each home when the request was made; other dates
     *  are priced with these. Null on requests older than the columns. */
    hostHomePoints: integer("host_home_points"),
    requesterHomePoints: integer("requester_home_points"),
    /** Which of exchange_offers is on the table; pointsTotal and the
     *  calendar entries always carry that offer's points and dates. */
    offerNumber: smallint("offer_number").notNull().default(1),
    /** Points stays: the offer the host accepted while the guest still has
     *  to buy points. Other dates get a higher number, so they undo it. */
    hostAcceptedOffer: smallint("host_accepted_offer"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    cancelledBy: uuid("cancelled_by").references(() => users.id, {
      onDelete: "set null",
    }),
    closeReason: text("close_reason"),
    /** When the last check-out passed; reviews close 14 days later. */
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("exchanges_requester_idx").on(t.requesterId, t.createdAt.desc()),
    index("exchanges_host_idx").on(t.hostId, t.createdAt.desc()),
    index("exchanges_open_expiry_idx")
      .on(t.expiresAt)
      .where(sql`${t.status} = 'requested'`),
    /** One open request per member per home: a double click can't make two. */
    uniqueIndex("exchanges_one_open_request_idx")
      .on(t.requesterId, t.hostListingId)
      .where(sql`${t.status} = 'requested'`),
    check("exchanges_not_self", sql`${t.requesterId} <> ${t.hostId}`),
    check(
      "exchanges_completed_at",
      sql`(${t.status} = 'completed') = (${t.completedAt} is not null)`,
    ),
    check(
      "exchanges_kind_matches",
      sql`(${t.kind} = 'reciprocal') = (${t.requesterListingId} is not null)`,
    ),
    check(
      "exchanges_points_match_kind",
      sql`(${t.kind} = 'points' and ${t.pointsTotal} > 0 and not ${t.pointsFromHost}) or (${t.kind} = 'reciprocal' and ${t.pointsTotal} >= 0)`,
    ),
    check(
      "exchanges_points_fee_in_range",
      sql`${t.pointsFee} = 0 or (${t.pointsFee} > 0 and ${t.pointsFee} < ${t.pointsTotal})`,
    ),
  ],
);

/**
 * Append only: the dates each member put forward. The request is number 1;
 * every later one is a suggestion of other dates. The newest is the one on
 * the table, and it waits for the member who didn't make it.
 */
export const exchangeOffers = pgTable(
  "exchange_offers",
  {
    exchangeId: uuid("exchange_id")
      .notNull()
      .references(() => exchanges.id, { onDelete: "cascade" }),
    number: smallint().notNull(),
    proposerId: uuid("proposer_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** The requester's stay at the host's home. */
    checkIn: date("check_in").notNull(),
    checkOut: date("check_out").notNull(),
    /** Reciprocal only: the host's stay at the requester's home. */
    hostCheckIn: date("host_check_in"),
    hostCheckOut: date("host_check_out"),
    pointsTotal: integer("points_total").notNull().default(0),
    pointsFee: integer("points_fee").notNull().default(0),
    pointsFromHost: boolean("points_from_host").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.exchangeId, t.number] }),
    check(
      "exchange_offers_dates",
      sql`${t.checkOut} > ${t.checkIn} and ${t.hostCheckOut} > ${t.hostCheckIn}`,
    ),
    check(
      "exchange_offers_host_dates",
      sql`(${t.hostCheckIn} is null) = (${t.hostCheckOut} is null)`,
    ),
  ],
);

/** Append only: every status change, who made it and why. */
export const exchangeEvents = pgTable(
  "exchange_events",
  {
    id: id(),
    exchangeId: uuid("exchange_id")
      .notNull()
      .references(() => exchanges.id, { onDelete: "cascade" }),
    /** Null when the system acted, such as an expiry. */
    actorId: uuid("actor_id").references(() => users.id, {
      onDelete: "set null",
    }),
    fromStatus: exchangeStatus("from_status"),
    toStatus: exchangeStatus("to_status").notNull(),
    reason: text(),
    createdAt: createdAt(),
  },
  (t) => [index("exchange_events_exchange_idx").on(t.exchangeId, t.createdAt)],
);

// ── Calendar ────────────────────────────────────────────────────────────

export const calendarEntryKind = pgEnum("calendar_entry_kind", [
  /** A guest staying, from an exchange. */
  "stay",
  /** The owner closed these dates. */
  "block",
]);
export const calendarEntryStatus = pgEnum("calendar_entry_status", [
  /** Asked for, not yet agreed. Many can overlap. */
  "tentative",
  /** Agreed. Never overlaps another confirmed entry on the same listing. */
  "confirmed",
  "cancelled",
]);

export const calendarEntries = pgTable(
  "calendar_entries",
  {
    id: id(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    kind: calendarEntryKind().notNull(),
    status: calendarEntryStatus().notNull(),
    checkIn: date("check_in").notNull(),
    checkOut: date("check_out").notNull(),
    period: daterange().generatedAlwaysAs(
      sql`daterange("check_in", "check_out", '[)')`,
    ),
    exchangeId: uuid("exchange_id").references(() => exchanges.id, {
      onDelete: "cascade",
    }),
    guestId: uuid("guest_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("calendar_entries_listing_idx").on(t.listingId, t.checkIn),
    index("calendar_entries_exchange_idx").on(t.exchangeId),
    check("calendar_entries_dates", sql`${t.checkOut} > ${t.checkIn}`),
    check(
      "calendar_entries_stay_has_exchange",
      sql`(${t.kind} = 'stay') = (${t.exchangeId} is not null and ${t.guestId} is not null)`,
    ),
  ],
);

// ── Points accounts ─────────────────────────────────────────────────────

/**
 * The balance a member can spend now and the part set aside for confirmed
 * stays. Kept in step with points_ledger and points_holds in the same
 * transaction; available + held always equals the sum of the ledger.
 * The checks make overspending impossible even under concurrency: a
 * second spend waits for the row lock and then fails the check.
 */
export const pointsAccounts = pgTable(
  "points_accounts",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    available: integer().notNull().default(0),
    held: integer().notNull().default(0),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("points_accounts_available_non_negative", sql`${t.available} >= 0`),
    check("points_accounts_held_non_negative", sql`${t.held} >= 0`),
  ],
);

// ── Messaging ───────────────────────────────────────────────────────────

export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    /** Every exchange has exactly one conversation. */
    exchangeId: uuid("exchange_id")
      .unique()
      .references(() => exchanges.id, { onDelete: "cascade" }),
    lastMessageSeq: bigint("last_message_seq", { mode: "number" })
      .notNull()
      .default(0),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("conversations_last_message_idx").on(t.lastMessageAt.desc())],
);

export const conversationParticipants = pgTable(
  "conversation_participants",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Everything up to this message is read. Only ever moves forward. */
    lastReadSeq: bigint("last_read_seq", { mode: "number" })
      .notNull()
      .default(0),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
    mutedUntil: timestamp("muted_until", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.conversationId, t.userId] }),
    index("conversation_participants_user_idx").on(t.userId),
  ],
);

export const messageKind = pgEnum("message_kind", ["text", "system"]);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    /** Database-assigned order, the same for every reader. */
    seq: bigint({ mode: "number" }).notNull().generatedAlwaysAsIdentity(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    /** Null for system messages, such as "Request accepted". */
    senderId: uuid("sender_id").references(() => users.id, {
      onDelete: "set null",
    }),
    kind: messageKind().notNull().default("text"),
    body: text().notNull(),
    /** True when contact details were hidden before a confirmed exchange. */
    redacted: boolean().notNull().default(false),
    /** Chosen by the sender's device; a resend with the same id is a no-op. */
    clientId: text("client_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("messages_conversation_seq_idx").on(t.conversationId, t.seq),
    uniqueIndex("messages_sender_client_idx").on(t.senderId, t.clientId),
    check(
      "messages_body_length",
      sql`char_length(${t.body}) between 1 and 4000`,
    ),
    check(
      "messages_kind_sender",
      sql`(${t.kind} = 'system') = (${t.senderId} is null)`,
    ),
  ],
);

/** A member who blocked another: no new requests or messages between them. */
export const userBlocks = pgTable(
  "user_blocks",
  {
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    check("user_blocks_not_self", sql`${t.blockerId} <> ${t.blockedId}`),
  ],
);

// ── Outbox ──────────────────────────────────────────────────────────────

/**
 * Events written in the same transaction as the change they describe, then
 * delivered by a worker (emails, push, search index). Nothing is lost if a
 * worker dies, and nothing is sent for a change that rolled back.
 */
export const outboxEvents = pgTable(
  "outbox_events",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    topic: text().notNull(),
    payload: jsonb().$type<Record<string, unknown>>().notNull(),
    attempts: smallint().notNull().default(0),
    availableAt: timestamp("available_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: createdAt(),
  },
  (t) => [
    index("outbox_events_pending_idx")
      .on(t.availableAt)
      .where(sql`${t.processedAt} is null`),
  ],
);
