import {
  homeCheckPhotos,
  homeChecks,
  listings,
  pointsLedger,
  users,
  type Database,
} from "@swapyx/db";
import {
  HOME_CHECK_CODE_DAYS,
  HOME_CHECK_PHOTOS,
  type HomeCheckPhotoKind,
} from "@swapyx/validation";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { BONUS_POINTS, bonusExpiry } from "./bonuses";
import { lockListings } from "./calendar";
import { DomainError } from "./errors";
import { enqueue } from "./outbox";
import { postEntry } from "./points";
import { requireStaff } from "./staff";
import { inTransaction, type Executor, type Tx } from "./tx";

/**
 * Checks that a home is real and its owner can get into it. The owner takes
 * photos there with a code we give them, so the photos can't be older or
 * someone else's, and a person at Swapyx compares them with the listing.
 *
 * "Verified" says nothing about who owns the home or who the member is; the
 * second is packages/identity. It ends when the home moves.
 */

export type HomeCheck = typeof homeChecks.$inferSelect;

const DAY_MS = 86_400_000;
const OPEN = ["started", "submitted"] as const;

/** No letters or digits that look alike when written by hand. */
const CODE_ALPHABET = "ACDEFHJKMNPRTUVWXY3479";
const CODE_LENGTH = 6;

function newCode(): string {
  return Array.from(
    { length: CODE_LENGTH },
    () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
  ).join("");
}

const codeIsOld = (check: HomeCheck, now: Date) =>
  now.getTime() - check.createdAt.getTime() > HOME_CHECK_CODE_DAYS * DAY_MS;

