import {
  billingCheckouts,
  calendarEntries,
  contractWithdrawals,
  emailDeliveries,
  emailSuppressions,
  exchanges,
  homeChecks,
  identityVerifications,
  legalAcceptances,
  listingPhotos,
  listings,
  membershipBonuses,
  notificationPreferences,
  passkeys,
  securityEvents,
  sessions,
  accounts,
  dataRequests,
  subscriptions,
  twoFactors,
  userBlocks,
  userPreferences,
  userPrivate,
  userProfiles,
  users,
  verifications,
  waitlistSignups,
  type Database,
} from "@swapyx/db";
import { and, asc, eq, inArray, lte, or, sql } from "drizzle-orm";
import { inTransaction, pgCode, type Executor, type Tx } from "./tx";

/**
 * Erasing the data of members whose time to come back after closing their
 * account is over (see ./closing.ts). The Privacy Policy says what stays and
 * for how long: exchanges, points history, reviews and messages, which other
 * members took part in, now without a name.
 *
 * With no exchange, nothing has to stay and the whole account is deleted.
 * Otherwise an emptied users row stays behind them, with status "erased".
 *
 * test/erasing.test.ts fails when a new column points to a member or a home,
 * until it is decided there what happens to it.
 */

/** What is kept elsewhere and must go too. */
export type ErasedElsewhere = {
  stripeCustomerId: string | null;
  /** Addresses of the photos of their homes. */
  files: string[];
};

/**
 * Accounts that can be erased now. These wait: a membership Stripe hasn't
 * ended yet, a stay that has started, and an open report about the member,
 * whose profile and homes we still have to look at.
 */
const isDue = (now: Date) =>
  and(
    eq(users.status, "pending_deletion"),
    lte(users.deleteAfter, now),
    sql`not exists (
      select 1 from subscriptions s
      where s.user_id = ${users.id}
        and s.stripe_subscription_id is not null and s.status <> 'canceled'
    )`,
    sql`not exists (
      select 1 from exchanges e
      where ${users.id} in (e.host_id, e.requester_id)
        and e.status in ('requested', 'confirmed')
    )`,
    sql`not exists (
      select 1 from content_reports r
      left join listings l on l.id = r.listing_id
      where r.status in ('received', 'reviewing')
        and ${users.id} in (r.reported_id, l.owner_id)
    )`,
  );

/**
 * Erases up to `limit` accounts; the scheduled jobs come back for the rest.
 * `eraseElsewhere` runs first and must be safe to repeat: when it fails, the
 * account stays as it is and is tried again. Returns how many were erased.
 */
export async function eraseClosedAccounts(
  db: Database,
  input: {
    eraseElsewhere: (data: ErasedElsewhere) => Promise<void>;
    now?: Date;
    limit?: number;
  },
): Promise<number> {
  const { eraseElsewhere, now = new Date(), limit = 10 } = input;
  const due = await db
    .select({ id: users.id })
    .from(users)
    .where(isDue(now))
    .orderBy(asc(users.deleteAfter));

  let erased = 0;
  for (const { id } of due) {
    if (erased === limit) break;
    try {
      const done = await inTransaction(db, async (tx) => {
        // The member can't come back, nor another run start, from here on.
        const [user] = await tx
          .select({ email: users.email })
          .from(users)
          .where(and(eq(users.id, id), isDue(now)))
          .for("update", { skipLocked: true });
        if (!user) return false;
        await eraseElsewhere(await dataElsewhere(tx, id));
        await eraseMember(tx, id, user.email);
        return true;
      });
      if (done) erased++;
    } catch (error) {
      // A failed query's message holds its values, such as the address.
      const code = pgCode(error);
      console.error(
        JSON.stringify({
          event: "account.not_erased",
          userId: id,
          message: code
            ? `Postgres error ${code}`
            : error instanceof Error
              ? error.message
              : String(error),
        }),
      );
    }
  }
  return erased;
}

async function dataElsewhere(
  db: Executor,
  userId: string,
): Promise<ErasedElsewhere> {
  const [subscription] = await db
    .select({ customerId: subscriptions.stripeCustomerId })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  const photos = await db
    .select({ large: listingPhotos.largeUrl, card: listingPhotos.cardUrl })
    .from(listingPhotos)
    .innerJoin(listings, eq(listings.id, listingPhotos.listingId))
    .where(eq(listings.ownerId, userId));
  const [profile] = await db
    .select({ avatar: userProfiles.avatarUrl })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId));
  return {
    stripeCustomerId: subscription?.customerId ?? null,
    files: [
      ...photos.flatMap(({ large, card }) => [large, card]),
      ...(profile?.avatar ? [profile.avatar] : []),
    ],
  };
}

