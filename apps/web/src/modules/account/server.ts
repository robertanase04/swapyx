import "server-only";

import { coverPhotoSql, getBalance, pointsExpiringBy } from "@swapyx/core";
import {
  accounts,
  getDb,
  identityVerifications,
  notificationPreferences,
  passkeys,
  securityEvents,
  sessions,
  subscriptions,
  userPreferences,
  userPrivate,
  userProfiles,
  users,
} from "@swapyx/db";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { datesIn } from "@/lib/dates";
import { getKnown } from "@/lib/known-server";
import {
  channels,
  notificationCategories,
  notificationDefaults,
  type Category,
  type Channel,
} from "./notifications";

export { loadMember } from "./member";

/** Everything here is for the member's own eyes: always pass their own id. */

export async function getProfile(userId: string) {
  const db = getDb();
  const [[profile], [personal]] = await Promise.all([
    db.select().from(userProfiles).where(eq(userProfiles.userId, userId)),
    db.select().from(userPrivate).where(eq(userPrivate.userId, userId)),
  ]);
  return { profile: profile ?? null, personal: personal ?? null };
}

export async function getPreferences(userId: string) {
  const [row] = await getDb()
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId));
  // The same defaults as the table's columns.
  return (
    row ?? {
      locale: "en",
      currency: "EUR",
      timeZone: "Europe/Bucharest",
      units: "metric",
      verifiedOnlyRequests: false,
      minStayWeeks: 1,
      profileInSearchEngines: true,
      readReceipts: true,
    }
  );
}

/** Which switches are on: the member's changes over the defaults. */
export async function getNotificationSwitches(
  userId: string,
): Promise<Record<Category, Record<Channel, boolean>>> {
  const rows = await getDb()
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId));
  const changed = new Map(
    rows.map((row) => [`${row.category}:${row.channel}`, row.enabled]),
  );
  return Object.fromEntries(
    notificationCategories.map((category) => [
      category,
      Object.fromEntries(
        channels.map((channel) => [
          channel,
          changed.get(`${category}:${channel}`) ??
            notificationDefaults[category].includes(channel),
        ]),
      ),
    ]),
  ) as Record<Category, Record<Channel, boolean>>;
}

// ── Verification ────────────────────────────────────────────────────────

export type CheckStatus = "verified" | "pending" | "rejected" | "none";

/** The home of theirs that got the furthest, and where its check is. */
async function homeVerification(
  userId: string,
): Promise<{ status: CheckStatus; listingId: string | null }> {
  const { rows } = await getDb().execute<{
    id: string;
    verified: boolean;
    check: string | null;
  }>(sql`
    select l.id, l.verified_at is not null as verified,
           (select c.status from home_checks c where c.listing_id = l.id
             order by c.created_at desc, c.id desc limit 1) as check
    from listings l
    where l.owner_id = ${userId}::uuid and l.status <> 'archived'
    order by l.status = 'published' desc, l.created_at, l.id
  `);
  const verified = rows.find((row) => row.verified);
  if (verified) return { status: "verified", listingId: verified.id };
  const waiting = rows.find((row) => row.check === "submitted");
  if (waiting) return { status: "pending", listingId: waiting.id };
  const failed = rows.find(
    (row) => row.check === "rejected" || row.check === "revoked",
  );
  if (failed) return { status: "rejected", listingId: failed.id };
  return { status: "none", listingId: rows[0]?.id ?? null };
}

export async function getVerification(userId: string) {
  const db = getDb();
  const [[user], rows, home] = await Promise.all([
    db
      .select({
        email: users.email,
        emailVerified: users.emailVerified,
        phone: userPrivate.phone,
        phoneVerified: userPrivate.phoneVerified,
      })
      .from(users)
      .leftJoin(userPrivate, eq(userPrivate.userId, users.id))
      .where(eq(users.id, userId)),
    db
      .select()
      .from(identityVerifications)
      .where(eq(identityVerifications.userId, userId))
      .orderBy(desc(identityVerifications.createdAt)),
    homeVerification(userId),
  ]);
  const check = (kind: "identity" | "linkedin") => {
    const own = rows.filter((row) => row.kind === kind);
    const latest = own.find((row) => row.status === "verified") ?? own[0];
    const status: CheckStatus =
      !latest || latest.status === "expired" ? "none" : latest.status;
    return { status, failureReason: latest?.failureReason ?? null };
  };
  return {
    email: { value: user?.email ?? "", verified: user?.emailVerified ?? false },
    phone: {
      value: user?.phone ?? null,
      verified: user?.phoneVerified ?? false,
    },
    identity: check("identity"),
    home,
    linkedin: check("linkedin"),
  };
}

