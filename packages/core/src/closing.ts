import { securityEvents, users, type Database } from "@swapyx/db";
import { and, eq, sql } from "drizzle-orm";
import { toDateString } from "./dates";
import { DomainError, isDomainError } from "./errors";
import { cancelExchange, declineExchange, withdrawExchange } from "./exchanges";
import { endOpenHomeChecks } from "./home-checks";
import { enqueue } from "./outbox";
import { inTransaction, type Executor } from "./tx";

/**
 * Closing an account. The profile and homes are hidden at once (everything
 * public asks for users.status = 'active'), and the member can come back
 * for CLOSING_DAYS. packages/billing stops the subscription.
 *
 * Nothing erases the data after that yet. Whatever does must run after the
 * subscription is cancelled at Stripe: deleting the user also deletes the
 * record of it.
 */
export const CLOSING_DAYS = 30;

type OpenSwap = {
  id: string;
  user_id: string;
  is_host: boolean;
  suspended: boolean;
  status: "requested" | "confirmed";
};

/** Open requests and agreed stays nobody has started. */
async function openSwaps(
  db: Executor,
  /** Null for every account that is closing or suspended. */
  userId: string | null,
  today: string,
): Promise<OpenSwap[]> {
  const { rows } = await db.execute<OpenSwap>(sql`
    select e.id, u.id as user_id, e.host_id = u.id as is_host, e.status,
           u.status = 'suspended' as suspended
    from users u
    join exchanges e on u.id in (e.host_id, e.requester_id)
    where ${userId === null ? sql`u.status in ('pending_deletion', 'suspended')` : sql`u.id = ${userId}::uuid`}
      and (e.status = 'requested' or (e.status = 'confirmed' and not exists (
        select 1 from calendar_entries c
        where c.exchange_id = e.id and c.check_in <= ${today}::date
      )))
    order by e.id
  `);
  return rows;
}

/** What closing would end, to show before the member decides. */
export async function closingPreview(
  db: Database,
  userId: string,
  today: string = toDateString(new Date()),
): Promise<{ stays: number; requests: number }> {
  const open = await openSwaps(db, userId, today);
  const stays = open.filter((swap) => swap.status === "confirmed").length;
  return { stays, requests: open.length - stays };
}

export async function closeAccount(
  db: Database,
  input: { userId: string; userAgent?: string | null; now?: Date },
): Promise<void> {
  const now = input.now ?? new Date();
  await inTransaction(db, async (tx) => {
    const closing = await tx
      .update(users)
      .set({
        status: "pending_deletion",
        deleteAfter: new Date(now.getTime() + CLOSING_DAYS * 86_400_000),
      })
      .where(and(eq(users.id, input.userId), eq(users.status, "active")))
      .returning({ id: users.id });
    if (closing.length === 0) {
      throw new DomainError(
        "STATE_CHANGED",
        "Your account is already closing.",
      );
    }
    await tx.insert(securityEvents).values({
      userId: input.userId,
      type: "deletion_requested",
      userAgent: input.userAgent,
    });
    await endOpenHomeChecks(tx, { ownerId: input.userId });
    await enqueue(tx, "account.closing", { userId: input.userId });
  });
  await endSwapsOfClosingAccounts(db, input.userId, now);
}

/**
 * Cancels agreed stays and closes requests of accounts that are closing or
 * suspended. A stay that has started goes on. Runs when that happens and
 * again from the scheduled jobs, for what was left or came in between.
 */
export async function endSwapsOfClosingAccounts(
  db: Database,
  userId: string | null = null,
  now: Date = new Date(),
): Promise<number> {
  const today = toDateString(now);
  let ended = 0;
  for (const swap of await openSwaps(db, userId, today)) {
    const exchangeId = swap.id;
    try {
      if (swap.status === "confirmed") {
        await cancelExchange(db, {
          exchangeId,
          actorId: swap.user_id,
          // The other member reads this: not that they were suspended.
          reason: swap.suspended
            ? "Their Swapyx account is no longer active."
            : "They are closing their Swapyx account.",
          today,
        });
      } else if (swap.is_host) {
        await declineExchange(db, { exchangeId, hostId: swap.user_id });
      } else {
        await withdrawExchange(db, { exchangeId, requesterId: swap.user_id });
      }
      ended++;
    } catch (error) {
      // The other member was quicker, or the stay has just started.
      if (!isDomainError(error)) throw error;
    }
  }
  return ended;
}

/** The member changed their mind. Swaps and payments don't come back. */
export async function reopenAccount(
  db: Database,
  input: { userId: string; userAgent?: string | null },
): Promise<void> {
  await inTransaction(db, async (tx) => {
    const reopened = await tx
      .update(users)
      .set({ status: "active", deleteAfter: null })
      .where(
        and(eq(users.id, input.userId), eq(users.status, "pending_deletion")),
      )
      .returning({ id: users.id });
    if (reopened.length === 0) return; // Another tab was quicker.
    await tx.insert(securityEvents).values({
      userId: input.userId,
      type: "deletion_cancelled",
      userAgent: input.userAgent,
    });
  });
}