/** Metres between two places, good to about half a percent. */
export function metresBetween(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

// ── The owner's side ────────────────────────────────────────────────────

async function lockOwnHome(tx: Tx, ownerId: string, listingId: string) {
  const [home] = await lockListings(tx, [listingId]);
  if (!home || home.owner_id !== ownerId || home.status === "archived") {
    throw new DomainError("NOT_FOUND", "Home not found.");
  }
  return loadHome(tx, listingId);
}

async function loadHome(db: Executor, listingId: string) {
  const [home] = await db
    .select()
    .from(listings)
    .where(eq(listings.id, listingId));
  return home!;
}

async function openCheck(db: Executor, listingId: string) {
  const [check] = await db
    .select()
    .from(homeChecks)
    .where(
      and(
        eq(homeChecks.listingId, listingId),
        inArray(homeChecks.status, [...OPEN]),
      ),
    );
  return check ?? null;
}

/**
 * Gives the owner a code, or the same one again while it is good. The
 * caller makes sure the listing is complete, so there is something to
 * compare the photos with.
 */
export async function startHomeCheck(
  db: Database,
  input: { ownerId: string; listingId: string; now?: Date },
): Promise<string> {
  const now = input.now ?? new Date();
  return inTransaction(db, async (tx) => {
    const home = await lockOwnHome(tx, input.ownerId, input.listingId);
    if (home.verifiedAt) {
      throw new DomainError("STATE_CHANGED", "This home is verified.");
    }
    const open = await openCheck(tx, home.id);
    if (open?.status === "submitted") {
      throw new DomainError("STATE_CHANGED", "We already have your photos.");
    }
    if (open && !codeIsOld(open, now)) return open.code;
    await endOpenHomeChecks(tx, { listingId: home.id });
    const code = newCode();
    await tx
      .insert(homeChecks)
      .values({ listingId: home.id, code, createdAt: now });
    return code;
  });
}

/** Sends the photos to be looked at. */
export async function submitHomeCheck(
  db: Database,
  input: {
    ownerId: string;
    listingId: string;
    photos: Record<HomeCheckPhotoKind, Buffer>;
    /** Where their phone says they are; only the distance is kept. */
    position: { latitude: number; longitude: number } | null;
    now?: Date;
  },
): Promise<void> {
  const now = input.now ?? new Date();
  await inTransaction(db, async (tx) => {
    const home = await lockOwnHome(tx, input.ownerId, input.listingId);
    const check = await openCheck(tx, home.id);
    if (check?.status === "submitted") {
      throw new DomainError("STATE_CHANGED", "We already have your photos.");
    }
    if (!check || codeIsOld(check, now)) {
      throw new DomainError(
        "STATE_CHANGED",
        "This code is no longer valid. Get a new one and take the photos again.",
      );
    }
    await tx.insert(homeCheckPhotos).values(
      HOME_CHECK_PHOTOS.map((kind) => ({
        checkId: check.id,
        kind,
        image: input.photos[kind],
      })),
    );
    await tx
      .update(homeChecks)
      .set({
        status: "submitted",
        submittedAt: now,
        distanceM:
          input.position && home.latitude !== null && home.longitude !== null
            ? metresBetween(input.position, {
                latitude: home.latitude / 1e5,
                longitude: home.longitude / 1e5,
              })
            : null,
      })
      .where(eq(homeChecks.id, check.id));
    await enqueue(tx, "home_check.submitted", { checkId: check.id });
  });
}

/** Ends checks under way and deletes their photos. */
export async function endOpenHomeChecks(
  tx: Tx,
  of: { listingId: string } | { ownerId: string },
): Promise<void> {
  const homes =
    "listingId" in of
      ? sql`c.listing_id = ${of.listingId}::uuid`
      : sql`c.listing_id in (select id from listings where owner_id = ${of.ownerId}::uuid)`;
  await tx.execute(sql`
    with ended as (
      update home_checks c set status = 'ended', updated_at = now()
      where c.status in ('started', 'submitted') and ${homes}
      returning c.id
    )
    delete from home_check_photos p using ended where p.check_id = ended.id
  `);
}

/** The owner changed their mind, or wants the photos gone. */
export async function withdrawHomeCheck(
  db: Database,
  input: { ownerId: string; listingId: string },
): Promise<void> {
  await inTransaction(db, async (tx) => {
    const home = await lockOwnHome(tx, input.ownerId, input.listingId);
    await endOpenHomeChecks(tx, { listingId: home.id });
  });
}

export type OwnHomeCheck = {
  /** "none" also after a check that ended without an answer. */
  state: "none" | "started" | "submitted" | "verified" | "rejected" | "revoked";
  /** The code to write down, while it is good. */
  code: string | null;
  reason: string | null;
  /** Whether verifying a home can still bring this member the bonus. */
  bonusLeft: boolean;
};

/** Where the check of a member's own home is. */
export async function ownHomeCheck(
  db: Executor,
  listingId: string,
  now: Date = new Date(),
): Promise<OwnHomeCheck> {
  const home = await loadHome(db, listingId);
  const [check] = await db
    .select()
    .from(homeChecks)
    .where(eq(homeChecks.listingId, listingId))
    .orderBy(desc(homeChecks.createdAt), desc(homeChecks.id))
    .limit(1);
  const usable = check?.status === "started" && !codeIsOld(check, now);
  return {
    state: home.verifiedAt
      ? "verified"
      : !check || check.status === "ended" || check.status === "verified"
        ? "none"
        : check.status === "started" && !usable
          ? "none"
          : check.status,
    code: usable ? check.code : null,
    reason: check?.reason ?? null,
    bonusLeft: !(await hasHomeBonus(db, home.ownerId)),
  };
}

// ── The bonus ───────────────────────────────────────────────────────────

const bonusKey = (ownerId: string) => `home_bonus:${ownerId}`;

async function hasHomeBonus(db: Executor, ownerId: string): Promise<boolean> {
  const [entry] = await db
    .select({ id: pointsLedger.id })
    .from(pointsLedger)
    .where(eq(pointsLedger.idempotencyKey, bonusKey(ownerId)));
  return entry !== undefined;
}

/**
 * For a home that is verified and has been public: the points for a
 * member's first one. Whichever comes last calls this.
 */
export function grantHomeBonus(
  tx: Tx,
  ownerId: string,
  now: Date = new Date(),
): Promise<boolean> {
  return postEntry(tx, {
    userId: ownerId,
    kind: "home_bonus",
    amount: BONUS_POINTS,
    description: "Bonus for your verified home",
    idempotencyKey: bonusKey(ownerId),
    expiresAt: bonusExpiry(now),
  });
}

// ── Deciding, for the team ──────────────────────────────────────────────

function reasonFor(text: string | undefined): string {
  const reason = text?.trim() ?? "";
  if (reason.length < 10 || reason.length > 1000) {
    throw new DomainError(
      "INVALID",
      "Tell the owner why, in 10 to 1,000 characters.",
    );
  }
  return reason;
}

/** Saves the answer and deletes the photos. */
export async function decideHomeCheck(
  db: Database,
  input: {
    checkId: string;
    staffId: string;
    passed: boolean;
    /** Read by the owner; needed when it didn't pass. */
    reason?: string;
    now?: Date;
  },
): Promise<void> {
  const now = input.now ?? new Date();
  const reason = input.passed ? null : reasonFor(input.reason);
  await inTransaction(db, async (tx) => {
    await requireStaff(tx, input.staffId);
    const [found] = await tx
      .select({ listingId: homeChecks.listingId })
      .from(homeChecks)
      .where(eq(homeChecks.id, input.checkId));
    if (!found) throw new DomainError("NOT_FOUND", "Check not found.");
    // The home first, like everything else that changes a check.
    await lockListings(tx, [found.listingId]);
    const home = await loadHome(tx, found.listingId);
    if (input.passed) {
      if (home.moderationHiddenAt) {
        throw new DomainError(
          "INVALID",
          "This home is hidden after a report. Settle that first.",
        );
      }
      const [owner] = await tx
        .select({ status: users.status })
        .from(users)
        .where(eq(users.id, home.ownerId));
      if (owner?.status !== "active") {
        throw new DomainError("INVALID", "The owner's account isn't active.");
      }
    }
    const decided = await tx
      .update(homeChecks)
      .set({
        status: input.passed ? "verified" : "rejected",
        reason,
        decidedBy: input.staffId,
        decidedAt: now,
      })
      .where(
        and(
          eq(homeChecks.id, input.checkId),
          eq(homeChecks.status, "submitted"),
        ),
      )
      .returning({ id: homeChecks.id });
    if (decided.length === 0) {
      throw new DomainError("STATE_CHANGED", "This check isn't waiting.");
    }
    await tx
      .delete(homeCheckPhotos)
      .where(eq(homeCheckPhotos.checkId, input.checkId));

    let bonus: "given" | "when_public" | null = null;
    if (input.passed) {
      await tx
        .update(listings)
        .set({ verifiedAt: now, version: home.version + 1 })
        .where(eq(listings.id, home.id));
      if (home.publishedAt) {
        if (await grantHomeBonus(tx, home.ownerId, now)) bonus = "given";
      } else if (!(await hasHomeBonus(tx, home.ownerId))) {
        bonus = "when_public";
      }
    }
    await enqueue(tx, "home_check.decided", { checkId: input.checkId, bonus });
  });
}

/** Takes a home's verification back. The bonus stays; see adjustPoints. */
export async function revokeHomeCheck(
  db: Database,
  input: { listingId: string; staffId: string; reason: string; now?: Date },
): Promise<void> {
  const reason = reasonFor(input.reason);
  const now = input.now ?? new Date();
  await inTransaction(db, async (tx) => {
    await requireStaff(tx, input.staffId);
    const [found] = await lockListings(tx, [input.listingId]);
    const home = found && (await loadHome(tx, input.listingId));
    if (!home?.verifiedAt) {
      throw new DomainError("STATE_CHANGED", "This home isn't verified.");
    }
    await tx
      .update(listings)
      .set({ verifiedAt: null, version: home.version + 1 })
      .where(eq(listings.id, home.id));
    const [check] = await tx
      .update(homeChecks)
      .set({
        status: "revoked",
        reason,
        decidedBy: input.staffId,
        decidedAt: now,
      })
      .where(
        and(
          eq(homeChecks.listingId, home.id),
          eq(homeChecks.status, "verified"),
        ),
      )
      .returning({ id: homeChecks.id });
    if (check) {
      await enqueue(tx, "home_check.decided", {
        checkId: check.id,
        bonus: null,
      });
    }
  });
}

/** The home is somewhere else now: what we checked no longer holds. */
export async function forgetHomeCheck(
  tx: Tx,
  listingId: string,
): Promise<void> {
  await endOpenHomeChecks(tx, { listingId });
  await tx
    .update(homeChecks)
    .set({ status: "ended" })
    .where(
      and(
        eq(homeChecks.listingId, listingId),
        eq(homeChecks.status, "verified"),
      ),
    );
}

// ── Reading, for the team ───────────────────────────────────────────────

export type WaitingHomeCheck = {
  id: string;
  title: string;
  city: string;
  countryCode: string;
  ownerName: string;
  distanceM: number | null;
  submittedAt: Date;
};

/** Homes whose photos wait for an answer, the longest first. */
export async function waitingHomeChecks(
  db: Executor,
  limit = 100,
): Promise<WaitingHomeCheck[]> {
  const { rows } = await db.execute<{
    id: string;
    title: string;
    city: string;
    country_code: string;
    owner_name: string;
    distance_m: number | null;
    submitted_at: string;
  }>(sql`
    select c.id, l.title, l.city, l.country_code, c.distance_m, c.submitted_at,
           coalesce(p.display_name, split_part(u.email, '@', 1)) as owner_name
    from home_checks c
    join listings l on l.id = c.listing_id
    join users u on u.id = l.owner_id
    left join user_profiles p on p.user_id = u.id
    where c.status = 'submitted'
    order by c.submitted_at
    limit ${limit}
  `);
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    city: row.city,
    countryCode: row.country_code,
    ownerName: row.owner_name,
    distanceM: row.distance_m,
    submittedAt: new Date(row.submitted_at),
  }));
}