// ── Security ────────────────────────────────────────────────────────────

/** Events the member should look at twice. */
const ALERTS = new Set<(typeof securityEvents.$inferSelect)["type"]>([
  "sign_in_failed",
  "new_device",
  "two_factor_disabled",
]);

type SecurityTexts = Awaited<ReturnType<typeof getTranslations<"security">>>;

/** "Chrome on macOS" from a browser's user agent. */
function deviceName(
  userAgent: string | null,
  t: SecurityTexts,
): { name: string; phone: boolean } {
  const ua = userAgent ?? "";
  const phone = /iPhone|iPad|Android|Mobile/i.test(ua);
  // Seeded events hold the finished name already.
  if (ua && !ua.includes("/")) return { name: ua, phone };
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\/|FxiOS\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : t("unknownBrowser");
  const system = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Windows/.test(ua)
            ? "Windows"
            : /Linux/.test(ua)
              ? "Linux"
              : null;
  return {
    name: system ? t("deviceOn", { browser, system }) : browser,
    phone,
  };
}

export async function getSecurity(userId: string, currentToken: string | null) {
  const db = getDb();
  const t = await getTranslations("security");
  const eventNames = await getTranslations("securityEvents");
  const [[user], open, logins, keys, events] = await Promise.all([
    db.select().from(users).where(eq(users.id, userId)),
    db
      .select()
      .from(sessions)
      .where(
        and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date())),
      )
      .orderBy(desc(sessions.updatedAt))
      .limit(30),
    db
      .select({ provider: accounts.providerId })
      .from(accounts)
      .where(eq(accounts.userId, userId)),
    db
      .select({ id: passkeys.id })
      .from(passkeys)
      .where(eq(passkeys.userId, userId)),
    db
      .select()
      .from(securityEvents)
      .where(eq(securityEvents.userId, userId))
      .orderBy(desc(securityEvents.createdAt))
      .limit(10),
  ]);
  return {
    emailVerified: user?.emailVerified ?? false,
    twoFactor: user?.twoFactorEnabled ?? false,
    hasPassword: logins.some((login) => login.provider === "credential"),
    providers: new Set(logins.map((login) => login.provider)),
    passkeys: keys.length,
    // Session tokens stay on the server: whoever has one is signed in.
    sessions: open
      .map((session) => ({
        id: session.id,
        device: deviceName(session.userAgent, t),
        lastActive: session.updatedAt,
        current: session.token === currentToken,
      }))
      .sort((a, b) => Number(b.current) - Number(a.current)),
    activity: events.map((event) => ({
      id: event.id,
      label: eventNames(event.type),
      alert: ALERTS.has(event.type),
      detail: [deviceName(event.userAgent, t).name, event.location]
        .filter(Boolean)
        .join(" · "),
      when: event.createdAt,
    })),
  };
}

// ── Wallet ──────────────────────────────────────────────────────────────

export type LedgerEntry = {
  id: string;
  label: string;
  detail: string;
  amount: number;
  kind: "earned" | "spent" | "bonus";
};

export async function getLedger(
  userId: string,
  limit: number,
): Promise<LedgerEntry[]> {
  const { rows } = await getDb().execute<{
    id: string;
    kind: string;
    amount: number;
    description: string;
    created_at: string;
    city: string | null;
    other_name: string | null;
    check_in: string | null;
    check_out: string | null;
  }>(sql`
    select l.id, l.kind, l.amount, l.description, l.created_at,
           h.city, p.display_name as other_name, c.check_in, c.check_out
    from points_ledger l
    left join exchanges e on e.id = l.exchange_id
    left join listings h on h.id = e.host_listing_id
    left join user_profiles p on p.user_id =
      case when e.host_id = l.user_id then e.requester_id else e.host_id end
    left join calendar_entries c
      on c.exchange_id = e.id and c.listing_id = e.host_listing_id
    where l.user_id = ${userId}::uuid
    order by l.created_at desc, l.id desc
    limit ${limit}
  `);
  const t = await getTranslations("wallet");
  const known = await getKnown();
  const dates = datesIn(await getLocale());
  return rows.map((row) => {
    const other = row.other_name ?? t("aMember");
    const label =
      row.kind === "hosting_earned"
        ? t("hosted", { name: other })
        : row.kind === "stay_spent"
          ? t("stayed", { name: other, city: row.city ?? "" })
          : known(row.description);
    return {
      id: row.id,
      label,
      detail:
        row.check_in && row.check_out
          ? dates.stay(row.check_in, row.check_out)
          : dates.date(row.created_at),
      amount: row.amount,
      kind: /bonus|adjustment|refund/.test(row.kind)
        ? "bonus"
        : row.amount > 0
          ? "earned"
          : "spent",
    };
  });
}

