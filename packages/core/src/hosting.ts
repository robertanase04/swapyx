import {
  calendarEntries,
  listingPhotos,
  listings,
  users,
  type Database,
} from "@swapyx/db";
import {
  DESCRIPTION_MIN,
  nightPoints,
  PHOTOS_MAX,
  PHOTOS_MIN,
  PRICING_VERSION,
  TITLE_MIN,
  WORK_AMENITIES,
  type HomeSection,
  type HomeSectionValues,
  type HomeStart,
  type PhotoRoom,
  type PricedHome,
} from "@swapyx/validation";
import { and, asc, eq, lt, ne, sql, type SQL } from "drizzle-orm";
import { lockListings, rethrowOverlap } from "./calendar";
import { redactContactInfo } from "./contact-filter";
import { membershipForPublishing } from "./membership";
import { nightsBetween, toDateString } from "./dates";
import { DomainError } from "./errors";
import {
  endOpenHomeChecks,
  forgetHomeCheck,
  grantHomeBonus,
  metresBetween,
} from "./home-checks";
import { inTransaction, type Executor, type Tx } from "./tx";

/**
 * A member's own homes: writing them, photos, going public, pausing,
 * removing, and the dates they close. Every function takes the owner and
 * answers NOT_FOUND for anyone else's home, so it never says whether a
 * home exists.
 */

export type OwnHome = typeof listings.$inferSelect;
export type HomePhoto = typeof listingPhotos.$inferSelect;

/** Enough for anyone's homes, too few to fill the search with spam. */
export const HOMES_MAX = 10;

async function loadOwn(
  db: Executor,
  ownerId: string,
  listingId: string,
): Promise<OwnHome> {
  const [home] = await db
    .select()
    .from(listings)
    .where(and(eq(listings.id, listingId), eq(listings.ownerId, ownerId)));
  if (!home) throw new DomainError("NOT_FOUND", "Home not found.");
  return home;
}

/** Locks the home, so changes to it run one at a time. */
async function lockOwn(tx: Tx, ownerId: string, listingId: string) {
  await lockListings(tx, [listingId]);
  return loadOwn(tx, ownerId, listingId);
}

function listPhotos(db: Executor, listingId: string): Promise<HomePhoto[]> {
  return db
    .select()
    .from(listingPhotos)
    .where(eq(listingPhotos.listingId, listingId))
    .orderBy(asc(listingPhotos.position), asc(listingPhotos.id));
}

export async function getOwnHome(
  db: Database,
  input: { ownerId: string; listingId: string },
): Promise<{ home: OwnHome; photos: HomePhoto[] } | null> {
  const [home] = await db
    .select()
    .from(listings)
    .where(
      and(
        eq(listings.id, input.listingId),
        eq(listings.ownerId, input.ownerId),
      ),
    );
  if (!home) return null;
  return { home, photos: await listPhotos(db, home.id) };
}

// ── Writing ─────────────────────────────────────────────────────────────

const e5 = (degrees: number) => Math.round(degrees * 1e5);

/** Contact details in a public text would take members off Swapyx. */
function refuseContactInfo(texts: (string | null | undefined)[]) {
  if (texts.some((text) => text && redactContactInfo(text).redacted)) {
    throw new DomainError(
      "INVALID",
      "Leave out e-mail addresses, phone numbers, links and social names. You can share them once a swap is confirmed.",
    );
  }
}

export async function createHome(
  db: Database,
  input: Omit<HomeStart, "latitude" | "longitude"> & {
    ownerId: string;
    timeZone: string;
  },
): Promise<string> {
  refuseContactInfo([input.city]);
  return inTransaction(db, async (tx) => {
    // Two clicks at once must not both pass the limit.
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, input.ownerId))
      .for("update");
    const own = await tx
      .select({ id: listings.id })
      .from(listings)
      .where(
        and(
          eq(listings.ownerId, input.ownerId),
          ne(listings.status, "archived"),
        ),
      );
    if (own.length >= HOMES_MAX) {
      throw new DomainError(
        "INVALID",
        `You can have up to ${HOMES_MAX} homes. Remove one first.`,
      );
    }
    const [home] = await tx
      .insert(listings)
      .values({
        ownerId: input.ownerId,
        title: "",
        homeType: input.homeType,
        city: input.city,
        countryCode: input.countryCode,
        timeZone: input.timeZone,
        bedrooms: input.bedrooms,
        sleeps: input.sleeps,
        ...priceOf({ ...input, hasOfficeWithDoor: false, amenities: [] }),
      })
      .returning({ id: listings.id });
    return home!.id;
  });
}

