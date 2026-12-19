import type { Database } from "@swapyx/db";

export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Executor = Database | Tx;

/** Postgres error codes this package reacts to. */
export const PG = {
  uniqueViolation: "23505",
  exclusionViolation: "23P01",
  checkViolation: "23514",
  serializationFailure: "40001",
  deadlockDetected: "40P01",
} as const;

type PgErrorLike = { code?: unknown; constraint?: unknown; cause?: unknown };

/** Drizzle wraps driver errors, so look through the cause chain. */
function findPgError(error: unknown): PgErrorLike | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth++) {
    const candidate = current as PgErrorLike;
    if (typeof candidate.code === "string" && candidate.code.length === 5) {
      return candidate;
    }
    current = candidate.cause;
  }
  return undefined;
}

export function pgCode(error: unknown): string | undefined {
  return findPgError(error)?.code as string | undefined;
}

export function pgConstraint(error: unknown): string | undefined {
  const constraint = findPgError(error)?.constraint;
  return typeof constraint === "string" ? constraint : undefined;
}

/**
 * Runs fn in a transaction and runs it again if Postgres aborted it to
 * break a deadlock or a serialization conflict. fn must not have effects
 * outside the database (send those through the outbox instead).
 */
export async function inTransaction<T>(
  db: Database,
  fn: (tx: Tx) => Promise<T>,
  retries = 4,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.transaction(fn);
    } catch (error) {
      const code = pgCode(error);
      const retryable =
        code === PG.deadlockDetected || code === PG.serializationFailure;
      if (!retryable || attempt >= retries) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, 5 * 2 ** attempt + Math.random() * 10),
      );
    }
  }
}
