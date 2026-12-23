import { identityVerifications, outboxEvents, schema, users } from "@swapyx/db";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import type Stripe from "stripe";
import { afterAll, beforeEach, describe, expect, inject, it } from "vitest";
import {
  BIOMETRIC_CONSENT,
  askForCall,
  currentCheck,
  decideCall,
  deleteDuePhotos,
  deletePhotosNow,
  identityEventRef,
  requireVerified,
  startSelfieCheck,
  stripeIdentity,
  syncCheck,
  waitingCalls,
  type Identity,
} from "../src";

const pool = new Pool({ connectionString: inject("databaseUrl"), max: 10 });
const db = drizzle(pool, { schema });
afterAll(() => pool.end());

type Session = {
  id: string;
  url: string | null;
  status: string;
  last_error: { code: string } | null;
  redaction: { status: string } | null;
};

/** Stripe's side: tests change these sessions, then sync. */
class FakeStripe {
  sessions = new Map<string, Session>();
  created: Stripe.Identity.VerificationSessionCreateParams[] = [];
  redacted: string[] = [];

  identity: Identity = {
    db,
    providers: [
      stripeIdentity({
        identity: {
          verificationSessions: {
            create: async (
              params: Stripe.Identity.VerificationSessionCreateParams,
            ) => {
              this.created.push(params);
              const id = `vs_${randomUUID()}`;
              const session: Session = {
                id,
                url: `https://verify.stripe.com/${id}`,
                status: "requires_input",
                last_error: null,
                redaction: null,
              };
              this.sessions.set(id, session);
              return structuredClone(session);
            },
            retrieve: async (id: string) =>
              structuredClone(this.sessions.get(id)!),
            redact: async (id: string) => {
              const session = this.sessions.get(id)!;
              if (session.status === "processing") {
                throw new Error("Can't redact a session in processing.");
              }
              if (session.status === "requires_input") {
                session.status = "canceled";
              }
              session.url = null;
              session.redaction = { status: "processing" };
              this.redacted.push(id);
              return structuredClone(session);
            },
          },
        },
      } as unknown as Stripe),
    ],
  };

  get last() {
    return [...this.sessions.values()].at(-1)!;
  }

  change(values: Partial<Session>, session = this.last) {
    Object.assign(session, values);
    return syncCheck(this.identity, "stripe", session.id);
  }
}

let stripe: FakeStripe;
beforeEach(() => {
  stripe = new FakeStripe();
});

async function member() {
  const [user] = await db
    .insert(users)
    .values({ email: `${randomUUID()}@test.swapyx.com`, emailVerified: true })
    .returning();
  return user!.id;
}

const start = (userId: string, consent = true) =>
  startSelfieCheck(stripe.identity, {
    userId,
    consent,
    returnUrl: "https://swapyx.test/account/verification",
  });

const news = async (checkId: string) =>
  (
    await db
      .select()
      .from(outboxEvents)
      .where(sql`${outboxEvents.payload}->>'checkId' = ${checkId}`)
  ).length;

const days = (n: number) => new Date(Date.now() + n * 86_400_000);

describe("selfie check", () => {
  it("needs the separate consent, and keeps a record of it", async () => {
    const userId = await member();
    await expect(start(userId, false)).rejects.toThrow("Tick the box");
    expect(stripe.created).toHaveLength(0);

    const url = await start(userId);
    expect(url).toContain("verify.stripe.com");
    const check = (await currentCheck(db, userId))!;
    expect(check).toMatchObject({
      status: "pending",
      method: "selfie",
      submittedAt: null,
      consentVersion: BIOMETRIC_CONSENT.version,
    });
    expect(check.consentAt).not.toBeNull();
  });

  it("sends Stripe nothing about the member", async () => {
    await start(await member());
    expect(stripe.created[0]).not.toHaveProperty("metadata");
    expect(stripe.created[0]).not.toHaveProperty("provided_details");
  });

  it("continues the same check instead of starting another", async () => {
    const userId = await member();
    const first = await start(userId);
    expect(await start(userId, false)).toBe(first);
    expect(stripe.sessions.size).toBe(1);
  });

  it("starts one check when the button is pressed twice at once", async () => {
    const userId = await member();
    const urls = await Promise.all([start(userId), start(userId)]);
    expect(new Set(urls).size).toBe(1);
    expect(stripe.sessions.size).toBe(1);
  });

  it("verifies once, whatever comes later", async () => {
    const userId = await member();
    await start(userId);
    await expect(requireVerified(db, userId)).rejects.toThrow("Verify");
    await stripe.change({ status: "processing" });
    expect((await currentCheck(db, userId))!.submittedAt).not.toBeNull();
    await expect(start(userId)).rejects.toThrow("being checked");

    await stripe.change({ status: "verified" });
    await stripe.change({ status: "verified" });
    const check = (await currentCheck(db, userId))!;
    expect(check.status).toBe("verified");
    expect(await news(check.id)).toBe(1);
    await requireVerified(db, userId);
    await expect(start(userId)).rejects.toThrow("is verified");
  });

  it("explains a failure and lets the member try again", async () => {
    const userId = await member();
    const url = await start(userId);
    const failure = {
      status: "requires_input",
      last_error: { code: "document_expired" },
    };
    await stripe.change(failure);
    await stripe.change(failure);
    const check = (await currentCheck(db, userId))!;
    expect(check.status).toBe("rejected");
    expect(check.failureReason).toContain("expired");
    expect(await news(check.id)).toBe(1);

    expect(await start(userId)).toBe(url);
    await stripe.change({ status: "processing", last_error: null });
    await stripe.change({ status: "verified" });
    expect((await currentCheck(db, userId))!).toMatchObject({
      status: "verified",
      failureReason: null,
    });
  });

  it("does not count leaving halfway as a failure", async () => {
    const userId = await member();
    await start(userId);
    await stripe.change({ last_error: { code: "abandoned" } });
    expect((await currentCheck(db, userId))!.status).toBe("pending");
  });
});

