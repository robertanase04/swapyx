import { passkey } from "@better-auth/passkey";
import {
  accounts,
  pointsAccounts,
  schema,
  securityEvents,
  userProfiles,
  users,
  verifications,
  type Database,
} from "@swapyx/db";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { captcha, emailOTP, twoFactor } from "better-auth/plugins";
import { and, eq, gt, like, sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { PASSWORD_MAX, PASSWORD_MIN, unmetPasswordRules } from "./password";
import { watchAccount } from "./watch";

/**
 * Sign-in for Swapyx, on Better Auth. Sessions, linked logins, passkeys and
 * 2FA secrets live in our Postgres (tables sessions, accounts, passkeys,
 * two_factors, verifications), keyed on users.id.
 *
 * Ways in:
 *  - e-mail and password (verified e-mail required), or a 6-digit e-mail code
 *  - Google, Apple, LinkedIn, each on only when its keys are set
 *  - passkeys (Face ID, Touch ID, Windows Hello, security keys)
 *  - two-step verification with an app (TOTP) and backup codes
 */

/**
 * What an e-mail is for and the secret in it. The words belong to whoever
 * sends it, in the reader's language (@swapyx/notifications).
 */
export type Mail = { to: string } & (
  | { kind: "sign_in_code"; code: string }
  | {
      kind:
        | "confirm_email"
        | "account_exists"
        | "reset_password"
        | "password_changed"
        /** To the new address: opening the link moves the account to it. */
        | "confirm_new_email"
        /** To the old address, once the account has moved. */
        | "email_changed"
        | "two_factor_enabled"
        | "two_factor_disabled"
        | "passkey_added"
        | "passkey_removed";
      link: string;
    }
  | { kind: "new_device"; link: string; userAgent: string | null }
);

export type AuthConfig = {
  db: Database;
  /** 32+ random bytes, from BETTER_AUTH_SECRET. */
  secret: string;
  /** Where the site is served, such as https://swapyx.com. */
  baseURL: string;
  /** Delivers an e-mail; until a provider is chosen it can log instead. */
  sendMail: (mail: Mail) => Promise<void>;
  /**
   * Finishes work after the answer has left, such as after() in Next. Without
   * it a password reset answers more slowly for an address with an account.
   */
  afterResponse?: (work: Promise<void>) => void;
  /** After a member's address changed, for services that keep a copy. */
  onEmailChanged?: (userId: string, email: string) => Promise<void>;
  social?: {
    google?: { clientId: string; clientSecret: string };
    apple?: {
      clientId: string;
      clientSecret: string;
      appBundleIdentifier?: string;
    };
    linkedin?: { clientId: string; clientSecret: string };
  };
  /** Framework glue, such as nextCookies() in the web app. */
  plugins?: BetterAuthPlugin[];
  /** False refuses new e-mail and password accounts. Defaults to true. */
  signUp?: boolean;
  /**
   * Cloudflare Turnstile's secret key. With it, creating an account and
   * asking for a password reset need the token of a passed check, in the
   * x-captcha-response header.
   */
  turnstileSecret?: string;
  /** Tests turn this off; production keeps it on. */
  rateLimit?: boolean;
};

const NAME_MAX = 50;
/** Where a password is chosen, and the field it comes in. */
const NEW_PASSWORDS: Record<string, string> = {
  "/sign-up/email": "password",
  "/reset-password": "newPassword",
  "/change-password": "newPassword",
  "/email-otp/reset-password": "password",
};
const RESET_LINK_SECONDS = 60 * 60;
/** Links that can work at once; asking for more sends nothing. */
const RESET_LINKS_MAX = 3;

/** Better Auth's name for a reset link in the verifications table. */
const resetLink = (token: string) => `reset-password:${token}`;

const liveResetLinks = (userId: string) =>
  and(
    eq(verifications.value, userId),
    like(verifications.identifier, resetLink("%")),
    gt(verifications.expiresAt, new Date()),
  );

/** Whether a link from a "reset your password" e-mail can still be used. */
export async function resetLinkWorks(
  db: Database,
  token: string,
): Promise<boolean> {
  const [link] = await db
    .select({ id: verifications.id })
    .from(verifications)
    .where(
      and(
        eq(verifications.identifier, resetLink(token)),
        gt(verifications.expiresAt, new Date()),
      ),
    );
  return link !== undefined;
}

/**
 * Forgets a sign-up that was never confirmed, so that signing up again with
 * the same address starts over: the newest name and password count, and the
 * link in the older e-mail stops working. Only accounts nobody ever got
 * into are removed, not one opened with a social login.
 */
async function forgetUnconfirmedSignUp(db: Database, email: string) {
  await db.delete(users).where(
    and(
      eq(users.email, email.toLowerCase()),
      eq(users.emailVerified, false),
      eq(users.status, "active"),
      sql`not exists (select 1 from security_events e where e.user_id = ${users.id})`,
      sql`not exists (select 1 from sessions s where s.user_id = ${users.id})`,
      sql`not exists (
        select 1 from accounts a
        where a.user_id = ${users.id} and a.provider_id <> 'credential'
      )`,
    ),
  );
}

/**
 * The address an account is moving away from, when a confirmation link is
 * for a new address and not for a new account. Only reads the link: Better
 * Auth checks its signature.
 */
function movingFrom(link: string | undefined): string | null {
  try {
    const token = new URL(link!).searchParams.get("token")!;
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1]!, "base64url").toString(),
    ) as { email?: string; updateTo?: string };
    return (payload.updateTo && payload.email) || null;
  } catch {
    return null;
  }
}

