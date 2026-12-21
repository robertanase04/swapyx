import { sql } from "drizzle-orm";
import {
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";
import { users } from "./account";

/**
 * Outgoing e-mail. Every e-mail Swapyx sends gets one row here before it
 * goes to the provider, keyed by a dedupe key, so a retried outbox event
 * or a cron that runs twice sends it once. Rows older than 90 days are
 * deleted by pruneEmailDeliveries.
 */

export const emailStatus = pgEnum("email_status", [
  /** Claimed by a worker, about to be handed to the provider. */
  "sending",
  "sent",
  /** The provider refused it or was down; tried again later. */
  "failed",
  /** Not sent on purpose: switched off, suppressed, or no longer relevant. */
  "skipped",
  /** Provider webhooks (once there is a provider). */
  "delivered",
  "bounced",
  "complained",
]);

export const emailDeliveries = pgTable(
  "email_deliveries",
  {
    id: uuid().primaryKey().$defaultFn(uuidv7),
    /** Such as "outbox:812:host" or "trip-reminder:<exchange>:7d:<user>". */
    dedupeKey: text("dedupe_key").notNull(),
    /** Null for e-mails to an address with no account yet. */
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    toEmail: text("to_email").notNull(),
    template: text().notNull(),
    subject: text().notNull(),
    /** Kept so the dev mailbox can show it; dropped with the row. */
    textBody: text("text_body"),
    htmlBody: text("html_body"),
    status: emailStatus().notNull().default("sending"),
    skipReason: text("skip_reason"),
    /** "log" until a provider is chosen. */
    provider: text(),
    providerMessageId: text("provider_message_id"),
    error: text(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("email_deliveries_dedupe_idx").on(t.dedupeKey),
    index("email_deliveries_user_idx").on(t.userId, t.createdAt.desc()),
    index("email_deliveries_created_idx").on(t.createdAt.desc()),
    index("email_deliveries_provider_msg_idx")
      .on(t.provider, t.providerMessageId)
      .where(sql`${t.providerMessageId} is not null`),
  ],
);

/**
 * Addresses Swapyx must not e-mail again (hard bounce, spam complaint),
 * filled from the provider's webhooks. Security e-mails still go out to
 * a bounced address only if the member changes it.
 */
export const emailSuppressions = pgTable("email_suppressions", {
  /** Lowercase. */
  email: text().primaryKey(),
  reason: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
