import { SERVICE_FEE_PERCENT } from "@swapyx/validation";
import { sql } from "drizzle-orm";
import { takenSql } from "./calendar";
import { toDateString } from "./dates";
import type { Executor } from "./tx";

/**
 * Whether the homes on offer can honour the points members hold.
 *
 * Points are a promise of nights. When members hold more than the homes can
 * take in, people have points and nowhere to spend them. The measure is the
 * one from the simulation behind the points rules: how many months of offered
 * nights it would take to honour every point.
 */

/** From here on something has to be done, first a higher service fee. */
export const COVERAGE_LIMIT_MONTHS = 3;
/** Fewer points than this (some 40 average nights) are a handful of members,
 *  as in the first weeks, and say nothing about the balance. */
export const COVERAGE_MIN_POINTS = 20_000;

const WINDOW_DAYS = 90;
const WINDOW_MONTHS = 3;
/**
 * A calendar is open until its owner closes dates, so free nights overstate
 * what hosts really give for points. The simulation assumes 6 a month for
 * each home; no home counts for more than that.
 */
const NIGHTS_PER_MONTH = 6;

export type PointsCoverage = {
  /** Held by active members, points set aside for a stay included. */
  points: number;
  /** Public homes that take points. */
  homes: number;
  /** Points the homes can take in a month, service fee included. */
  monthlyCapacity: number;
  /** Null when members hold points and no home has a night for them. */
  months: number | null;
  tooHigh: boolean;
};

export async function pointsCoverage(
  db: Executor,
  now: Date = new Date(),
): Promise<PointsCoverage> {
  const today = toDateString(now);
  const { rows } = await db.execute<{
    points: string;
    homes: number;
    offered: string;
  }>(sql`
    with period as (
      select daterange(${today}::date, ${today}::date + ${WINDOW_DAYS}::int, '[)') as days
    ), offered as (
      select l.points_per_night,
             least(${WINDOW_DAYS}::int - coalesce((
               select sum(upper(c.period * p.days) - lower(c.period * p.days))
               from calendar_entries c
               where c.listing_id = l.id and c.period && p.days
                 and ${takenSql("c")}
             ), 0), ${NIGHTS_PER_MONTH * WINDOW_MONTHS}::int) as nights
      from listings l
      join users u on u.id = l.owner_id
      cross join period p
      where l.status = 'published' and l.accepts_points and u.status = 'active'
    )
    select (select coalesce(sum(a.available + a.held), 0)
            from points_accounts a join users u on u.id = a.user_id
            where u.status = 'active') as points,
           (select count(*)::int from offered) as homes,
           (select coalesce(sum(points_per_night * nights), 0) from offered) as offered
  `);
  const row = rows[0]!;
  const points = Number(row.points);
  const monthlyCapacity = Math.round(
    (Number(row.offered) * (1 + SERVICE_FEE_PERCENT / 100)) / WINDOW_MONTHS,
  );
  const months =
    points === 0 ? 0 : monthlyCapacity === 0 ? null : points / monthlyCapacity;
  return {
    points,
    homes: row.homes,
    monthlyCapacity,
    months,
    tooHigh:
      points >= COVERAGE_MIN_POINTS &&
      (months === null || months >= COVERAGE_LIMIT_MONTHS),
  };
}