/** A stolen open session must not be enough to take the account over. */
async function requirePassword(
  db: Database,
  userId: string,
  password: unknown,
  verify: (data: { hash: string; password: string }) => Promise<boolean>,
) {
  const [login] = await db
    .select({ hash: accounts.password })
    .from(accounts)
    .where(
      and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")),
    );
  // Someone who only ever used Google or Apple has none.
  if (!login?.hash) return;
  if (
    typeof password !== "string" ||
    !(await verify({ hash: login.hash, password }))
  ) {
    throw new APIError("BAD_REQUEST", {
      code: "INVALID_PASSWORD",
      message: "Invalid password",
    });
  }
}

export function createAuth(config: AuthConfig) {
  const { db } = config;
  const passkeyId = new URL(config.baseURL).hostname;

  /** For e-mails whose sending must not show in the answer, or undo it. */
  async function sendQuietly(mail: Mail) {
    const work = config.sendMail(mail).catch((error: unknown) => {
      console.error("Account e-mail failed", error);
    });
    if (config.afterResponse) config.afterResponse(work);
    else await work;
  }

  return betterAuth({
    appName: "Swapyx",
    secret: config.secret,
    baseURL: config.baseURL,
    basePath: "/api/auth",
    trustedOrigins: [config.baseURL],

    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
        twoFactor: schema.twoFactors,
        passkey: schema.passkeys,
        rateLimit: schema.rateLimits,
      },
    }),

    advanced: {
      database: { generateId: () => uuidv7() },
      cookiePrefix: "swapyx",
      useSecureCookies: config.baseURL.startsWith("https://"),
    },

    emailAndPassword: {
      enabled: true,
      disableSignUp: config.signUp === false,
      requireEmailVerification: true,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
      // The form answers the same whether or not the address has an account.
      sendResetPassword: async ({ user, token }) => {
        // Counts this one too, so nobody can fill a member's inbox.
        const live = await db.$count(verifications, liveResetLinks(user.id));
        if (live > RESET_LINKS_MAX) return;
        // Straight to our page, with the secret after the "?", where error
        // reports leave it out.
        await sendQuietly({
          kind: "reset_password",
          to: user.email,
          link: `${config.baseURL}/reset-password?token=${token}`,
        });
      },
      onPasswordReset: async ({ user }, request) => {
        await db.delete(verifications).where(liveResetLinks(user.id));
        // The link came from their inbox, which is what confirming asks for.
        await db
          .update(users)
          .set({ emailVerified: true })
          .where(eq(users.id, user.id));
        await db.insert(securityEvents).values({
          userId: user.id,
          type: "password_changed",
          userAgent: request?.headers.get("user-agent") ?? null,
        });
        await sendQuietly({
          kind: "password_changed",
          to: user.email,
          link: `${config.baseURL}/forgot-password`,
        });
      },
      // The sign-up form answers the same whether or not the address has an
      // account; only the owner of the inbox is told.
      onExistingUserSignUp: async ({ user }) => {
        await config.sendMail({
          kind: "account_exists",
          to: user.email,
          link: `${config.baseURL}/sign-in`,
        });
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      // The link only confirms the address; signing in takes the password.
      autoSignInAfterVerification: false,
      expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user, url }) => {
        await config.sendMail({
          kind: movingFrom(url) ? "confirm_new_email" : "confirm_email",
          to: user.email,
          link: url,
        });
      },
      afterEmailVerification: async (user, request) => {
        const oldAddress = movingFrom(request?.url);
        if (!oldAddress) return;
        // Reset links in the old inbox must not open the account any more.
        await db.delete(verifications).where(liveResetLinks(user.id));
        await db.insert(securityEvents).values({
          userId: user.id,
          type: "email_changed",
          userAgent: request?.headers.get("user-agent") ?? null,
        });
        await sendQuietly({
          kind: "email_changed",
          to: oldAddress,
          link: `${config.baseURL}/help`,
        });
        await config.onEmailChanged?.(user.id, user.email);
      },
    },

    user: { changeEmail: { enabled: true } },

    socialProviders: {
      ...(config.social?.google && {
        google: { ...config.social.google, prompt: "select_account" as const },
      }),
      ...(config.social?.apple && { apple: config.social.apple }),
      ...(config.social?.linkedin && { linkedin: config.social.linkedin }),
    },

    account: {
      accountLinking: {
        enabled: true,
        // These check the e-mail themselves, so a matching account is safe
        // to link. LinkedIn is linked only from inside a signed-in account.
        trustedProviders: ["google", "apple", "email-password"],
      },
    },

    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      // No cookie cache: with it, a session signed out from another device
      // (or by a password reset) kept working for minutes, which the tests
      // caught. One indexed read per request is cheap; at large scale,
      // add Better Auth's secondaryStorage (Redis) instead of the cache.
      cookieCache: { enabled: false },
      // Changing e-mail, password or 2FA needs a sign-in from the last day.
      freshAge: 60 * 60 * 24,
    },

    rateLimit: {
      enabled: config.rateLimit ?? true,
      // In Postgres, so every server instance counts the same requests.
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
        "/send-verification-email": { window: 60, max: 3 },
        "/email-otp/send-verification-otp": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
        "/reset-password": { window: 60, max: 5 },
        "/change-password": { window: 60, max: 5 },
        "/change-email": { window: 60, max: 3 },
        "/two-factor/enable": { window: 60, max: 5 },
        "/two-factor/disable": { window: 60, max: 5 },
        "/two-factor/verify-totp": { window: 60, max: 5 },
        "/two-factor/verify-backup-code": { window: 60, max: 5 },
      },
    },

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/change-email") {
          const session = await getSessionFromCtx(ctx);
          if (!session) return;
          return requirePassword(
            db,
            session.user.id,
            (ctx.body as { password?: unknown } | undefined)?.password,
            ctx.context.password.verify,
          );
        }
        // A code from the inbox would go around the second step. Refused in
        // the words for a wrong code, so nobody learns who has two steps.
        if (ctx.path === "/sign-in/email-otp") {
          const { email } = (ctx.body ?? {}) as { email?: unknown };
          if (typeof email !== "string") return;
          const [user] = await db
            .select({ twoFactor: users.twoFactorEnabled })
            .from(users)
            .where(eq(users.email, email.toLowerCase()));
          if (user?.twoFactor) {
            throw new APIError("BAD_REQUEST", {
              code: "INVALID_OTP",
              message: "Invalid OTP",
            });
          }
          return;
        }
        const field = NEW_PASSWORDS[ctx.path];
        if (!field) return;
        const body = (ctx.body ?? {}) as Record<string, unknown>;
        const password = body[field];
        // Better Auth refuses these itself, so they must change nothing.
        if (typeof password !== "string") return;
        if (unmetPasswordRules(password).length > 0) {
          throw new APIError("BAD_REQUEST", {
            code: "PASSWORD_TOO_WEAK",
            message: "This password doesn't meet all the rules.",
          });
        }
        if (ctx.path !== "/sign-up/email" || config.signUp === false) return;
        const { email } = body;
        if (typeof email !== "string" || password.length > PASSWORD_MAX) return;
        await forgetUnconfirmedSignUp(db, email);
      }),
    },

    plugins: [
      ...(config.turnstileSecret
        ? [
            captcha({
              provider: "cloudflare-turnstile",
              secretKey: config.turnstileSecret,
              // A sign-in code also opens an account for a new address, so
              // asking for one needs the check too. A reset sends e-mail to
              // any member's address.
              endpoints: [
                "/sign-up/email",
                "/email-otp/send-verification-otp",
                "/request-password-reset",
              ],
            }),
          ]
        : []),
      emailOTP({
        otpLength: 6,
        expiresIn: 10 * 60,
        allowedAttempts: 5,
        sendVerificationOTP: async ({ email, otp }) => {
          await config.sendMail({
            kind: "sign_in_code",
            to: email,
            code: otp,
          });
        },
      }),
      twoFactor({ issuer: "Swapyx" }),
      passkey({ rpID: passkeyId, rpName: "Swapyx", origin: config.baseURL }),
      watchAccount({ db, baseURL: config.baseURL, sendQuietly }),
      ...(config.plugins ?? []),
    ],

    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, name: user.name.trim().slice(0, NAME_MAX) },
          }),
          // Every member gets a public profile and an empty wallet.
          after: async (user) => {
            await db
              .insert(userProfiles)
              .values({
                userId: user.id,
                displayName: user.name || user.email.split("@")[0]!,
                avatarUrl: user.image ?? null,
              })
              .onConflictDoNothing();
            await db
              .insert(pointsAccounts)
              .values({ userId: user.id })
              .onConflictDoNothing();
          },
        },
      },
      session: {
        create: {
          // Runs for every way in, after the password or code was right, so
          // only the member themselves learns that the account is suspended.
          before: async (session) => {
            const [user] = await db
              .select({ status: users.status })
              .from(users)
              .where(eq(users.id, session.userId));
            if (user?.status === "suspended") {
              throw new APIError("FORBIDDEN", {
                code: "ACCOUNT_SUSPENDED",
                message: "This account is suspended.",
              });
            }
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
