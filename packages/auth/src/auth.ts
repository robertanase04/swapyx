import { passkey } from "@better-auth/passkey";
import {
  pointsAccounts,
  schema,
  securityEvents,
  userProfiles,
  users,
  type Database,
} from "@swapyx/db";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { captcha, emailOTP, twoFactor } from "better-auth/plugins";
import { and, eq, sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";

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

export type Mail = {
  /** What it is for, so that a sender can treat them differently. */
  kind: "confirm_email" | "account_exists" | "reset_password" | "sign_in_code";
  to: string;
  subject: string;
  text: string;
};

export type AuthConfig = {
  db: Database;
  /** 32+ random bytes, from BETTER_AUTH_SECRET. */
  secret: string;
  /** Where the site is served, such as https://swapyx.com. */
  baseURL: string;
  /** Delivers an e-mail; until a provider is chosen it can log instead. */
  sendMail: (mail: Mail) => Promise<void>;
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
   * Cloudflare Turnstile's secret key. With it, creating an account needs
   * the token of a passed check, in the x-captcha-response header.
   */
  turnstileSecret?: string;
  /** Tests turn this off; production keeps it on. */
  rateLimit?: boolean;
};

const PASSWORD_MIN = 10;
const NAME_MAX = 50;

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

export function createAuth(config: AuthConfig) {
  const { db } = config;
  const passkeyId = new URL(config.baseURL).hostname;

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
      maxPasswordLength: 128,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await config.sendMail({
          kind: "reset_password",
          to: user.email,
          subject: "Reset your Swapyx password",
          text: `Someone asked to reset your password. If it was you, open this link within an hour:\n\n${url}\n\nIf not, ignore this e-mail; your password stays the same.`,
        });
      },
      // The sign-up form answers the same whether or not the address has an
      // account; only the owner of the inbox is told.
      onExistingUserSignUp: async ({ user }) => {
        await config.sendMail({
          kind: "account_exists",
          to: user.email,
          subject: "You already have a Swapyx account",
          text: `Someone, probably you, tried to join Swapyx with this address, which already has an account. Sign in instead:\n\n${config.baseURL}/sign-in\n\nIf it wasn't you, ignore this e-mail; nothing has changed.`,
        });
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user, url }) => {
        await config.sendMail({
          kind: "confirm_email",
          to: user.email,
          subject: "Confirm your e-mail for Swapyx",
          text: `Welcome to Swapyx! Confirm your e-mail address to finish joining. The link works for 24 hours:\n\n${url}\n\nIf you didn't sign up, ignore this e-mail.`,
        });
      },
    },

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
        "/forget-password": { window: 60, max: 3 },
        "/two-factor/verify-totp": { window: 60, max: 5 },
      },
    },

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email" || config.signUp === false) return;
        const { email, password } = (ctx.body ?? {}) as Record<string, unknown>;
        // Better Auth refuses these itself, so they must change nothing.
        if (typeof email !== "string" || typeof password !== "string") return;
        if (password.length < PASSWORD_MIN) return;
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
              // asking for one needs the check too.
              endpoints: ["/sign-up/email", "/email-otp/send-verification-otp"],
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
            subject: `${otp} is your Swapyx code`,
            text: `Your sign-in code is ${otp}. It works for 10 minutes. If you didn't ask for it, ignore this e-mail.`,
          });
        },
      }),
      twoFactor({ issuer: "Swapyx" }),
      passkey({ rpID: passkeyId, rpName: "Swapyx", origin: config.baseURL }),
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
          // Shown to the member under Account › Security.
          after: async (session) => {
            await db.insert(securityEvents).values({
              userId: session.userId,
              type: "sign_in",
              ip: session.ipAddress ?? null,
              userAgent: session.userAgent ?? null,
            });
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