describe("video call", () => {
  it("replaces an unfinished selfie check, whose photos go at once", async () => {
    const userId = await member();
    await start(userId);
    await askForCall(stripe.identity, userId);
    await expect(askForCall(stripe.identity, userId)).rejects.toThrow(
      "already asked",
    );
    await deleteDuePhotos(stripe.identity);
    expect(stripe.redacted).toContain(stripe.last.id);

    const waiting = await waitingCalls(db);
    const check = (await currentCheck(db, userId))!;
    // The team hears about it.
    const { rows: told } = await db.execute(sql`
      select 1 from outbox_events where topic = 'identity.call_requested'
        and payload ->> 'checkId' = ${check.id}
    `);
    expect(told).toHaveLength(1);
    expect(waiting.map(({ id }) => id)).toContain(check.id);
    await decideCall(db, { checkId: check.id, passed: true });
    await requireVerified(db, userId);
    await expect(
      decideCall(db, { checkId: check.id, passed: true }),
    ).rejects.toThrow("isn't waiting");
  });

  it("needs a reason to refuse", async () => {
    const userId = await member();
    await askForCall(stripe.identity, userId);
    const { id } = (await currentCheck(db, userId))!;
    await expect(
      decideCall(db, { checkId: id, passed: false, reason: " " }),
    ).rejects.toThrow("Say why");
    await decideCall(db, { checkId: id, passed: false, reason: "Expired." });
    expect((await currentCheck(db, userId))!.failureReason).toBe("Expired.");
    // Both ways are open again.
    await start(userId);
  });

  it("can't decide a selfie check by hand", async () => {
    const userId = await member();
    await start(userId);
    const { id } = (await currentCheck(db, userId))!;
    await expect(decideCall(db, { checkId: id, passed: true })).rejects.toThrow(
      "isn't waiting",
    );
  });
});

describe("deleting photos", () => {
  it("happens 30 days after the result, and the result stays", async () => {
    const userId = await member();
    await start(userId);
    await stripe.change({ status: "verified" });
    const { id } = stripe.last;
    await deleteDuePhotos(stripe.identity, days(29));
    expect(stripe.redacted).not.toContain(id);
    await deleteDuePhotos(stripe.identity, days(31));
    await deleteDuePhotos(stripe.identity, days(31));
    expect(stripe.redacted.filter((ref) => ref === id)).toHaveLength(1);

    let check = (await currentCheck(db, userId))!;
    expect(check.status).toBe("verified");
    expect(check.providerDataDeletedAt).toBeNull();
    await stripe.change({ redaction: { status: "redacted" } });
    check = (await currentCheck(db, userId))!;
    expect(check.status).toBe("verified");
    expect(check.providerDataDeletedAt).not.toBeNull();
  });

  it("ends an unfinished check, and the next one starts fresh", async () => {
    const userId = await member();
    await start(userId);
    await deletePhotosNow(stripe.identity, userId);
    expect(stripe.redacted).toHaveLength(1);
    expect((await currentCheck(db, userId))!.status).toBe("expired");
    await expect(start(userId, false)).rejects.toThrow("Tick the box");
    await start(userId);
    expect(stripe.sessions.size).toBe(2);
  });

  it("tries again when Stripe is still working on the check", async () => {
    const userId = await member();
    await start(userId);
    await stripe.change({ status: "processing" });
    const session = stripe.last;
    await deletePhotosNow(stripe.identity, userId);
    expect(stripe.redacted).toHaveLength(0);
    // The member took their consent back, so a late result counts for nothing.
    await stripe.change({ status: "verified" }, session);
    expect((await currentCheck(db, userId))!.status).toBe("expired");
    await deleteDuePhotos(stripe.identity, days(1));
    expect(stripe.redacted).toEqual([session.id]);
  });

  it("follows a deleted account, then forgets the check", async () => {
    const userId = await member();
    await start(userId);
    await stripe.change({ status: "verified" });
    const { id } = (await currentCheck(db, userId))!;
    const session = stripe.last;
    await db.delete(users).where(eq(users.id, userId));
    await deleteDuePhotos(stripe.identity);
    expect(stripe.redacted).toContain(session.id);
    await stripe.change({ redaction: { status: "redacted" } }, session);
    await deleteDuePhotos(stripe.identity);
    const left = await db
      .select()
      .from(identityVerifications)
      .where(eq(identityVerifications.id, id));
    expect(left).toHaveLength(0);
  });
});

it("tells identity events from others", () => {
  const event = (type: string) =>
    ({ type, data: { object: { id: "vs_1" } } }) as unknown as Stripe.Event;
  expect(
    identityEventRef(event("identity.verification_session.verified")),
  ).toBe("vs_1");
  expect(identityEventRef(event("invoice.paid"))).toBeNull();
});