/** The end of a founding member's free months, while they last. */
function freeMonths({ freeUntil }: { freeUntil: Date | null }): Date | null {
  return freeUntil && freeUntil > new Date() ? freeUntil : null;
}

export async function getWallet(userId: string) {
  const db = getDb();
  const [ledger, points, holds, expiring, [subscription]] = await Promise.all([
    getLedger(userId, 100),
    getBalance(db, userId),
    db.execute<{
      id: string;
      amount: number;
      city: string;
      check_in: string;
      check_out: string;
    }>(sql`
      select h.id, h.amount, l.city, c.check_in, c.check_out
      from points_holds h
      join exchanges e on e.id = h.exchange_id
      join listings l on l.id = e.host_listing_id
      join calendar_entries c on c.exchange_id = e.id and c.listing_id = l.id
      where h.user_id = ${userId}::uuid and h.status = 'held'
      order by c.check_in
    `),
    pointsExpiringBy(db, userId, new Date(Date.now() + 90 * 86_400_000)),
    db.select().from(subscriptions).where(eq(subscriptions.userId, userId)),
  ]);
  const dates = datesIn(await getLocale());
  return {
    ledger,
    points,
    holds: holds.rows.map((hold) => ({
      id: hold.id,
      amount: hold.amount,
      label: `${hold.city}, ${dates.stay(hold.check_in, hold.check_out)}`,
    })),
    expiringSoon: expiring,
    plan:
      subscription?.plan === "pro" && subscription.status !== "canceled"
        ? {
            pro: true as const,
            trial: subscription.status === "trialing",
            until: subscription.currentPeriodEnd,
            ends: subscription.cancelAtPeriodEnd,
            pastDue: subscription.status === "past_due",
            freeUntil: freeMonths(subscription),
          }
        : {
            pro: false as const,
            pastDue: false,
            freeUntil: subscription ? freeMonths(subscription) : null,
          },
    trialUsed: Boolean(subscription?.trialUsedAt),
    /** They have a customer record at Stripe, so its portal opens. */
    hasPaid: Boolean(subscription?.stripeCustomerId),
  };
}

// ── Homes ───────────────────────────────────────────────────────────────

/** All the member's homes, drafts and paused ones too. */
export async function getOwnHomes(userId: string) {
  const { rows } = await getDb().execute<{
    id: string;
    status: "draft" | "published" | "paused" | "archived";
    /** Paused because the membership ended, not by the member. */
    membership_paused_at: string | null;
    /** Hidden by us after a report: only we can undo it. */
    moderation_hidden_at: string | null;
    title: string;
    city: string;
    neighborhood: string | null;
    wifi_mbps: number | null;
    wifi_tested_at: string | null;
    workspace_note: string | null;
    description: string;
    house_rules: string[];
    points_per_night: number;
    accepts_points: boolean;
    photo_url: string | null;
  }>(sql`
    select id, status, membership_paused_at, moderation_hidden_at, title, city, neighborhood, wifi_mbps, wifi_tested_at,
           workspace_note, description, house_rules, points_per_night,
           accepts_points, ${coverPhotoSql("listings")} as photo_url
    from listings
    where owner_id = ${userId}::uuid and status <> 'archived'
    order by status = 'published' desc, created_at, id
  `);
  return rows;
}

// ── Reviews of finished stays ───────────────────────────────────────────

/** For each exchange: what the member may know about its two reviews. */
export async function getReviewStates(userId: string, exchangeIds: string[]) {
  const states = new Map<
    string,
    { mine: boolean; theirsWritten: boolean; received: number | null }
  >();
  if (exchangeIds.length === 0) return states;
  const { rows } = await getDb().execute<{
    exchange_id: string;
    mine: boolean;
    theirs_written: boolean;
    received: number | null;
  }>(sql`
    select exchange_id,
           bool_or(author_id = ${userId}::uuid) as mine,
           bool_or(author_id <> ${userId}::uuid) as theirs_written,
           -- Double blind: their stars only once published.
           max(rating) filter (
             where author_id <> ${userId}::uuid and published_at is not null
           ) as received
    from reviews
    where exchange_id in (${sql.join(
      exchangeIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
    group by exchange_id
  `);
  for (const row of rows) {
    states.set(row.exchange_id, {
      mine: row.mine,
      theirsWritten: row.theirs_written,
      received: row.received,
    });
  }
  return states;
}