/** Verified homes this near may be the same one, listed twice. */
const NEARBY_METRES = 60;

export type HomeCheckDetail = {
  check: HomeCheck;
  home: {
    id: string;
    title: string;
    description: string;
    city: string;
    countryCode: string;
    streetAddress: string | null;
    status: string;
    hidden: boolean;
    photos: string[];
  };
  owner: { id: string; name: string; idVerified: boolean };
  /** Photos of the check; empty once it is decided. */
  photos: { id: string; kind: string }[];
  /** Verified homes at almost the same place. */
  nearby: { id: string; title: string; ownerId: string; ownerName: string }[];
  /** Earlier answers about this home, newest first. */
  earlier: { status: string; reason: string | null; decidedAt: Date }[];
};

export async function getHomeCheck(
  db: Executor,
  checkId: string,
): Promise<HomeCheckDetail | null> {
  const [check] = await db
    .select()
    .from(homeChecks)
    .where(eq(homeChecks.id, checkId));
  if (!check) return null;
  const { rows } = await db.execute<{
    id: string;
    title: string;
    description: string;
    city: string;
    country_code: string;
    street_address: string | null;
    status: string;
    hidden: boolean;
    photos: string[];
    owner_id: string;
    owner_name: string;
    id_verified: boolean;
  }>(sql`
    select l.id, l.title, l.description, l.city, l.country_code,
           l.street_address, l.status, l.owner_id,
           l.moderation_hidden_at is not null as hidden,
           coalesce((select json_agg(f.large_url order by f.position, f.id)
             from listing_photos f where f.listing_id = l.id), '[]'::json) as photos,
           coalesce(p.display_name, split_part(u.email, '@', 1)) as owner_name,
           exists (select 1 from identity_verifications v
             where v.user_id = u.id and v.kind = 'identity'
               and v.status = 'verified') as id_verified
    from listings l
    join users u on u.id = l.owner_id
    left join user_profiles p on p.user_id = u.id
    where l.id = ${check.listingId}::uuid
  `);
  const row = rows[0]!;
  const { rows: nearby } = await db.execute<{
    id: string;
    title: string;
    owner_id: string;
    owner_name: string;
  }>(sql`
    select o.id, o.title, o.owner_id,
           coalesce(p.display_name, 'A member') as owner_name
    from listings l
    join listings o on o.id <> l.id and o.verified_at is not null
      and st_dwithin(o.location::geography, l.location::geography, ${NEARBY_METRES})
    left join user_profiles p on p.user_id = o.owner_id
    where l.id = ${check.listingId}::uuid
    order by o.id limit 10
  `);
  const photos = await db
    .select({ id: homeCheckPhotos.id, kind: homeCheckPhotos.kind })
    .from(homeCheckPhotos)
    .where(eq(homeCheckPhotos.checkId, check.id))
    .orderBy(desc(homeCheckPhotos.kind));
  const earlier = await db
    .select({
      status: homeChecks.status,
      reason: homeChecks.reason,
      decidedAt: homeChecks.decidedAt,
    })
    .from(homeChecks)
    .where(
      and(
        eq(homeChecks.listingId, check.listingId),
        sql`${homeChecks.decidedAt} is not null and ${homeChecks.id} <> ${check.id}::uuid`,
      ),
    )
    .orderBy(desc(homeChecks.decidedAt))
    .limit(10);
  return {
    check,
    home: {
      id: row.id,
      title: row.title,
      description: row.description,
      city: row.city,
      countryCode: row.country_code,
      streetAddress: row.street_address,
      status: row.status,
      hidden: row.hidden,
      photos: row.photos,
    },
    owner: {
      id: row.owner_id,
      name: row.owner_name,
      idVerified: row.id_verified,
    },
    photos,
    nearby: nearby.map((home) => ({
      id: home.id,
      title: home.title,
      ownerId: home.owner_id,
      ownerName: home.owner_name,
    })),
    earlier: earlier.map((one) => ({ ...one, decidedAt: one.decidedAt! })),
  };
}

/** One photo of a check, for the team only. */
export async function homeCheckPhoto(
  db: Executor,
  input: { photoId: string; staffId: string },
): Promise<Buffer | null> {
  await requireStaff(db, input.staffId);
  const [photo] = await db
    .select({ image: homeCheckPhotos.image })
    .from(homeCheckPhotos)
    .where(eq(homeCheckPhotos.id, input.photoId));
  return photo?.image ?? null;
}