/** Hidden homes come back by themselves, so they have to stay complete. */
const isOrWillBePublic = (home: OwnHome) =>
  home.status === "published" || home.membershipPausedAt !== null;

type SectionUpdate = {
  [S in HomeSection]: { section: S; values: HomeSectionValues[S] };
}[HomeSection];

function columnsFor(
  home: OwnHome,
  update: SectionUpdate,
  timeZone: string | undefined,
): Partial<typeof listings.$inferInsert> {
  const isWork = (word: string) =>
    (WORK_AMENITIES as readonly string[]).includes(word);
  switch (update.section) {
    case "about":
      refuseContactInfo([update.values.title, update.values.description]);
      return update.values;
    case "place": {
      const { pin, ...rest } = update.values;
      refuseContactInfo([rest.city, rest.neighborhood]);
      return {
        ...rest,
        latitude: pin && e5(pin.latitude),
        longitude: pin && e5(pin.longitude),
        timeZone: timeZone ?? home.timeZone,
      };
    }
    case "work": {
      const { values } = update;
      refuseContactInfo([values.workspaceNote]);
      return {
        ...values,
        // An office with a door is a workspace too.
        hasWorkspace: values.hasWorkspace || values.hasOfficeWithDoor,
        amenities: [
          ...home.amenities.filter((word) => !isWork(word)),
          ...values.amenities.filter(isWork),
        ],
        // A number typed over a measured one is no longer measured.
        wifiTestedAt:
          values.wifiMbps === home.wifiMbps ? home.wifiTestedAt : null,
      };
    }
    case "comforts":
      refuseContactInfo(update.values.houseRules);
      return {
        houseRules: update.values.houseRules,
        amenities: [
          ...home.amenities.filter(isWork),
          ...update.values.amenities.filter((word) => !isWork(word)),
        ],
      };
    case "terms":
      return update.values;
  }
}

/** Putting the pin on the right side of the building isn't moving. */
const MOVED_METRES = 200;

/** Whether an edit puts the home somewhere else than where it was. */
function moves(
  home: OwnHome,
  changes: Partial<typeof listings.$inferInsert>,
): boolean {
  const words = (text: string | null | undefined) =>
    (text ?? "")
      .toLowerCase()
      .replace(/[\s,.]+/g, " ")
      .trim();
  for (const field of ["city", "countryCode", "streetAddress"] as const) {
    if (field in changes && words(changes[field]) !== words(home[field])) {
      return true;
    }
  }
  if (!("latitude" in changes) || home.latitude === null) return false;
  const { latitude, longitude } = changes;
  if (latitude == null || longitude == null) return true;
  return (
    metresBetween(
      { latitude: home.latitude / 1e5, longitude: home.longitude! / 1e5 },
      { latitude: latitude / 1e5, longitude: longitude / 1e5 },
    ) > MOVED_METRES
  );
}

/**
 * Saves one section. `version` is the one the form was opened with: if the
 * home changed since, nothing is saved and the member is told. A public
 * home can't be edited into one that couldn't be published. One that moves
 * has to be verified again.
 */
