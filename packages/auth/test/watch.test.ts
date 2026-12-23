import { base32 } from "@better-auth/utils/base32";
import { createOTP } from "@better-auth/utils/otp";
import { schema, securityEvents, users } from "@swapyx/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, inject, it } from "vitest";
import { createAuth, type Mail } from "../src";

/** Changes to how a member signs in, and what they are told about them. */

const pool = new Pool({ connectionString: inject("databaseUrl"), max: 5 });
const db = drizzle(pool, { schema });
afterAll(() => pool.end());

const ORIGIN = "http://localhost:3000";
const PASSWORD = "Correct horse 1!";
const outbox: Mail[] = [];
const moved: string[] = [];
const auth = createAuth({
  db,
  secret: "test-secret-that-is-long-enough-0123456789abcdef",
  baseURL: ORIGIN,
  rateLimit: false,
  sendMail: async (mail) => {
    outbox.push(mail);
  },
  onEmailChanged: async (_userId, email) => {
    moved.push(email);
  },
});

beforeEach(() => {
  outbox.length = 0;
  moved.length = 0;
});

function browser() {
  const jar = new Map<string, string>();
  return async function call(path: string, body?: Record<string, unknown>) {
    const response = await auth.handler(
      new Request(`${ORIGIN}/api/auth${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          origin: ORIGIN,
          "content-type": "application/json",
          "user-agent": "vitest",
          cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "manual",
      }),
    );
    for (const cookie of response.headers.getSetCookie()) {
      const [name, ...rest] = cookie.split(";")[0]!.split("=");
      const value = rest.join("=");
      if (value === "" || /max-age=0/i.test(cookie)) jar.delete(name!);
      else jar.set(name!, value);
    }
    const text = await response.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return {
      status: response.status,
      location: response.headers.get("location"),
      json,
    };
  };
}

let n = 0;
const newAddress = () => `watch.${Date.now()}.${n++}@example.com`;

function linkTo(address: string): string {
  const mail = outbox.findLast((sent) => sent.to === address)!;
  if (mail.kind === "sign_in_code") throw new Error("No link in this e-mail");
  const url = new URL(mail.link);
  return url.pathname.replace("/api/auth", "") + url.search;
}

async function member() {
  const address = newAddress();
  const b = browser();
  await b("/sign-up/email", { email: address, password: PASSWORD, name: "A" });
  await b(linkTo(address));
  await b("/sign-in/email", { email: address, password: PASSWORD });
  outbox.length = 0;
  return { address, b };
}

async function events(address: string) {
  const rows = await db
    .select({ type: securityEvents.type })
    .from(securityEvents)
    .innerJoin(users, eq(users.id, securityEvents.userId))
    .where(eq(users.email, address))
    .orderBy(securityEvents.createdAt, securityEvents.id);
  return rows.map((row) => row.type);
}

const kinds = () => outbox.map((mail) => mail.kind);

async function withTwoSteps() {
  const { address, b } = await member();
  const enabled = await b("/two-factor/enable", { password: PASSWORD });
  const uri = new URL(enabled.json!.totpURI as string);
  const secret = base32.decode(uri.searchParams.get("secret")!);
  const totp = () => createOTP(secret).totp();
  await b("/two-factor/verify-totp", { code: await totp() });
  return {
    address,
    b,
    totp,
    backupCodes: enabled.json!.backupCodes as string[],
  };
}

describe("a sign-in from a new device", () => {
  it("is told by e-mail, except for the first one and known devices", async () => {
    const { address, b } = await member();
    expect(await events(address)).toEqual(["sign_in"]);

    await b("/sign-out", {});
    await b("/sign-in/email", { email: address, password: PASSWORD });
    expect(await events(address)).toEqual(["sign_in", "sign_in"]);
    expect(outbox).toEqual([]);

    const other = browser();
    await other("/sign-in/email", { email: address, password: PASSWORD });
    expect(outbox).toEqual([
      {
        kind: "new_device",
        to: address,
        link: `${ORIGIN}/account/security`,
        userAgent: "vitest",
      },
    ]);
    expect((await events(address)).at(-1)).toBe("new_device");
    // From now on it is known.
    await other("/sign-out", {});
    await other("/sign-in/email", { email: address, password: PASSWORD });
    expect(outbox).toHaveLength(1);
  });

  it("recognises two members who share a browser", async () => {
    const one = await member();
    const two = await member();
    const shared = browser();
    for (const { address } of [one, two, one, two]) {
      await shared("/sign-in/email", { email: address, password: PASSWORD });
      await shared("/sign-out", {});
    }
    expect(kinds()).toEqual(["new_device", "new_device"]);
  });

  it("isn't recorded for a wrong password", async () => {
    const { address } = await member();
    await browser()("/sign-in/email", { email: address, password: "Wrong 1!" });
    expect(await events(address)).toEqual(["sign_in"]);
    expect(outbox).toEqual([]);
  });
});

describe("two-step verification", () => {
  it("is recorded once when turned on, and when turned off", async () => {
    const { address, b, totp } = await withTwoSteps();
    await b("/two-factor/verify-totp", { code: await totp() });
    expect(kinds()).toEqual(["two_factor_enabled"]);
    expect(
      (await b("/two-factor/disable", { password: "Wrong horse 1!" })).status,
    ).toBe(400);
    expect(kinds()).toEqual(["two_factor_enabled"]);
    await b("/two-factor/disable", { password: PASSWORD });
    expect(kinds()).toEqual(["two_factor_enabled", "two_factor_disabled"]);
    expect(await events(address)).toEqual([
      "sign_in",
      "two_factor_enabled",
      "two_factor_disabled",
    ]);
  });

  it("counts as a sign-in only after the second step", async () => {
    const { address, totp } = await withTwoSteps();
    outbox.length = 0;
    const thief = browser();
    await thief("/sign-in/email", { email: address, password: PASSWORD });
    expect(outbox).toEqual([]);
    expect(await events(address)).toEqual(["sign_in", "two_factor_enabled"]);
    await thief("/two-factor/verify-totp", { code: await totp() });
    expect(kinds()).toEqual(["new_device"]);
  });

  it("takes each backup code once, and remembers a trusted device", async () => {
    const { address, backupCodes } = await withTwoSteps();
    const b = browser();
    const signIn = () =>
      b("/sign-in/email", { email: address, password: PASSWORD });
    await signIn();
    const code = backupCodes[0]!;
    expect(
      (await b("/two-factor/verify-backup-code", { code, trustDevice: true }))
        .status,
    ).toBe(200);
    await b("/sign-out", {});
    expect((await signIn()).json?.twoFactorRedirect).toBeUndefined();
    const c = browser();
    await c("/sign-in/email", { email: address, password: PASSWORD });
    expect((await c("/two-factor/verify-backup-code", { code })).status).toBe(
      401,
    );
  });

  it("can't be skipped with a code sent by e-mail", async () => {
    const { address } = await withTwoSteps();
    const b = browser();
    await b("/email-otp/send-verification-otp", {
      email: address,
      type: "sign-in",
    });
    const mail = outbox.at(-1)!;
    expect(mail.kind).toBe("sign_in_code");
    const otp = mail.kind === "sign_in_code" ? mail.code : "";
    const answer = await b("/sign-in/email-otp", {
      email: address.toUpperCase(),
      otp,
    });
    expect(answer.status).toBe(400);
    expect((await b("/get-session")).json).toBeNull();
  });
});

describe("changing the password from the account", () => {
  it("needs the current one, tells the member and signs others out", async () => {
    const { address, b } = await member();
    const other = browser();
    await other("/sign-in/email", { email: address, password: PASSWORD });
    outbox.length = 0;
    const change = (currentPassword: string) =>
      b("/change-password", {
        currentPassword,
        newPassword: "Another horse 2!",
        revokeOtherSessions: true,
      });
    expect((await change("Wrong horse 1!")).status).toBe(400);
    expect(outbox).toEqual([]);
    expect((await change(PASSWORD)).status).toBe(200);
    expect(outbox).toMatchObject([{ kind: "password_changed", to: address }]);
    expect((await b("/get-session")).json).not.toBeNull();
    expect((await other("/get-session")).json).toBeNull();
    expect(await events(address)).toEqual([
      "sign_in",
      "new_device",
      "password_changed",
    ]);
  });
});

describe("changing the e-mail address", () => {
  it("moves the account only once the new inbox confirms", async () => {
    const { address, b } = await member();
    await browser()("/request-password-reset", { email: address });
    outbox.length = 0;
    const next = newAddress();
    const ask = (password?: string) =>
      b("/change-email", {
        newEmail: next,
        callbackURL: "/account/profile",
        ...(password && { password }),
      });
    expect((await ask()).status).toBe(400);
    expect((await ask("Wrong horse 1!")).status).toBe(400);
    expect(outbox).toEqual([]);

    expect((await ask(PASSWORD)).status).toBe(200);
    expect(outbox).toMatchObject([{ kind: "confirm_new_email", to: next }]);
    expect(await events(next)).toEqual([]);

    const confirmed = await b(linkTo(next));
    expect(confirmed.status).toBe(302);
    expect(confirmed.location).toBe("/account/profile");
    expect(outbox.at(-1)).toMatchObject({ kind: "email_changed", to: address });
    expect(moved).toEqual([next]);
    expect(await events(next)).toEqual(["sign_in", "email_changed"]);
    const session = (await b("/get-session")).json as {
      user: { email: string };
    };
    expect(session.user.email).toBe(next);
    expect(
      (
        await browser()("/sign-in/email", {
          email: address,
          password: PASSWORD,
        })
      ).status,
    ).toBe(401);
  });

  it("doesn't say that an address has an account", async () => {
    const { b } = await member();
    const taken = await member();
    outbox.length = 0;
    const answer = await b("/change-email", {
      newEmail: taken.address,
      password: PASSWORD,
    });
    expect(answer.status).toBe(200);
    expect(outbox).toEqual([]);
  });
});
