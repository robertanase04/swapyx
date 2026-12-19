import { calendarEntries, listings, type Database } from "@swapyx/db";
import { and, eq, sql } from "drizzle-orm";
import { nightsBetween, parseDate } from "./dates";
import { DomainError } from "./errors";
import { inTransaction, PG, pgCode, type Executor, type Tx } from "./tx";

/**
 * Listing calendars. Two layers keep a home from being promised twice:
 *
 *  1. Whoever changes a listing's calendar first locks the listing rows
 *     (lockListings), always in id order so two transactions can't wait on
 *     each other in a circle. Changes to one listing then run one at a time.
 *  2. The exclusion constraint calendar_entries_no_overlap refuses any
 *     confirmed entry that overlaps another, even if some code path forgot
 *     step 1. It is the guarantee; step 1 keeps it from being hit often.
 */

export async function lockListings(tx: Tx, listingIds: string[]) {
  const ids = [...new Set(listingIds)].sort();
  const { rows } = await tx.execute<{
    id: string;
    owner_id: string;
    status: string;
  }>(sql`
    select id, owner_id, status from listings
    where id in (${sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
    order by id
    for update
  `);
  return rows;
}

/** Turns a constraint violation into the error the member should see. */
export function rethrowOverlap(error: unknown): never {
  if (pgCode(error) === PG.exclusionViolation) {
    throw new DomainError(
      "DATES_UNAVAILABLE",
      "Those dates were just taken. Pick other dates.",
    );
  }
  throw error;
}

/** Is any confirmed entry overlapping these dates on this listing? */
export async function isAvailable(
  db: Executor,
  listingId: string,
  checkIn: string,
  checkOut: string,
): Promise<boolean> {
  const { rows } = await db.execute<{ taken: boolean }>(sql`
    select exists (
      select 1 from calendar_entries
      where listing_id = ${listingId}
        and status = 'confirmed'
        and period && daterange(${checkIn}::date, ${checkOut}::date, '[)')
    ) as taken
  `);
  return !rows[0]?.taken;
}

/** The owner closes dates on their own home. */
export async function blockDates(
  db: Database,
  input: {
    ownerId: string;
    listingId: string;
    checkIn: string;
    checkOut: string;
  },
): Promise<string> {
  nightsBetween(input.checkIn, input.checkOut);
  return inTransaction(db, async (tx) => {
    const [listing] = await lockListings(tx, [input.listingId]);
    if (!listing || listing.owner_id !== input.ownerId) {
      throw new DomainError("NOT_FOUND", "Listing not found.");
    }
    try {
      const [entry] = await tx
        .insert(calendarEntries)
        .values({
          listingId: input.listingId,
          kind: "block",
          status: "confirmed",
          checkIn: input.checkIn,
          checkOut: input.checkOut,
        })
        .returning({ id: calendarEntries.id });
      return entry!.id;
    } catch (error) {
      rethrowOverlap(error);
    }
  });
}

export async function unblockDates(
  db: Database,
  input: { ownerId: string; entryId: string },
): Promise<void> {
  const updated = await db
    .update(calendarEntries)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(calendarEntries.id, input.entryId),
        eq(calendarEntries.kind, "block"),
        eq(calendarEntries.status, "confirmed"),
        sql`${calendarEntries.listingId} in (select id from ${listings} where owner_id = ${input.ownerId})`,
      ),
    )
    .returning({ id: calendarEntries.id });
  if (updated.length === 0) {
    throw new DomainError("NOT_FOUND", "Blocked dates not found.");
  }
}

/** Busy ranges between two dates, for the calendar on a listing page. */
export async function busyRanges(
  db: Executor,
  listingId: string,
  from: string,
  to: string,
): Promise<{ checkIn: string; checkOut: string }[]> {
  parseDate(from, "from");
  parseDate(to, "to");
  const { rows } = await db.execute<{ check_in: string; check_out: string }>(
    sql`
      select to_char(check_in, 'YYYY-MM-DD') as check_in,
             to_char(check_out, 'YYYY-MM-DD') as check_out
      from calendar_entries
      where listing_id = ${listingId}
        and status = 'confirmed'
        and period && daterange(${from}::date, ${to}::date, '[)')
      order by check_in
    `,
  );
  return rows.map((row) => ({
    checkIn: row.check_in,
    checkOut: row.check_out,
  }));
}