export async function updateHome(
  db: Database,
  input: SectionUpdate & {
    ownerId: string;
    listingId: string;
    version: number;
    /** For the place section: the time zone there. */
    timeZone?: string;
  },
): Promise<void> {
  await inTransaction(db, async (tx) => {
    const home = await lockOwn(tx, input.ownerId, input.listingId);
    if (home.version !== input.version) {
      throw new DomainError(
        "STATE_CHANGED",
        "This home was changed in another tab or device. Check it, then save again.",
      );
    }
    const changes = columnsFor(home, input, input.timeZone);
    if (isOrWillBePublic(home)) {
      const before = new Set(missingDetails(home).map((item) => item.id));
      const broken = missingDetails({ ...home, ...changes }).find(
        (item) => !before.has(item.id),
      );
      if (broken) {
        throw new DomainError(
          "INVALID",
          home.status === "published"
            ? `${broken.message} Your home is public, so this can't be empty.`
            : `${broken.message} Your home becomes public again with your membership, so this can't be empty.`,
        );
      }
    }
    const moved = moves(home, changes);
    if (moved) await forgetHomeCheck(tx, home.id);
    await tx
      .update(listings)
      .set({
        ...changes,
        ...(moved && { verifiedAt: null }),
        ...priceOf({ ...home, ...changes }),
        version: home.version + 1,
      })
      .where(eq(listings.id, home.id));
  });
}

/** The result of the speed test in the editor. */
export async function recordWifiTest(
  db: Database,
  input: { ownerId: string; listingId: string; mbps: number; now?: Date },
): Promise<void> {
  const updated = await db
    .update(listings)
    .set({
      wifiMbps: input.mbps,
      wifiTestedAt: input.now ?? new Date(),
      version: sql`${listings.version} + 1`,
    })
    .where(
      and(
        eq(listings.id, input.listingId),
        eq(listings.ownerId, input.ownerId),
      ),
    )
    .returning({ id: listings.id });
  if (!updated.length) throw new DomainError("NOT_FOUND", "Home not found.");
}

// ── Publishing ──────────────────────────────────────────────────────────

export type PublishBlocker = {
  id: "title" | "description" | "pin" | "address" | "photos";
  /** The editor section that fixes it. */
  section: HomeSection | "photos";
  message: string;
};

function missingDetails(
  home: Pick<
    typeof listings.$inferInsert,
    "title" | "description" | "latitude" | "streetAddress"
  >,
): PublishBlocker[] {
  const missing: PublishBlocker[] = [];
  if (home.title.length < TITLE_MIN) {
    missing.push({
      id: "title",
      section: "about",
      message: `Write a title of at least ${TITLE_MIN} characters.`,
    });
  }
  if ((home.description ?? "").length < DESCRIPTION_MIN) {
    missing.push({
      id: "description",
      section: "about",
      message: `Describe your home in at least ${DESCRIPTION_MIN} characters.`,
    });
  }
  if (home.latitude === null || home.latitude === undefined) {
    missing.push({
      id: "pin",
      section: "place",
      message: "Put your home on the map.",
    });
  }
  if (!home.streetAddress) {
    missing.push({
      id: "address",
      section: "place",
      message: "Add the street address.",
    });
  }
  return missing;
}

/** What still keeps a home from going public; empty when it's ready. */
export function publishBlockers(
  home: Parameters<typeof missingDetails>[0],
  photoCount: number,
  options: { photosRequired: boolean },
): PublishBlocker[] {
  const missing = missingDetails(home);
  if (options.photosRequired && photoCount < PHOTOS_MIN) {
    missing.push({
      id: "photos",
      section: "photos",
      message: `Add at least ${PHOTOS_MIN} photos.`,
    });
  }
  return missing;
}

/** Makes a draft, paused or archived home public. */
export async function publishHome(
  db: Database,
  input: {
    ownerId: string;
    listingId: string;
    /** False while the site has nowhere to store photos. */
    photosRequired: boolean;
    membershipRequired?: boolean;
    now?: Date;
  },
): Promise<void> {
  await inTransaction(db, async (tx) => {
    const home = await lockOwn(tx, input.ownerId, input.listingId);
    if (home.status === "published") return;
    const [owner] = await tx
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, input.ownerId));
    if (owner?.status !== "active") {
      throw new DomainError(
        "FORBIDDEN",
        "Your account is closing, so its homes can't be public.",
      );
    }
    if (home.moderationHiddenAt) {
      throw new DomainError(
        "FORBIDDEN",
        "We hid this home after a report, so it can't be public. Write to us if you think that's a mistake.",
      );
    }
    // A home that was public before pausing already met the photo rule, or
    // predates it.
    const photos = await listPhotos(tx, home.id);
    const [blocker] = publishBlockers(home, photos.length, {
      photosRequired: input.photosRequired && home.publishedAt === null,
    });
    if (blocker) throw new DomainError("INVALID", blocker.message);
    if (input.membershipRequired) {
      await membershipForPublishing(tx, input.ownerId, input.now);
    }
    await tx
      .update(listings)
      .set({
        status: "published",
        membershipPausedAt: null,
        publishedAt: home.publishedAt ?? input.now ?? new Date(),
        version: home.version + 1,
      })
      .where(eq(listings.id, home.id));
    if (home.verifiedAt) await grantHomeBonus(tx, input.ownerId, input.now);
  });
}

