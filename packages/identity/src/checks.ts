import {
  DomainError,
  enqueue,
  inTransaction,
  type Executor,
  type Tx,
} from "@swapyx/core";
import {
  identityVerifications,
  userProfiles,
  users,
  type Database,
} from "@swapyx/db";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { BIOMETRIC_CONSENT, KEEP_PHOTOS_DAYS } from "./consent";
import type { IdentityProvider } from "./provider";

/**
 * Checks of who a member is. Two ways lead to the same result: photos at a
 * provider, or a video call with a person at Swapyx for members who don't
 * want their face compared by software.
 *
 * "verified" is about the person only, never about their home.
 */
export type Identity = {
  db: Database;
  /** New checks go to the first; the others finish and delete old ones. */
  providers: [IdentityProvider, ...IdentityProvider[]];
};

export type Check = typeof identityVerifications.$inferSelect;

/** The "provider" of checks that a person at Swapyx does. */
const BY_HAND = "swapyx";
const DAY_MS = 86_400_000;
const t = identityVerifications;

const photosDue = () => new Date(Date.now() + KEEP_PHOTOS_DAYS * DAY_MS);
const isOpen = (check: Check) =>
  check.status === "pending" || check.status === "rejected";

function log(event: string, details: Record<string, unknown>) {
  console.error(JSON.stringify({ event: `identity.${event}`, ...details }));
}

const checksOf = (db: Executor, userId: string) =>
  db
    .select()
    .from(t)
    .where(and(eq(t.userId, userId), eq(t.kind, "identity")))
    .orderBy(desc(t.createdAt), desc(t.id));

/** The member's check that counts: the one that passed, or the latest. */
export async function currentCheck(
  db: Executor,
  userId: string,
): Promise<Check | null> {
  const checks = await checksOf(db, userId);
  return checks.find((c) => c.status === "verified") ?? checks[0] ?? null;
}

/** For things only verified members may do. */
export async function requireVerified(
  db: Executor,
  userId: string,
): Promise<void> {
  if ((await currentCheck(db, userId))?.status !== "verified") {
    throw new DomainError(
      "FORBIDDEN",
      "Verify your identity first, in Account › Verification.",
    );
  }
}

/** One change at a time for each member, so two tabs can't start two checks. */
async function lockMember(tx: Tx, userId: string): Promise<Check[]> {
  await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .for("no key update");
  const checks = await checksOf(tx, userId);
  if (checks.some((check) => check.status === "verified")) {
    throw new DomainError("STATE_CHANGED", "Your identity is verified.");
  }
  return checks;
}

/** Ends checks that another one replaces; their photos can go now. */
async function closeChecks(tx: Tx, checks: Check[]): Promise<void> {
  for (const check of checks.filter(isOpen)) {
    await tx
      .update(t)
      .set({
        status: "expired",
        providerDataDueAt: check.providerDataDueAt && new Date(),
      })
      .where(eq(t.id, check.id));
  }
}

/**
 * Starts a check with photos, or goes on with the one already started, and
 * returns the provider's page. The result comes later, through syncCheck.
 */
export async function startSelfieCheck(
  identity: Identity,
  input: { userId: string; consent: boolean; returnUrl: string },
): Promise<string> {
  const provider = identity.providers[0];
  return inTransaction(identity.db, async (tx) => {
    const checks = await lockMember(tx, input.userId);
    const started = checks.find(
      (check) =>
        isOpen(check) &&
        check.provider === provider.name &&
        !check.providerDataRequestedAt,
    );
    const agreed = started?.consentVersion === BIOMETRIC_CONSENT.version;
    if (!input.consent && !agreed) {
      throw new DomainError("INVALID", "Tick the box above to continue.");
    }
    const consent = input.consent
      ? { consentAt: new Date(), consentVersion: BIOMETRIC_CONSENT.version }
      : {};

    if (started) {
      const now = await provider.read(started.providerRef);
      if (now.state === "processing" || now.state === "verified") {
        throw new DomainError(
          "STATE_CHANGED",
          "Your photos are being checked. Reload in a minute.",
        );
      }
      if (now.url && now.state !== "closed") {
        await closeChecks(
          tx,
          checks.filter((check) => check !== started),
        );
        await tx
          .update(t)
          .set({ ...consent, providerDataDueAt: photosDue() })
          .where(eq(t.id, started.id));
        return now.url;
      }
    }

    await closeChecks(tx, checks);
    const id = uuidv7();
    const { ref, url } = await provider.create({
      checkId: id,
      returnUrl: input.returnUrl,
    });
    await tx.insert(t).values({
      id,
      userId: input.userId,
      kind: "identity",
      method: "selfie",
      provider: provider.name,
      providerRef: ref,
      ...consent,
      providerDataDueAt: photosDue(),
    });
    return url;
  });
}

