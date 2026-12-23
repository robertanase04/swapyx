import { securityEvents, type Database } from "@swapyx/db";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { Mail } from "./auth";

/**
 * Keeps the log under Account › Security, and tells a member by e-mail
 * about what a thief would do first: signing in from a new device, or
 * changing how signing in works.
 */

const KNOWN_DEVICE = "known_device";
const YEAR_SECONDS = 60 * 60 * 24 * 365;
/** Members who can share one browser and still be recognised. */
const MEMBERS_PER_DEVICE = 5;

type EventType = (typeof securityEvents.$inferInsert)["type"];

/** Whether an event of one of these types is the newest of them. */
async function latestIs(
  db: Database,
  userId: string,
  type: EventType,
  among: EventType[],
): Promise<boolean> {
  const [latest] = await db
    .select({ type: securityEvents.type })
    .from(securityEvents)
    .where(
      and(
        eq(securityEvents.userId, userId),
        inArray(securityEvents.type, among),
      ),
    )
    .orderBy(desc(securityEvents.createdAt), desc(securityEvents.id))
    .limit(1);
  return latest?.type === type;
}

/** Goes after the two-factor plugin: a password alone is not a sign-in yet
 *  for a member with two steps, and that plugin takes the session back. */
export function watchAccount(options: {
  db: Database;
  baseURL: string;
  sendQuietly: (mail: Mail) => Promise<void>;
}): BetterAuthPlugin {
  const { db, sendQuietly } = options;
  const link = `${options.baseURL}/account/security`;

  const watch = createAuthMiddleware(async (ctx) => {
    const { returned } = ctx.context;
    // A redirect is thrown too, and ends a sign-in with Google as it should.
    if (isAPIError(returned) && returned.status !== "FOUND") return;
    const userAgent = ctx.headers?.get("user-agent") ?? null;
    const before = ctx.context.session;

    if (before) {
      const { id: userId, email } = before.user;
      const log = (type: EventType) =>
        db.insert(securityEvents).values({ userId, type, userAgent });
      switch (ctx.path) {
        case "/change-password":
          await log("password_changed");
          return sendQuietly({
            kind: "password_changed",
            to: email,
            link: `${options.baseURL}/forgot-password`,
          });
        case "/two-factor/verify-totp": {
          // The same call also just checks a code.
          const known = await latestIs(db, userId, "two_factor_enabled", [
            "two_factor_enabled",
            "two_factor_disabled",
          ]);
          if (known) return;
          await log("two_factor_enabled");
          return sendQuietly({ kind: "two_factor_enabled", to: email, link });
        }
        case "/two-factor/disable":
          await log("two_factor_disabled");
          return sendQuietly({ kind: "two_factor_disabled", to: email, link });
        case "/passkey/verify-registration":
          await log("passkey_added");
          return sendQuietly({ kind: "passkey_added", to: email, link });
        case "/passkey/delete-passkey":
          await log("passkey_removed");
          return sendQuietly({ kind: "passkey_removed", to: email, link });
      }
      return;
    }

    // Reading a session can renew it, which is not a sign-in.
    const signedIn = ctx.context.newSession;
    if (!signedIn || ctx.path === "/get-session") return;
    const userId = signedIn.user.id;

    const cookie = ctx.context.createAuthCookie(KNOWN_DEVICE, {
      maxAge: YEAR_SECONDS,
    });
    const members = (
      (await ctx.getSignedCookie(cookie.name, ctx.context.secret)) || ""
    )
      .split(".")
      .filter(Boolean);
    const known = members.includes(userId);
    // Someone who just joined has no other device to compare with.
    const [earlier] = known
      ? []
      : await db
          .select({ id: securityEvents.id })
          .from(securityEvents)
          .where(
            and(
              eq(securityEvents.userId, userId),
              inArray(securityEvents.type, ["sign_in", "new_device"]),
            ),
          )
          .limit(1);

    await db.insert(securityEvents).values({
      userId,
      type: earlier ? "new_device" : "sign_in",
      ip: signedIn.session.ipAddress ?? null,
      userAgent: signedIn.session.userAgent ?? userAgent,
    });
    await ctx.setSignedCookie(
      cookie.name,
      [userId, ...members.filter((id) => id !== userId)]
        .slice(0, MEMBERS_PER_DEVICE)
        .join("."),
      ctx.context.secret,
      cookie.attributes,
    );
    if (earlier) {
      await sendQuietly({
        kind: "new_device",
        to: signedIn.user.email,
        link,
        userAgent: signedIn.session.userAgent ?? userAgent,
      });
    }
  });

  return {
    id: "swapyx-watch",
    hooks: { after: [{ matcher: () => true, handler: watch }] },
  };
}
