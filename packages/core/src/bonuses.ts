import { pointsAccounts, pointsLedger, type Database } from "@swapyx/db";
import { and, asc, eq, gt, isNotNull, lte, sql } from "drizzle-orm";
import { postEntry } from "./points";
import { inTransaction, type Executor } from "./tx";

/**
 * Bonus points last 12 months. The ledger only stores amounts, so what is
 * left of a bonus is worked out by replaying it: points are spent from the
 * bonus that expires first, then from earned and bought points, as the
 * Points Terms promise. Points held for a stay count as spent.
 */
export const BONUS_POINTS = 500;
export const BONUS_MONTHS = 12;

/** The job looks this far back, so a few missed runs lose nothing. */
const LOOKBACK_DAYS = 40;

export function bonusExpiry(from: Date): Date {
  const date = new Date(from);
  date.setUTCMonth(date.getUTCMonth() + BONUS_MONTHS);
  return date;
}

export type BonusLeft = { ledgerId: string; left: number; expiresAt: Date };

/** Every bonus with an end date that has points left, soonest first. */
export async function bonusesLeft(
  db: Executor,
  userId: string,
): Promise<BonusLeft[]> {
  const entries = await db
    .select()
    .from(pointsLedger)
    .where(eq(pointsLedger.userId, userId))
    .orderBy(asc(pointsLedger.createdAt), asc(pointsLedger.id));
  const [account] = await db
    .select({ held: pointsAccounts.held })
    .from(pointsAccounts)
    .where(eq(pointsAccounts.userId, userId));

  const bonuses: BonusLeft[] = [];
  let other = 0;
  const fromBonuses = (amount: number) => {
    for (const bonus of bonuses) {
      const used = Math.min(bonus.left, amount);
      bonus.left -= used;
      amount -= used;
    }
    return amount;
  };
  for (const { id, kind, amount, expiresAt } of entries) {
    if (amount > 0 && expiresAt) {
      bonuses.push({ ledgerId: id, left: amount, expiresAt });
      bonuses.sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());
    } else if (amount > 0) {
      other += amount;
    } else if (kind === "refund") {
      // Bought points going back leave the bonuses alone while they can.
      const rest = Math.max(0, -amount - other);
      other = Math.max(0, other + amount);
      fromBonuses(rest);
    } else {
      other = Math.max(0, other - fromBonuses(-amount));
    }
  }
  fromBonuses(account?.held ?? 0);
  return bonuses.filter(({ left }) => left > 0);
}

/** Bonus points that will expire up to a date, if not spent before. */
export async function pointsExpiringBy(
  db: Executor,
  userId: string,
  by: Date,
  now: Date = new Date(),
): Promise<number> {
  return (await bonusesLeft(db, userId))
    .filter(({ expiresAt }) => expiresAt > now && expiresAt <= by)
    .reduce((sum, { left }) => sum + left, 0);
}

/** Takes back what is left of bonuses past their date. Safe to rerun. */
export async function expireBonuses(
  db: Database,
  now: Date = new Date(),
): Promise<number> {
  const since = new Date(now.getTime() - LOOKBACK_DAYS * 86_400_000);
  const members = await db
    .selectDistinct({ userId: pointsLedger.userId })
    .from(pointsLedger)
    .innerJoin(pointsAccounts, eq(pointsAccounts.userId, pointsLedger.userId))
    .where(
      and(
        isNotNull(pointsLedger.expiresAt),
        lte(pointsLedger.expiresAt, now),
        gt(pointsLedger.expiresAt, since),
        gt(pointsAccounts.available, 0),
        sql`not exists (
          select 1 from points_ledger done
          where done.idempotency_key = 'expiry:' || ${pointsLedger.id}
        )`,
      ),
    );

  let expired = 0;
  for (const { userId } of members) {
    expired += await inTransaction(db, async (tx) => {
      // The lock keeps a spend from slipping in between reading and writing.
      const [account] = await tx
        .select({ available: pointsAccounts.available })
        .from(pointsAccounts)
        .where(eq(pointsAccounts.userId, userId))
        .for("update");
      let available = account?.available ?? 0;
      let taken = 0;
      for (const bonus of await bonusesLeft(tx, userId)) {
        const amount = Math.min(bonus.left, available);
        if (bonus.expiresAt > now || amount === 0) continue;
        const posted = await postEntry(tx, {
          userId,
          kind: "expiry",
          amount: -amount,
          description: "Bonus points expired",
          idempotencyKey: `expiry:${bonus.ledgerId}`,
        });
        if (!posted) continue;
        available -= amount;
        taken += amount;
      }
      return taken;
    });
  }
  return expired;
}