async function eraseMember(
  tx: Tx,
  userId: string,
  email: string,
): Promise<void> {
  // Records that outlive an account, without the link to the member. The
  // photos of an identity check are deleted by its own job once it is cut.
  for (const table of [
    billingCheckouts,
    contractWithdrawals,
    membershipBonuses,
    identityVerifications,
  ]) {
    await tx
      .update(table)
      .set({ userId: null })
      .where(eq(table.userId, userId));
  }

  // By address: some of these were never tied to the account.
  await tx
    .delete(emailDeliveries)
    .where(
      or(
        eq(emailDeliveries.userId, userId),
        eq(emailDeliveries.toEmail, email),
      ),
    );
  await tx.delete(emailSuppressions).where(eq(emailSuppressions.email, email));
  await tx.delete(waitlistSignups).where(eq(waitlistSignups.email, email));
  await tx
    .delete(verifications)
    .where(
      or(
        eq(verifications.value, userId),
        sql`strpos(${verifications.identifier}, ${email}) > 0`,
        sql`strpos(${verifications.value}, ${email}) > 0`,
      ),
    );

  await tx.delete(listings).where(
    and(
      eq(listings.ownerId, userId),
      sql`not exists (
        select 1 from exchanges e
        where ${listings.id} in (e.host_listing_id, e.requester_listing_id)
      )`,
    ),
  );

  const [exchange] = await tx
    .select({ id: exchanges.id })
    .from(exchanges)
    .where(or(eq(exchanges.hostId, userId), eq(exchanges.requesterId, userId)))
    .limit(1);
  if (!exchange) {
    // Everything that is left goes with the row.
    await tx.delete(users).where(eq(users.id, userId));
    return;
  }

  await emptyHomes(tx, userId);
  await forgetNameInMessages(tx, userId);
  for (const table of [
    userProfiles,
    userPrivate,
    userPreferences,
    notificationPreferences,
    securityEvents,
    subscriptions,
    dataRequests,
    legalAcceptances,
    sessions,
    accounts,
    twoFactors,
    passkeys,
  ]) {
    await tx.delete(table).where(eq(table.userId, userId));
  }
  await tx
    .delete(userBlocks)
    .where(
      or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, userId)),
    );
  await tx
    .update(users)
    .set({
      status: "erased",
      deleteAfter: null,
      // The column needs a unique one; .invalid can never receive e-mail.
      email: `${userId}@erased.invalid`,
      emailVerified: false,
      name: "",
      image: null,
      twoFactorEnabled: false,
      isStaff: false,
    })
    .where(eq(users.id, userId));
}

/** Homes someone stayed in or asked for: only the kind and city stay. */
async function emptyHomes(tx: Tx, userId: string): Promise<void> {
  const homes = await tx
    .update(listings)
    .set({
      status: "archived",
      title: sql`${listings.city}`,
      description: "",
      latitude: null,
      longitude: null,
      streetAddress: null,
      neighborhood: null,
      sizeM2: null,
      wifiMbps: null,
      wifiTestedAt: null,
      workspaceNote: null,
      amenities: [],
      houseRules: [],
      membershipPausedAt: null,
      verifiedAt: null,
      version: sql`${listings.version} + 1`,
    })
    .where(eq(listings.ownerId, userId))
    .returning({ id: listings.id });
  const ids = homes.map(({ id }) => id);
  if (ids.length === 0) return;
  await tx.delete(listingPhotos).where(inArray(listingPhotos.listingId, ids));
  // Their photos go with them.
  await tx.delete(homeChecks).where(inArray(homeChecks.listingId, ids));
  await tx
    .delete(calendarEntries)
    .where(
      and(
        inArray(calendarEntries.listingId, ids),
        eq(calendarEntries.kind, "block"),
      ),
    );
}

/**
 * "Ana suggested other dates" (offerText in ./exchanges.ts) is the one
 * automatic message with a name in it. It doesn't say who wrote it, so any
 * name that isn't the other member's goes, also one used before a change.
 */
async function forgetNameInMessages(tx: Tx, userId: string): Promise<void> {
  await tx.execute(sql`
    update messages m
    set body = regexp_replace(m.body, '^.+? suggested ', 'A member suggested ')
    from conversations c
    join exchanges e on e.id = c.exchange_id
    left join user_profiles mine on mine.user_id = ${userId}::uuid
    left join user_profiles other
      on other.user_id = case when e.host_id = ${userId}::uuid
        then e.requester_id else e.host_id end
    where c.id = m.conversation_id
      and ${userId}::uuid in (e.host_id, e.requester_id)
      and m.kind = 'system'
      and m.body ~ '^.+ suggested (other dates|settling|a straight)'
      and (starts_with(m.body, mine.display_name || ' suggested ')
        or other.display_name is null
        or not starts_with(m.body, other.display_name || ' suggested '))
  `);
}