/** Takes a public home out of search. Agreed stays go ahead. */
export async function pauseHome(
  db: Database,
  input: { ownerId: string; listingId: string },
): Promise<void> {
  await inTransaction(db, async (tx) => {
    const home = await lockOwn(tx, input.ownerId, input.listingId);
    if (home.status !== "published") return;
    await tx
      .update(listings)
      .set({ status: "paused", version: home.version + 1 })
      .where(eq(listings.id, home.id));
  });
}

/**
 * Removes a home. One that was ever part of a request is archived, because
 * the other member's history and reviews refer to it; any other is deleted.
 * Returns the addresses of files that are no longer used.
 */
export async function removeHome(
  db: Database,
  input: { ownerId: string; listingId: string; now?: Date },
): Promise<{ archived: boolean; files: string[] }> {
  const now = (input.now ?? new Date()).toISOString();
  return inTransaction(db, async (tx) => {
    const home = await lockOwn(tx, input.ownerId, input.listingId);
    const { rows } = await tx.execute<{ used: boolean; active: boolean }>(sql`
      select count(*) > 0 as used,
             coalesce(bool_or(status = 'confirmed'
               or (status = 'requested' and expires_at > ${now}::timestamptz)), false) as active
      from exchanges
      where host_listing_id = ${home.id}::uuid
         or requester_listing_id = ${home.id}::uuid
    `);
    if (rows[0]?.active) {
      throw new DomainError(
        "INVALID",
        "This home is part of an open request or an agreed stay. Finish or cancel it first, or pause the home.",
      );
    }
    if (rows[0]?.used) {
      await endOpenHomeChecks(tx, { listingId: home.id });
      await tx
        .update(listings)
        .set({
          status: "archived",
          membershipPausedAt: null,
          version: home.version + 1,
        })
        .where(eq(listings.id, home.id));
      return { archived: true, files: [] };
    }
    const photos = await listPhotos(tx, home.id);
    await tx.delete(listings).where(eq(listings.id, home.id));
    return {
      archived: false,
      files: photos.flatMap((photo) => [photo.largeUrl, photo.cardUrl]),
    };
  });
}

// ── Photos ──────────────────────────────────────────────────────────────

/** The first photo of a listing, for a query that has it as `alias`. */
export function coverPhotoSql(alias: string): SQL<string | null> {
  return sql`(select card_url from listing_photos
    where listing_id = ${sql.identifier(alias)}.id
    order by position, id limit 1)`;
}

function tooManyPhotos() {
  return new DomainError(
    "INVALID",
    `A home can have up to ${PHOTOS_MAX} photos. Remove one first.`,
  );
}

/** Before spending time on an upload: is it theirs, and is there room? */
export async function checkPhotoRoom(
  db: Database,
  input: { ownerId: string; listingId: string },
): Promise<void> {
  const home = await loadOwn(db, input.ownerId, input.listingId);
  if ((await listPhotos(db, home.id)).length >= PHOTOS_MAX) {
    throw tooManyPhotos();
  }
}

