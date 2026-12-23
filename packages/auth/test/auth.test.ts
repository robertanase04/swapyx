import {
  schema,
  securityEvents,
  userProfiles,
  users,
  verifications,
} from "@swapyx/db";
import { base32 } from "@better-auth/utils/base32";
import { createOTP } from "@better-auth/utils/otp";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { inject } from "vitest";
import { createAuth, resetLinkWorks, type Mail } from "../src";
import { unmetPasswordRules } from "../src/password";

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
function browser(
  app = auth,
  ip = "203.0.113.7",
  extra: Record<string, string> = {},
) {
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
          ...extra,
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
const PASSWORD = "Correct horse 1!";

const lastMail = () => outbox.at(-1)!;
const linkIn = (mail: Mail) => {
  if (mail.kind === "sign_in_code") throw new Error("No link in this e-mail");
  return mail.link;
};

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
  await b("/sign-in/email", { email: address, password: PASSWORD });
  return { address: address.toLowerCase(), b };
}

/** Asks for a reset and returns the secret from the e-mail. */
async function askForReset(address: string) {
  outbox.length = 0;
  await browser()("/request-password-reset", { email: address });
  expect(lastMail()).toMatchObject({
    kind: "reset_password",
    to: address.toLowerCase(),
  });
  const url = new URL(linkIn(lastMail()));
  expect(url.origin + url.pathname).toBe(`${ORIGIN}/reset-password`);
  return url.searchParams.get("token")!;
}

