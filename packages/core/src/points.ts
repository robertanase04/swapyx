import {
  pointsAccounts,
  pointsHolds,
  pointsLedger,
  type Database,
} from "@swapyx/db";
import { and, eq, sql } from "drizzle-orm";
import { DomainError } from "./errors";
import { enqueue } from "./outbox";
import { inTransaction, type Executor, type Tx } from "./tx";

/**
 * The points wallet.
 *
 *   ledger     every credit and debit, append only, with an idempotency key
 *   holds      points set aside for a confirmed stay, one per exchange
 *   accounts   available and held, kept in step with the two above
 *
 * Invariant: for every member, available + held = sum(ledger.amount), and
 * held = sum of their holds still "held". auditPoints() checks it.
 *
 * Every function that changes a balance does it with one conditional
 * UPDATE on the member's account row. Postgres locks that row, so two
 * spends at once run one after the other, and the second sees the first's
 * result: no double spending without any locking code here.
 */

type LedgerKind = (typeof pointsLedger.$inferInsert)["kind"];

export type Balance = { available: number; held: number };

export async function getBalance(
  db: Executor,
  userId: string,
): Promise<Balance> {
  const [row] = await db
    .select({
      available: pointsAccounts.available,
      held: pointsAccounts.held,
    })
    .from(pointsAccounts)
    .where(eq(pointsAccounts.userId, userId));
  return row ?? { available: 0, held: 0 };
}

/**
 * Adds a ledger entry and moves the balance by the same amount. With the
 * same idempotency key a second call changes nothing and returns false.
 * A negative amount larger than the available balance is refused.
 */
export async function postEntry(
  tx: Tx,
  entry: {
    userId: string;
    kind: LedgerKind;
    amount: number;
    description: string;
    idempotencyKey: string;
    exchangeId?: string;
    /** Bonuses only: when what is left of it is taken back. */
    expiresAt?: Date;
  },
): Promise<boolean> {
  if (!Number.isInteger(entry.amount) || entry.amount === 0) {
    throw new DomainError("INVALID", "Amount must be a non-zero integer.");
  }

  const inserted = await tx
    .insert(pointsLedger)
    .values(entry)
    .onConflictDoNothing({ target: pointsLedger.idempotencyKey })
    .returning({ id: pointsLedger.id });
  if (inserted.length === 0) return false;

  if (entry.amount > 0) {
    await tx
      .insert(pointsAccounts)
      .values({ userId: entry.userId, available: entry.amount })
      .onConflictDoUpdate({
        target: pointsAccounts.userId,
        set: { available: sql`${pointsAccounts.available} + ${entry.amount}` },
      });
    return true;
  }

  const debit = -entry.amount;
  const updated = await tx
    .update(pointsAccounts)
    .set({ available: sql`${pointsAccounts.available} - ${debit}` })
    .where(
      and(
        eq(pointsAccounts.userId, entry.userId),
        sql`${pointsAccounts.available} >= ${debit}`,
      ),
    )
    .returning({ userId: pointsAccounts.userId });
  if (updated.length === 0) {
    throw new DomainError("INSUFFICIENT_POINTS", "Not enough points.");
  }
  return true;
}

/** Credit points in a transaction of their own, such as a welcome bonus. */
export function grantPoints(
  db: Database,
  entry: Omit<Parameters<typeof postEntry>[1], "amount"> & { amount: number },
): Promise<boolean> {
  if (entry.amount <= 0) {
    throw new DomainError("INVALID", "A grant must be positive.");
  }
  return inTransaction(db, (tx) => postEntry(tx, entry));
}

/** Sets points aside for an exchange. Fails if they aren't available. */
export async function holdPoints(
  tx: Tx,
  hold: { userId: string; exchangeId: string; amount: number },
): Promise<void> {
  const moved = await tx
    .update(pointsAccounts)
    .set({
      available: sql`${pointsAccounts.available} - ${hold.amount}`,
      held: sql`${pointsAccounts.held} + ${hold.amount}`,
    })
    .where(
      and(
        eq(pointsAccounts.userId, hold.userId),
        sql`${pointsAccounts.available} >= ${hold.amount}`,
      ),
    )
    .returning({ userId: pointsAccounts.userId });
  if (moved.length === 0) {
    throw new DomainError(
      "INSUFFICIENT_POINTS",
      "There aren't enough points for this stay any more.",
    );
  }
  await tx.insert(pointsHolds).values(hold);
}