export async function addPhoto(
  db: Database,
  input: {
    ownerId: string;
    listingId: string;
    largeUrl: string;
    cardUrl: string;
    width: number;
    height: number;
  },
): Promise<HomePhoto> {
  const { ownerId, ...values } = input;
  return inTransaction(db, async (tx) => {
    await lockOwn(tx, ownerId, input.listingId);
    const photos = await listPhotos(tx, input.listingId);
    if (photos.length >= PHOTOS_MAX) throw tooManyPhotos();
    const [photo] = await tx
      .insert(listingPhotos)
      .values({ ...values, position: (photos.at(-1)?.position ?? -1) + 1 })
      .returning();
    return photo!;
  });
}

export async function setPhotoRoom(
  db: Database,
  input: {
    ownerId: string;
    listingId: string;
    photoId: string;
    room: PhotoRoom | null;
  },
): Promise<void> {
  await loadOwn(db, input.ownerId, input.listingId);
  await db
    .update(listingPhotos)
    .set({ room: input.room })
    .where(
      and(
        eq(listingPhotos.id, input.photoId),
        eq(listingPhotos.listingId, input.listingId),
      ),
    );
}

/** Puts the photos in this order. Ids it doesn't know are ignored, and
 *  photos left out (added meanwhile on another device) go last. */
export async function orderPhotos(
  db: Database,
  input: { ownerId: string; listingId: string; photoIds: string[] },
): Promise<void> {
  await inTransaction(db, async (tx) => {
    await lockOwn(tx, input.ownerId, input.listingId);
    const place = new Map(input.photoIds.map((id, index) => [id, index]));
    const photos = await listPhotos(tx, input.listingId);
    const sorted = photos.toSorted(
      (a, b) =>
        (place.get(a.id) ?? PHOTOS_MAX + a.position) -
        (place.get(b.id) ?? PHOTOS_MAX + b.position),
    );
    for (const [position, photo] of sorted.entries()) {
      if (photo.position === position) continue;
      await tx
        .update(listingPhotos)
        .set({ position })
        .where(eq(listingPhotos.id, photo.id));
    }
  });
}

/** Returns the addresses of the files to delete. */
export async function removePhoto(
  db: Database,
  input: { ownerId: string; listingId: string; photoId: string },
): Promise<string[]> {
  return inTransaction(db, async (tx) => {
    const home = await lockOwn(tx, input.ownerId, input.listingId);
    const photos = await listPhotos(tx, home.id);
    const photo = photos.find((item) => item.id === input.photoId);
    if (!photo) return [];
    if (isOrWillBePublic(home) && photos.length === PHOTOS_MIN) {
      throw new DomainError(
        "INVALID",
        `A public home keeps at least ${PHOTOS_MIN} photos. Add a new one, then remove this.`,
      );
    }
    await tx.delete(listingPhotos).where(eq(listingPhotos.id, photo.id));
    return [photo.largeUrl, photo.cardUrl];
  });
}

// ── Calendar ────────────────────────────────────────────────────────────

export type HomeCalendarEntry = {
  kind: "stay" | "request" | "closed";
  /** The first night taken. */
  checkIn: string;
  /** The morning the home is free again. */
  checkOut: string;
  guestName: string | null;
};

/** Agreed stays, open requests and closed dates, for the owner. */
export async function homeCalendar(
  db: Database,
  input: {
    ownerId: string;
    listingId: string;
    from: string;
    to: string;
    now?: Date;
  },
): Promise<HomeCalendarEntry[]> {
  nightsBetween(input.from, input.to);
  await loadOwn(db, input.ownerId, input.listingId);
  const now = (input.now ?? new Date()).toISOString();
  const { rows } = await db.execute<{
    kind: "stay" | "block";
    status: "tentative" | "confirmed";
    check_in: string;
    check_out: string;
    guest_name: string | null;
  }>(sql`
    select c.kind,
           case when e.status = 'requested' then 'tentative' else c.status::text end as status,
           to_char(c.check_in, 'YYYY-MM-DD') as check_in,
           to_char(c.check_out, 'YYYY-MM-DD') as check_out,
           p.display_name as guest_name
    from calendar_entries c
    left join exchanges e on e.id = c.exchange_id
    left join user_profiles p on p.user_id = c.guest_id
    where c.listing_id = ${input.listingId}::uuid
      and c.period && daterange(${input.from}::date, ${input.to}::date, '[)')
      and c.status in ('confirmed', 'tentative')
      -- Dates of a request count only while it is open.
      and (e.id is null or e.status <> 'requested'
           or e.expires_at > ${now}::timestamptz)
    order by c.check_in, c.id
  `);
  return rows.map((row) => ({
    kind:
      row.kind === "block"
        ? "closed"
        : row.status === "confirmed"
          ? "stay"
          : "request",
    checkIn: row.check_in,
    checkOut: row.check_out,
    guestName: row.guest_name,
  }));
}