/** The way without biometrics: a person looks at the document in a call. */
export async function askForCall(
  { db }: Identity,
  userId: string,
): Promise<void> {
  await inTransaction(db, async (tx) => {
    const checks = await lockMember(tx, userId);
    if (checks.some((c) => c.provider === BY_HAND && c.status === "pending")) {
      throw new DomainError(
        "STATE_CHANGED",
        "You have already asked for a call.",
      );
    }
    await closeChecks(tx, checks);
    const id = uuidv7();
    await tx.insert(t).values({
      id,
      userId,
      kind: "identity",
      method: "video_call",
      provider: BY_HAND,
      providerRef: id,
      submittedAt: new Date(),
    });
    await enqueue(tx, "identity.call_requested", { checkId: id });
  });
}

/** Saves what the person who made the call decided. */
export async function decideCall(
  db: Database,
  input: { checkId: string; passed: boolean; reason?: string },
): Promise<void> {
  const reason = input.reason?.trim();
  if (!input.passed && !reason) {
    throw new DomainError("INVALID", "Say why, in words for the member.");
  }
  await inTransaction(db, async (tx) => {
    const [check] = await tx
      .update(t)
      .set(
        input.passed
          ? { status: "verified", verifiedAt: new Date() }
          : { status: "rejected", failureReason: reason },
      )
      .where(
        and(
          eq(t.id, input.checkId),
          eq(t.provider, BY_HAND),
          eq(t.status, "pending"),
        ),
      )
      .returning();
    if (!check) {
      throw new DomainError("STATE_CHANGED", "This call isn't waiting.");
    }
    await enqueue(tx, "identity.decided", { checkId: check.id });
  });
}

/** Members waiting for a call, the longest first. */
export function waitingCalls(db: Database) {
  return db
    .select({
      id: t.id,
      userId: users.id,
      name: sql<string>`coalesce(${userProfiles.displayName}, split_part(${users.email}, '@', 1))`,
      email: users.email,
      askedAt: t.createdAt,
    })
    .from(t)
    .innerJoin(users, eq(users.id, t.userId))
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(and(eq(t.provider, BY_HAND), eq(t.status, "pending")))
    .orderBy(asc(t.createdAt));
}

/**
 * Brings a check in line with the provider. News arrives late, twice and
 * out of order, so it only says which check to read again; the row is
 * locked first, so what is saved last is also what was read last.
 */
export async function syncCheck(
  { db, providers }: Identity,
  providerName: string,
  ref: string,
): Promise<void> {
  const provider = providers.find(({ name }) => name === providerName);
  if (!provider) return;
  await inTransaction(db, async (tx) => {
    const [check] = await tx
      .select()
      .from(t)
      .where(and(eq(t.provider, provider.name), eq(t.providerRef, ref)))
      .for("update");
    if (!check) return;
    const now = await provider.read(ref);
    const save = (values: Partial<Check>) =>
      tx.update(t).set(values).where(eq(t.id, check.id));

    if (now.deleted && !check.providerDataDeletedAt) {
      await save({
        providerDataRequestedAt: check.providerDataRequestedAt ?? new Date(),
        providerDataDeletedAt: new Date(),
      });
    }
    // Decided, replaced, or cancelled by the member: the result stands.
    if (!isOpen(check)) return;

    switch (now.state) {
      case "open":
        return;
      case "processing":
        await save({
          status: "pending",
          failureReason: null,
          submittedAt: new Date(),
          providerDataDueAt: photosDue(),
        });
        return;
      case "closed":
        await save({ status: "expired" });
        return;
      case "verified":
        await save({
          status: "verified",
          failureReason: null,
          verifiedAt: new Date(),
          submittedAt: check.submittedAt ?? new Date(),
          providerDataDueAt: photosDue(),
        });
        break;
      case "failed":
        // The same failure, read again.
        if (check.status === "rejected" && check.failureReason === now.reason) {
          return;
        }
        await save({
          status: "rejected",
          failureReason: now.reason,
          submittedAt: check.submittedAt ?? new Date(),
          providerDataDueAt: photosDue(),
        });
        break;
    }
    await enqueue(tx, "identity.decided", { checkId: check.id });
  });
}

