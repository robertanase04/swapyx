import type { Executor } from "@swapyx/core";
import { sql } from "drizzle-orm";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { EmailCategory } from "./templates";

/**
 * Which e-mails a member gets. notification_preferences holds only the
 * switches a member changed; everything else follows these defaults
 * (the same ones Account › Notifications shows).
 */
export const EMAIL_DEFAULTS: Record<
  Exclude<EmailCategory, "security">,
  boolean
> = {
  swap_requests: true,
  messages: true,
  trip_reminders: true,
  matches: true,
  reviews: true,
  points: true,
  news: false,
};

export type Recipient = {
  userId: string;
  email: string;
  name: string;
  locale: string;
  emailVerified: boolean;
  status: "active" | "suspended" | "pending_deletion";
};

/** What we need to e-mail a member, or null if they don't exist or their
 *  data was erased. */
export async function loadRecipient(
  db: Executor,
  userId: string,
): Promise<Recipient | null> {
  const { rows } = await db.execute<{
    id: string;
    email: string;
    name: string;
    locale: string | null;
    email_verified: boolean;
    status: Recipient["status"];
  }>(sql`
    select u.id, u.email, coalesce(nullif(p.display_name, ''), nullif(u.name, ''), split_part(u.email, '@', 1)) as name,
           pref.locale, u.email_verified, u.status
    from users u
    left join user_profiles p on p.user_id = u.id
    left join user_preferences pref on pref.user_id = u.id
    where u.id = ${userId}::uuid and u.status <> 'erased'
  `);
  const row = rows[0];
  if (!row) return null;
  return {
    userId: row.id,
    email: row.email,
    name: row.name,
    locale: row.locale ?? "en",
    emailVerified: row.email_verified,
    status: row.status,
  };
}

/** Is e-mail for this category on for this member? */
export async function emailEnabled(
  db: Executor,
  userId: string,
  category: EmailCategory,
): Promise<boolean> {
  if (category === "security") return true;
  const { rows } = await db.execute<{ enabled: boolean }>(sql`
    select enabled from notification_preferences
    where user_id = ${userId}::uuid and category = ${category}::notification_category
      and channel = 'email'
  `);
  return rows[0]?.enabled ?? EMAIL_DEFAULTS[category];
}

export async function setEmailEnabled(
  db: Executor,
  userId: string,
  category: Exclude<EmailCategory, "security">,
  enabled: boolean,
): Promise<void> {
  await db.execute(sql`
    insert into notification_preferences (user_id, category, channel, enabled, updated_at)
    values (${userId}::uuid, ${category}::notification_category, 'email', ${enabled}, now())
    on conflict (user_id, category, channel)
    do update set enabled = excluded.enabled, updated_at = now()
  `);
}

// ── One-click unsubscribe ───────────────────────────────────────────────

/**
 * A link that turns one category off without signing in, as mail apps
 * expect (RFC 8058). The token is the member id and category, signed with
 * the server secret: it can't be guessed or changed to another member.
 * It doesn't expire, because old e-mails must keep working.
 */
export function unsubscribeToken(
  secret: string,
  userId: string,
  category: EmailCategory,
): string {
  const payload = `${userId}.${category}`;
  const signature = createHmac("sha256", secret)
    .update(`unsubscribe:${payload}`)
    .digest("base64url")
    .slice(0, 32);
  return `${Buffer.from(payload).toString("base64url")}.${signature}`;
}

export function readUnsubscribeToken(
  secret: string,
  token: string,
): { userId: string; category: Exclude<EmailCategory, "security"> } | null {
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  const payload = Buffer.from(encoded, "base64url").toString("utf8");
  const [userId, category] = payload.split(".");
  if (!userId || !category || !(category in EMAIL_DEFAULTS)) return null;
  const expected = unsubscribeToken(
    secret,
    userId,
    category as EmailCategory,
  ).split(".")[1]!;
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { userId, category: category as Exclude<EmailCategory, "security"> };
}