/**
 * Closes or opens the nights in [checkIn, checkOut), whatever was closed
 * there before: closing joins the dates it touches into one entry, and
 * opening the middle of a closed month leaves both ends closed. Agreed
 * stays can't be closed over, and opening leaves them alone.
 */
export async function setClosedDates(
  db: Database,
  input: {
    ownerId: string;
    listingId: string;
    checkIn: string;
    checkOut: string;
    closed: boolean;
    now?: Date;
  },
): Promise<void> {
  const nights = nightsBetween(input.checkIn, input.checkOut);
  const today = toDateString(input.now ?? new Date());
  // A day of slack: "today" may still be yesterday where the owner is.
  if (
    nights > 731 ||
    Date.parse(today) - Date.parse(input.checkIn) > 86_400_000
  ) {
    throw new DomainError("INVALID", "Choose dates in the next two years.");
  }
  await inTransaction(db, async (tx) => {
    await lockOwn(tx, input.ownerId, input.listingId);
    const { rows: touching } = await tx.execute<{
      id: string;
      check_in: string;
      check_out: string;
    }>(sql`
      select id, to_char(check_in, 'YYYY-MM-DD') as check_in,
             to_char(check_out, 'YYYY-MM-DD') as check_out
      from calendar_entries
      where listing_id = ${input.listingId}::uuid
        and kind = 'block' and status = 'confirmed'
        and check_in <= ${input.checkOut}::date
        and check_out >= ${input.checkIn}::date
    `);
    const keep: [string, string][] = [];
    if (input.closed) {
      keep.push([
        [input.checkIn, ...touching.map((t) => t.check_in)].sort()[0]!,
        [input.checkOut, ...touching.map((t) => t.check_out)].sort().at(-1)!,
      ]);
    } else {
      for (const block of touching) {
        const before = [block.check_out, input.checkIn].sort()[0]!;
        const after = [block.check_in, input.checkOut].sort()[1]!;
        if (block.check_in < before) keep.push([block.check_in, before]);
        if (after < block.check_out) keep.push([after, block.check_out]);
      }
    }
    for (const block of touching) {
      await tx
        .update(calendarEntries)
        .set({ status: "cancelled" })
        .where(eq(calendarEntries.id, block.id));
    }
    if (!keep.length) return;
    try {
      await tx.insert(calendarEntries).values(
        keep.map(([checkIn, checkOut]) => ({
          listingId: input.listingId,
          kind: "block" as const,
          status: "confirmed" as const,
          checkIn,
          checkOut,
        })),
      );
    } catch (error) {
      rethrowOverlap(error);
    }
  });
}

// ── Points ──────────────────────────────────────────────────────────────

/** The price columns of a home, for every write that changes the home. */
function priceOf(home: PricedHome) {
  return {
    pointsPerNight: nightPoints(home).perNight,
    pointsFormula: PRICING_VERSION,
  };
}

/**
 * Works out again the homes priced with older figures. A home its owner
 * saves meanwhile is skipped, because that already gave it the new price.
 * Requests that were already sent keep the price they were sent with.
 */
export async function repriceHomes(db: Database, batch = 500): Promise<number> {
  const old = await db
    .select()
    .from(listings)
    .where(lt(listings.pointsFormula, PRICING_VERSION))
    .orderBy(asc(listings.id))
    .limit(batch);
  for (const home of old) {
    await db
      .update(listings)
      .set(priceOf(home))
      .where(
        and(
          eq(listings.id, home.id),
          eq(listings.version, home.version),
          lt(listings.pointsFormula, PRICING_VERSION),
        ),
      );
  }
  return old.length;
}
