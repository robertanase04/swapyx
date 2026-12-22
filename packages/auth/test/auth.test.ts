import { schema, securityEvents, userProfiles, users } from "@swapyx/db";
import { base32 } from "@better-auth/utils/base32";
import { createOTP } from "@better-auth/utils/otp";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { inject } from "vitest";
import { createAuth, type Mail } from "../src";

/**
 * Sign-in flows end to end, through the same HTTP handler the site uses,
 * against a real Postgres.
 */

const pool = new Pool({ connectionString: inject("databaseUrl"), max: 10 });
const db = drizzle(pool, { schema });
afterAll(() => pool.end());

const ORIGIN = "http://localhost:3000";
const outbox: Mail[] = [];
const baseConfig = {
  db,
  secret: "test-secret-that-is-long-enough-0123456789abcdef",
  baseURL: ORIGIN,
  sendMail: async (mail: Mail) => {
    outbox.push(mail);
  },
};
const auth = createAuth({ ...baseConfig, rateLimit: false });

beforeEach(() => {
  outbox.length = 0;
});

/** A browser: keeps cookies between requests. */
function browser(app = auth, ip = "203.0.113.7") {
  const jar = new Map<string, string>();
  return async function call(
    path: string,
    body?: Record<string, unknown>,
  ): Promise<{ status: number; json: Record<string, unknown> | null }> {
    const response = await app.handler(
      new Request(`${ORIGIN}/api/auth${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          origin: ORIGIN,
          "content-type": "application/json",
          "x-forwarded-for": ip,
          "user-agent": "vitest",
          cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "manual",
      }),
    );
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const [name, ...rest] = pair!.split("=");
      const value = rest.join("=");
      if (value === "" || /max-age=0/i.test(cookie)) jar.delete(name!);
      else jar.set(name!, value);
    }
    const text = await response.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: response.status, json };
  };
}

let n = 0;
const email = () => `Member.${Date.now()}.${n++}@Example.com`;
const PASSWORD = "correct horse battery";

const lastMail = () => outbox.at(-1)!;
const linkIn = (mail: Mail) => mail.text.match(/https?:\/\/\S+/)![0];

async function verifiedMember() {
  const address = email();
  const b = browser();
  await b("/sign-up/email", {
    email: address,
    password: PASSWORD,
    name: "Ana Pop",
  });
  const token = new URL(linkIn(lastMail())).searchParams.get("token");
  await b(`/verify-email?token=${token}`);
  return { address: address.toLowerCase(), b };
}

describe("e-mail and password", () => {
  it("keeps suspended members out, and says so only with the right password", async () => {
    const { address } = await verifiedMember();
    await db
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.email, address.toLowerCase()));

    const b = browser();
    const right = await b("/sign-in/email", {
      email: address,
      password: PASSWORD,
    });
    expect(right.status).toBe(403);
    expect(right.json?.code).toBe("ACCOUNT_SUSPENDED");
    expect((await b("/get-session")).json).toBeNull();

    const wrong = await b("/sign-in/email", {
      email: address,
      password: "not the password",
    });
    expect(wrong.status).toBe(401);
  });

  it("signs up, needs the e-mail confirmed, then signs in", async () => {
    const address = email();
    const b = browser();
    const signUp = await b("/sign-up/email", {
      email: address,
      password: PASSWORD,
      name: "Ana Pop",
    });
    expect(signUp.status).toBe(200);

    // Stored lower case, with a public profile and an empty wallet.
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, address.toLowerCase()));
    expect(user).toMatchObject({ name: "Ana Pop", emailVerified: false });
    const [profile] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, user!.id));
    expect(profile?.displayName).toBe("Ana Pop");

    expect(lastMail().subject).toMatch(/Confirm your e-mail/);
    const blocked = await browser()("/sign-in/email", {
      email: address,
      password: PASSWORD,
    });
    expect(blocked.status).toBe(403);

    const token = new URL(linkIn(lastMail())).searchParams.get("token");
    const verified = await b(`/verify-email?token=${token}`);
    expect([200, 302]).toContain(verified.status);

    const c = browser();
    const signIn = await c("/sign-in/email", {
      email: address,
      password: PASSWORD,
    });
    expect(signIn.status).toBe(200);
    const session = await c("/get-session");
    expect((session.json?.user as { email: string }).email).toBe(
      address.toLowerCase(),
    );

    const events = await db
      .select()
      .from(securityEvents)
      .where(eq(securityEvents.userId, user!.id));
    expect(
      events.some((e) => e.type === "sign_in" && e.userAgent === "vitest"),
    ).toBe(true);
  });

  it("refuses a wrong password and a short one", async () => {
    const { address } = await verifiedMember();
    expect(
      (
        await browser()("/sign-in/email", {
          email: address,
          password: "wrong password!",
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await browser()("/sign-up/email", {
          email: email(),
          password: "short",
          name: "X",
        })
      ).status,
    ).toBe(400);
  });

  it("resets a forgotten password and signs out everywhere", async () => {
    const { address, b } = await verifiedMember();
    expect((await b("/get-session")).json).not.toBeNull();

    await browser()("/request-password-reset", {
      email: address,
      redirectTo: "/reset",
    });
    const url = new URL(linkIn(lastMail()));
    const token = url.pathname.split("/").at(-1)!;
    const reset = await browser()("/reset-password", {
      token,
      newPassword: "a brand new passphrase",
    });
    expect(reset.status).toBe(200);

    expect((await b("/get-session")).json).toBeNull();
    expect(
      (
        await browser()("/sign-in/email", {
          email: address,
          password: PASSWORD,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await browser()("/sign-in/email", {
          email: address,
          password: "a brand new passphrase",
        })
      ).status,
    ).toBe(200);
  });
});

describe("e-mail code", () => {
  it("signs in with a 6-digit code, once, and refuses a wrong one", async () => {
    const { address } = await verifiedMember();
    const b = browser();
    await b("/email-otp/send-verification-otp", {
      email: address,
      type: "sign-in",
    });
    const code = lastMail().subject.slice(0, 6);
    expect(code).toMatch(/^\d{6}$/);

    expect(
      (
        await b("/sign-in/email-otp", {
          email: address,
          otp: code === "000000" ? "111111" : "000000",
        })
      ).status,
    ).toBe(400);
    expect(
      (await b("/sign-in/email-otp", { email: address, otp: code })).status,
    ).toBe(200);
    expect((await b("/get-session")).json).not.toBeNull();
    // A used code doesn't work again.
    expect(
      (await browser()("/sign-in/email-otp", { email: address, otp: code }))
        .status,
    ).toBe(400);
  });
});

describe("two-step verification", () => {
  it("asks for an app code after the password once 2FA is on", async () => {
    const { address, b } = await verifiedMember();
    const enabled = await b("/two-factor/enable", { password: PASSWORD });
    expect(enabled.status).toBe(200);
    const uri = new URL(enabled.json!.totpURI as string);
    const secret = base32.decode(uri.searchParams.get("secret")!);
    const totp = () => createOTP(secret).totp();
    expect(
      (enabled.json!.backupCodes as string[]).length,
    ).toBeGreaterThanOrEqual(8);

    // Turning it on takes one correct code from the app.
    expect(
      (await b("/two-factor/verify-totp", { code: await totp() })).status,
    ).toBe(200);
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, address));
    expect(user?.twoFactorEnabled).toBe(true);

    const c = browser();
    const first = await c("/sign-in/email", {
      email: address,
      password: PASSWORD,
    });
    expect(first.json?.twoFactorRedirect).toBe(true);
    expect((await c("/get-session")).json).toBeNull();
    expect(
      (await c("/two-factor/verify-totp", { code: "000000" })).status,
    ).toBe(401);
    expect(
      (await c("/two-factor/verify-totp", { code: await totp() })).status,
    ).toBe(200);
    expect((await c("/get-session")).json).not.toBeNull();
  });
});

describe("sessions", () => {
  it("lists devices and signs the others out", async () => {
    const { address, b } = await verifiedMember();
    const phone = browser(auth, "198.51.100.4");
    await phone("/sign-in/email", { email: address, password: PASSWORD });

    const list = await b("/list-sessions");
    expect(
      Array.isArray(list.json)
        ? list.json.length
        : (list.json as unknown as unknown[]).length,
    ).toBe(2);
    expect((await b("/revoke-other-sessions", {})).status).toBe(200);
    expect((await phone("/get-session")).json).toBeNull();
    expect((await b("/get-session")).json).not.toBeNull();
  });
});

describe("rate limits", () => {
  it("slows down password guessing from one address", async () => {
    const limited = createAuth({ ...baseConfig, rateLimit: true });
    const { address } = await verifiedMember();
    const attacker = browser(limited, "192.0.2.99");
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) {
      statuses.push(
        (
          await attacker("/sign-in/email", {
            email: address,
            password: `guess ${i} wrong`,
          })
        ).status,
      );
    }
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
    // Someone else, from another address, is not affected.
    expect(
      (
        await browser(limited, "192.0.2.100")("/sign-in/email", {
          email: address,
          password: PASSWORD,
        })
      ).status,
    ).toBe(200);
  });
});