const useReset = (token: string, newPassword: string) =>
  browser()("/reset-password", { token, newPassword });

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

    expect(lastMail().kind).toBe("confirm_email");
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

    const token = await askForReset(address);
    const reset = await browser()("/reset-password", {
      token,
      newPassword: "A brand new phrase 2!",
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
          password: "A brand new phrase 2!",
        })
      ).status,
    ).toBe(200);
  });

  it("tells the member that the password changed", async () => {
    const { address } = await verifiedMember();
    await useReset(await askForReset(address), "A brand new phrase 2!");
    expect(lastMail()).toEqual({
      kind: "password_changed",
      to: address,
      link: `${ORIGIN}/forgot-password`,
    });
    const events = await db
      .select({
        type: securityEvents.type,
        userAgent: securityEvents.userAgent,
      })
      .from(securityEvents)
      .innerJoin(users, eq(users.id, securityEvents.userId))
      .where(eq(users.email, address));
    expect(events).toContainEqual({
      type: "password_changed",
      userAgent: "vitest",
    });
  });

  it("lets a reset link work once, and ends the others with it", async () => {
    const { address } = await verifiedMember();
    const first = await askForReset(address);
    const second = await askForReset(address);
    expect(await resetLinkWorks(db, first)).toBe(true);

    // A refused password doesn't spend the link.
    expect((await useReset(first, "short")).json?.code).toBe(
      "PASSWORD_TOO_WEAK",
    );
    expect((await useReset(first, "A brand new phrase 2!")).status).toBe(200);
    for (const token of [first, second]) {
      expect(await resetLinkWorks(db, token)).toBe(false);
      expect((await useReset(token, "Someone else's idea 4!")).json?.code).toBe(
        "INVALID_TOKEN",
      );
    }
  });

  it("refuses a reset link after an hour", async () => {
    const { address } = await verifiedMember();
    const token = await askForReset(address);
    const link = eq(verifications.identifier, `reset-password:${token}`);
    const [row] = await db.select().from(verifications).where(link);
    const minutes = (row!.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(59);
    expect(minutes).toBeLessThanOrEqual(60);

    await db
      .update(verifications)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(link);
    expect(await resetLinkWorks(db, token)).toBe(false);
    expect((await useReset(token, "A brand new phrase 2!")).json?.code).toBe(
      "INVALID_TOKEN",
    );
  });

  it("answers the same for an address without an account", async () => {
    const { address } = await verifiedMember();
    const known = await browser()("/request-password-reset", {
      email: address,
    });
    outbox.length = 0;
    const unknown = await browser()("/request-password-reset", {
      email: email(),
    });
    expect(unknown).toEqual(known);
    expect(outbox).toHaveLength(0);
  });

  it("doesn't wait for the reset e-mail, or show that it failed", async () => {
    const { address } = await verifiedMember();
    const work: Promise<void>[] = [];
    let fail = () => {};
    const slow = createAuth({
      ...baseConfig,
      rateLimit: false,
      sendMail: () =>
        new Promise((_, reject) => {
          fail = () => reject(new Error("Provider unavailable (test)"));
        }),
      afterResponse: (promise) => work.push(promise),
    });
    const answer = await browser(slow)("/request-password-reset", {
      email: address,
    });
    expect(answer.status).toBe(200);
    expect(work).toHaveLength(1);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fail();
    await work[0];
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("sends at most three reset links an hour to one address", async () => {
    const { address } = await verifiedMember();
    outbox.length = 0;
    for (let i = 0; i < 5; i++) {
      const answer = await browser(auth, `198.51.100.${i}`)(
        "/request-password-reset",
        { email: address },
      );
      expect(answer.status).toBe(200);
    }
    expect(outbox).toHaveLength(3);
  });

  it("confirms the address of someone who never did", async () => {
    const address = email();
    await browser()("/sign-up/email", {
      email: address,
      password: PASSWORD,
      name: "Ana Pop",
    });
    await useReset(await askForReset(address), "A brand new phrase 2!");
    const signIn = await browser()("/sign-in/email", {
      email: address,
      password: "A brand new phrase 2!",
    });
    expect(signIn.status).toBe(200);
  });
});

describe("rules for a new password", () => {
  it.each([
    ["Short1!", "length"],
    ["no capital 1!", "uppercase"],
    ["NO SMALL 1!", "lowercase"],
    ["No number!", "digit"],
    ["No symbol 1", "symbol"],
  ])("refuses %s, on the server too", async (password, rule) => {
    expect(unmetPasswordRules(password)).toEqual([rule]);
    const address = email();
    const signUp = await browser()("/sign-up/email", {
      email: address,
      password,
      name: "Ana Pop",
    });
    expect(signUp.status).toBe(400);
    expect(signUp.json?.code).toBe("PASSWORD_TOO_WEAK");
    expect(await db.$count(users, eq(users.email, address.toLowerCase()))).toBe(
      0,
    );
  });

  it("takes eight characters, and letters of other languages", () => {
    expect(unmetPasswordRules("Swapyx1!")).toEqual([]);
    expect(unmetPasswordRules("Șțăîâ 12?")).toEqual([]);
  });

  it("covers changing the password from the account", async () => {
    const { b } = await verifiedMember();
    const change = (newPassword: string) =>
      b("/change-password", { currentPassword: PASSWORD, newPassword });
    expect((await change("weak")).json?.code).toBe("PASSWORD_TOO_WEAK");
    expect((await change("Strong enough 6!")).status).toBe(200);
  });
});

describe("signing up", () => {
  const signUp = (address: string, extra: Record<string, unknown> = {}) => ({
    email: address,
    password: PASSWORD,
    name: "Ana Pop",
    ...extra,
  });
  const userWith = (address: string) =>
    db.select().from(users).where(eq(users.email, address.toLowerCase()));

  it("only confirms the address: signing in still takes the password", async () => {
    const address = email();
    const b = browser();
    await b(
      "/sign-up/email",
      signUp(address, { callbackURL: "/welcome?next=%2Fhomes%2F1" }),
    );
    expect(lastMail().kind).toBe("confirm_email");
    const url = new URL(linkIn(lastMail()));
    expect(url.searchParams.get("callbackURL")).toBe(
      "/welcome?next=%2Fhomes%2F1",
    );
    expect((await b("/get-session")).json).toBeNull();
    const opened = await b(`/verify-email${url.search}`);
    expect(opened.status).toBe(302);
    expect((await userWith(address))[0]!.emailVerified).toBe(true);
    expect((await b("/get-session")).json).toBeNull();
  });

  it("answers the same for a taken address, and tells only its owner", async () => {
    const { address } = await verifiedMember();
    const before = await userWith(address);
    const taken = await browser()(
      "/sign-up/email",
      signUp(address, { password: "Someone else's phrase 3!" }),
    );
    expect(lastMail()).toMatchObject({ kind: "account_exists", to: address });
    expect(linkIn(lastMail())).toBe(`${ORIGIN}/sign-in`);

    const fresh = await browser()("/sign-up/email", signUp(email()));
    expect(taken.status).toBe(fresh.status);
    expect(Object.keys(taken.json!)).toEqual(Object.keys(fresh.json!));
    expect(await userWith(address)).toEqual(before);
    expect(
      (
        await browser()("/sign-in/email", {
          email: address,
          password: PASSWORD,
        })
      ).status,
    ).toBe(200);
  });

  it("starts over when an unconfirmed address signs up again", async () => {
    const address = email();
    await browser()("/sign-up/email", signUp(address));
    const [first] = await userWith(address);
    const oldLink = new URL(linkIn(lastMail()));

    await browser()(
      "/sign-up/email",
      signUp(address, { password: "The second phrase 5!", name: "Ana P" }),
    );
    const again = await userWith(address);
    expect(again).toHaveLength(1);
    expect(again[0]!.id).not.toBe(first!.id);
    expect(lastMail().kind).toBe("confirm_email");
    const newLink = new URL(linkIn(lastMail()));

    // The first e-mail can't confirm an account with a newer password.
    await browser()(`/verify-email?token=${oldLink.searchParams.get("token")}`);
    expect((await userWith(address))[0]!.emailVerified).toBe(false);
    await browser()(`/verify-email?token=${newLink.searchParams.get("token")}`);
    expect((await userWith(address))[0]!.emailVerified).toBe(true);
    expect(
      (
        await browser()("/sign-in/email", {
          email: address,
          password: "The second phrase 5!",
        })
      ).status,
    ).toBe(200);
  });

  it("keeps the first sign-up when the second one is refused", async () => {
    const address = email();
    await browser()("/sign-up/email", signUp(address));
    const before = await userWith(address);
    await browser()("/sign-up/email", signUp(address, { password: "short" }));
    expect(await userWith(address)).toEqual(before);
  });

  it("sends the link again on request", async () => {
    const address = email();
    await browser()("/sign-up/email", signUp(address));
    outbox.length = 0;
    await browser()("/send-verification-email", { email: address });
    expect(lastMail()).toMatchObject({
      kind: "confirm_email",
      to: address.toLowerCase(),
    });
  });

  it("creates nobody while sign-up is closed", async () => {
    const address = email();
    const pending = email();
    await browser()("/sign-up/email", signUp(pending));
    const closed = createAuth({
      ...baseConfig,
      rateLimit: false,
      signUp: false,
    });
    for (const who of [address, pending]) {
      expect(
        (await browser(closed)("/sign-up/email", signUp(who))).status,
      ).toBe(400);
    }
    expect(await userWith(address)).toHaveLength(0);
    expect(await userWith(pending)).toHaveLength(1);
  });
});

describe("the check for bots", () => {
  // Stands in for Cloudflare: it knows one token, and that one works once.
  let good = "";
  const seen: Record<string, unknown>[] = [];
  const real = globalThis.fetch;
  beforeEach(() => {
    good = "a-passed-check";
    seen.length = 0;
    vi.stubGlobal("fetch", async (...args: Parameters<typeof fetch>) => {
      if (!String(args[0]).startsWith("https://challenges.cloudflare.com/")) {
        return real(...args);
      }
      const sent = JSON.parse(String(args[1]?.body));
      seen.push(sent);
      const success = sent.response === good;
      if (success) good = "";
      return Response.json({ success });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const guarded = createAuth({
    ...baseConfig,
    rateLimit: false,
    turnstileSecret: "turnstile-secret",
  });
  const join = (address: string, token?: string) =>
    browser(
      guarded,
      undefined,
      token ? { "x-captcha-response": token } : {},
    )("/sign-up/email", {
      email: address,
      password: PASSWORD,
      name: "Ana Pop",
    });
  const exists = async (address: string) =>
    (
      await db
        .select()
        .from(users)
        .where(eq(users.email, address.toLowerCase()))
    ).length > 0;

  it("opens an account only with a token that passed, once", async () => {
    const [none, wrong, right, reused] = [email(), email(), email(), email()];
    expect((await join(none)).status).toBe(400);
    expect((await join(wrong, "made-up")).status).toBe(403);
    expect((await join(right, "a-passed-check")).status).toBe(200);
    expect((await join(reused, "a-passed-check")).status).toBe(403);
    expect(await Promise.all([none, wrong, right, reused].map(exists))).toEqual(
      [false, false, true, false],
    );
    expect(seen[0]).toMatchObject({ secret: "turnstile-secret" });
  });

  it("covers password resets, which send e-mail to any member", async () => {
    const { address } = await verifiedMember();
    outbox.length = 0;
    const ask = (token?: string) =>
      browser(
        guarded,
        undefined,
        token ? { "x-captcha-response": token } : {},
      )("/request-password-reset", { email: address });
    expect((await ask()).status).toBe(400);
    expect(outbox).toHaveLength(0);
    expect((await ask("a-passed-check")).status).toBe(200);
    expect(outbox).toHaveLength(1);
  });

  it("covers sign-in codes, which open accounts too, but not passwords", async () => {
    const { address } = await verifiedMember();
    const b = browser(guarded);
    outbox.length = 0;
    const code = { email: email(), type: "sign-in" };
    expect((await b("/email-otp/send-verification-otp", code)).status).toBe(
      400,
    );
    expect(outbox).toHaveLength(0);
    expect(
      (await b("/sign-in/email", { email: address, password: PASSWORD }))
        .status,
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
    const mail = lastMail();
    const code = mail.kind === "sign_in_code" ? mail.code : "";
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
  it("slows down asking for password resets from one address", async () => {
    const limited = createAuth({ ...baseConfig, rateLimit: true });
    const b = browser(limited, "192.0.2.77");
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      statuses.push(
        (await b("/request-password-reset", { email: email() })).status,
      );
    }
    expect(statuses).toEqual([200, 200, 200, 429]);
  });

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