/** Asks the provider to delete one check's photos. */
async function deletePhotos(
  { db, providers }: Identity,
  checkId: string,
): Promise<boolean> {
  try {
    return await inTransaction(db, async (tx) => {
      const [check] = await tx
        .select()
        .from(t)
        .where(and(eq(t.id, checkId), isNull(t.providerDataRequestedAt)))
        .for("update", { skipLocked: true });
      if (!check) return false;
      const provider = providers.find(({ name }) => name === check.provider);
      if (!provider) throw new Error(`No provider ${check.provider}.`);
      const { deleted } = await provider.deleteData(check.providerRef);
      await tx
        .update(t)
        .set({
          status: isOpen(check) ? "expired" : check.status,
          providerDataRequestedAt: new Date(),
          providerDataDeletedAt: deleted ? new Date() : null,
        })
        .where(eq(t.id, check.id));
      return true;
    });
  } catch (error) {
    // Such as a check still being processed, which can't be deleted yet.
    log("delete_failed", { checkId, error: String(error) });
    await db
      .update(t)
      .set({ providerDataDueAt: new Date(Date.now() + 3_600_000) })
      .where(and(eq(t.id, checkId), isNull(t.providerDataRequestedAt)));
    return false;
  }
}

/**
 * The member wants their photos gone, or takes back their consent. A check
 * that passed still counts; one under way ends.
 */
export async function deletePhotosNow(
  identity: Identity,
  userId: string,
): Promise<void> {
  const { db } = identity;
  const checks = await inTransaction(db, async (tx) => {
    const withPhotos = await tx
      .select()
      .from(t)
      .where(
        and(
          eq(t.userId, userId),
          isNotNull(t.providerDataDueAt),
          isNull(t.providerDataRequestedAt),
        ),
      )
      .for("update");
    await closeChecks(tx, withPhotos);
    if (withPhotos.length > 0) {
      await tx
        .update(t)
        .set({ providerDataDueAt: new Date() })
        .where(
          inArray(
            t.id,
            withPhotos.map((check) => check.id),
          ),
        );
    }
    return withPhotos;
  });
  // What fails here is tried again by deleteDuePhotos.
  for (const check of checks) await deletePhotos(identity, check.id);
}

/**
 * For the scheduler: has photos deleted once they are due or the account is
 * gone, and forgets checks of deleted accounts when nothing is left of them.
 */
export async function deleteDuePhotos(
  identity: Identity,
  now = new Date(),
  limit = 25,
): Promise<number> {
  const { db } = identity;
  const due = await db
    .select({ id: t.id })
    .from(t)
    .where(
      and(
        isNotNull(t.providerDataDueAt),
        isNull(t.providerDataRequestedAt),
        or(lte(t.providerDataDueAt, now), isNull(t.userId)),
      ),
    )
    .orderBy(asc(t.providerDataDueAt))
    .limit(limit);
  let asked = 0;
  for (const { id } of due) if (await deletePhotos(identity, id)) asked++;

  // Stripe takes up to 7 days and then tells us. Ask, in case it was missed.
  const late = await db
    .select()
    .from(t)
    .where(
      and(
        isNull(t.providerDataDeletedAt),
        lte(t.providerDataRequestedAt, new Date(now.getTime() - 8 * DAY_MS)),
      ),
    )
    .limit(limit);
  for (const check of late) {
    log("delete_unconfirmed", { checkId: check.id });
    await syncCheck(identity, check.provider, check.providerRef).catch(
      (error: unknown) =>
        log("sync_failed", { checkId: check.id, error: String(error) }),
    );
  }

  await db
    .delete(t)
    .where(
      and(
        isNull(t.userId),
        or(isNull(t.providerDataDueAt), isNotNull(t.providerDataDeletedAt)),
      ),
    );
  return asked;
}