/** Gives held points back, such as when a confirmed stay is cancelled. */
export async function releaseHold(tx: Tx, exchangeId: string): Promise<number> {
  const released = await tx
    .update(pointsHolds)
    .set({ status: "released" })
    .where(
      and(
        eq(pointsHolds.exchangeId, exchangeId),
        eq(pointsHolds.status, "held"),
      ),
    )
    .returning({ userId: pointsHolds.userId, amount: pointsHolds.amount });

  for (const hold of released) {
    await tx
      .update(pointsAccounts)
      .set({
        available: sql`${pointsAccounts.available} + ${hold.amount}`,
        held: sql`${pointsAccounts.held} - ${hold.amount}`,
      })
      .where(eq(pointsAccounts.userId, hold.userId));
  }
  return released.reduce((sum, hold) => sum + hold.amount, 0);
}

/**
 * Pays the receiver from the other member's hold, at check-in, less the fee,
 * which nobody receives. Safe to call twice: only a hold still "held" is
 * captured, and the ledger keys are fixed.
 */
export async function captureHold(
  tx: Tx,
  capture: {
    exchangeId: string;
    /** The host, or in a swap whoever gets the lesser stay. */
    receiverId: string;
    /** The part of the hold that is the service fee. */
    fee: number;
    description: string;
  },
): Promise<number> {
  const [hold] = await tx
    .update(pointsHolds)
    .set({ status: "captured" })
    .where(
      and(
        eq(pointsHolds.exchangeId, capture.exchangeId),
        eq(pointsHolds.status, "held"),
      ),
    )
    .returning({ userId: pointsHolds.userId, amount: pointsHolds.amount });
  if (!hold) return 0;

  // The payer's points leave their hold and the ledger records the spend.
  await tx
    .update(pointsAccounts)
    .set({ held: sql`${pointsAccounts.held} - ${hold.amount}` })
    .where(eq(pointsAccounts.userId, hold.userId));
  await tx.insert(pointsLedger).values({
    userId: hold.userId,
    kind: "stay_spent",
    amount: -hold.amount,
    exchangeId: capture.exchangeId,
    description: capture.description,
    idempotencyKey: `capture:${capture.exchangeId}:guest`,
  });
  const earned = hold.amount - capture.fee;
  await postEntry(tx, {
    userId: capture.receiverId,
    kind: "hosting_earned",
    amount: earned,
    exchangeId: capture.exchangeId,
    description: capture.description,
    idempotencyKey: `capture:${capture.exchangeId}:host`,
  });
  await enqueue(tx, "points.captured", {
    exchangeId: capture.exchangeId,
    hostId: capture.receiverId,
    guestId: hold.userId,
    amount: earned,
  });
  return hold.amount;
}

export type PointsMismatch = {
  userId: string;
  available: number;
  held: number;
  ledgerSum: number;
  openHolds: number;
};

/** Members whose account disagrees with the ledger or the holds. */
export async function auditPoints(db: Executor): Promise<PointsMismatch[]> {
  const { rows } = await db.execute<PointsMismatch>(sql`
    select a.user_id as "userId", a.available, a.held,
           coalesce(l.total, 0)::int as "ledgerSum",
           coalesce(h.total, 0)::int as "openHolds"
    from points_accounts a
    left join (select user_id, sum(amount) as total from points_ledger group by user_id) l
      on l.user_id = a.user_id
    left join (select user_id, sum(amount) as total from points_holds where status = 'held' group by user_id) h
      on h.user_id = a.user_id
    where a.available + a.held <> coalesce(l.total, 0)
       or a.held <> coalesce(h.total, 0)
  `);
  return rows;
}
