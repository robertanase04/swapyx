import { outboxEvents, type Database } from "@swapyx/db";
import { sql } from "drizzle-orm";
import { inTransaction, type Executor } from "./tx";

export type OutboxTopic =
  | "exchange.requested"
  | "exchange.dates_proposed"
  | "exchange.awaiting_payment"
  | "exchange.payment_returned"
  | "exchange.confirmed"
  | "exchange.declined"
  | "exchange.withdrawn"
  | "exchange.expired"
  | "exchange.cancelled"
  | "exchange.completed"
  | "message.created"
  | "points.captured"
  | "review.submitted"
  | "review.published"
  | "review.responded"
  | "report.received"
  | "report.decided"
  | "report.lifted"
  | "identity.call_requested"
  | "identity.decided"
  | "contract.withdrawn"
  | "contract.withdrawal_applied"
  | "home_check.submitted"
  | "home_check.decided"
  | "membership.homes_hidden"
  | "account.closing";

/** Call inside the transaction that makes the change. */
export async function enqueue(
  tx: Executor,
  topic: OutboxTopic,
  payload: Record<string, unknown>,
): Promise<void> {
  await tx.insert(outboxEvents).values({ topic, payload });
}

export type OutboxEvent = {
  id: number;
  topic: string;
  payload: Record<string, unknown>;
  attempts: number;
};

const MAX_ATTEMPTS = 8;

/**
 * Delivers up to `limit` pending events. Workers running at once each take
 * different rows (SKIP LOCKED), so an event is handled by one of them.
 * Delivery is at least once: a handler must be safe to run twice for the
 * same event id. A failed event is retried later with backoff, up to
 * MAX_ATTEMPTS, then left for a person to look at.
 */
export async function processOutbox(
  db: Database,
  handler: (event: OutboxEvent) => Promise<void>,
  limit = 50,
): Promise<{ delivered: number; failed: number }> {
  return inTransaction(db, async (tx) => {
    const { rows } = await tx.execute<{
      id: string | number;
      topic: string;
      payload: Record<string, unknown>;
      attempts: number;
    }>(sql`
      select id, topic, payload, attempts
      from outbox_events
      where processed_at is null
        and available_at <= now()
        and attempts < ${MAX_ATTEMPTS}
      order by id
      limit ${limit}
      for update skip locked
    `);

    let delivered = 0;
    let failed = 0;
    for (const row of rows) {
      const event = { ...row, id: Number(row.id) };
      try {
        await handler(event);
        await tx.execute(
          sql`update outbox_events set processed_at = now(), attempts = attempts + 1 where id = ${event.id}`,
        );
        delivered++;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await tx.execute(sql`
          update outbox_events
          set attempts = attempts + 1,
              last_error = ${message.slice(0, 500)},
              available_at = now() + (interval '30 seconds' * power(2, attempts))
          where id = ${event.id}
        `);
        failed++;
      }
    }
    return { delivered, failed };
  });
}
