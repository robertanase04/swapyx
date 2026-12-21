import { contentReports, legalAcceptances, type Database } from "@swapyx/db";
import type { ContentReport } from "@swapyx/validation";
import { and, eq, sql } from "drizzle-orm";
import { DomainError } from "./errors";
import { enqueue } from "./outbox";
import { inTransaction, type Executor } from "./tx";

/**
 * Records that a member accepted a document version. Accepting the same
 * version twice keeps the first record, which is the one that matters.
 */
export async function recordAcceptance(
  db: Database,
  input: {
    userId: string;
    document: string;
    version: string;
    expressClauses: boolean;
    ip?: string | null;
    userAgent?: string | null;
  },
): Promise<{ acceptedAt: Date }> {
  if (input.document === "terms" && !input.expressClauses) {
    throw new DomainError(
      "INVALID",
      "The Terms need the separate acceptance of the listed clauses.",
    );
  }
  await db
    .insert(legalAcceptances)
    .values({
      userId: input.userId,
      document: input.document,
      version: input.version,
      expressClauses: input.expressClauses,
      ip: input.ip ?? null,
      userAgent: input.userAgent?.slice(0, 500) ?? null,
    })
    .onConflictDoNothing();
  const [row] = await db
    .select({ acceptedAt: legalAcceptances.acceptedAt })
    .from(legalAcceptances)
    .where(
      and(
        eq(legalAcceptances.userId, input.userId),
        eq(legalAcceptances.document, input.document),
        eq(legalAcceptances.version, input.version),
      ),
    );
  return { acceptedAt: row!.acceptedAt };
}

/** False until the member accepted this version: show them the terms. */
export async function hasAccepted(
  db: Executor,
  userId: string,
  document: string,
  version: string,
): Promise<boolean> {
  const { rows } = await db.execute<{ ok: boolean }>(sql`
    select exists (
      select 1 from legal_acceptances
      where user_id = ${userId} and document = ${document} and version = ${version}
    ) as ok
  `);
  return Boolean(rows[0]?.ok);
}

/** Stores a DSA notice and queues the acknowledgement to the reporter. */
export async function submitReport(
  db: Database,
  report: ContentReport & { reporterId?: string | null; ip?: string | null },
): Promise<{ id: string }> {
  return inTransaction(db, async (tx) => {
    const [row] = await tx
      .insert(contentReports)
      .values({
        reporterId: report.reporterId ?? null,
        reporterName: report.reporterName,
        reporterEmail: report.reporterEmail,
        category: report.category,
        targetUrl: report.targetUrl,
        explanation: report.explanation,
        goodFaith: report.goodFaith,
        ip: report.ip ?? null,
      })
      .returning({ id: contentReports.id });
    await enqueue(tx, "report.received", { reportId: row!.id });
    return { id: row!.id };
  });
}

/**
 * Records our decision on a report. The reporter is told, and so is the
 * member whose content it was if we acted (the statement of reasons).
 */
export async function decideReport(
  db: Database,
  input: {
    reportId: string;
    outcome: "actioned" | "no_action";
    decision: string;
  },
): Promise<void> {
  if (input.decision.trim().length < 10) {
    throw new DomainError("INVALID", "Explain the decision.");
  }
  await inTransaction(db, async (tx) => {
    const updated = await tx
      .update(contentReports)
      .set({
        status: input.outcome,
        decision: input.decision.trim(),
        decidedAt: sql`now()`,
      })
      .where(
        and(
          eq(contentReports.id, input.reportId),
          sql`${contentReports.status} in ('received', 'reviewing')`,
        ),
      )
      .returning({ id: contentReports.id });
    if (updated.length === 0) {
      throw new DomainError("STATE_CHANGED", "This report is already decided.");
    }
    await enqueue(tx, "report.decided", {
      reportId: input.reportId,
      outcome: input.outcome,
    });
  });
}

/**
 * Counts one request against a fixed window. Shared by every server
 * instance because it lives in Postgres (the rate_limits table, with keys
 * prefixed "app:" so they never meet Better Auth's own).
 */
export async function hitRateLimit(
  db: Executor,
  key: string,
  max: number,
  windowSeconds: number,
): Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number }> {
  const now = Date.now();
  const windowStart = now - windowSeconds * 1000;
  const { rows } = await db.execute<{
    count: number;
    last_request: string;
  }>(sql`
    insert into rate_limits (id, key, count, last_request)
    values (gen_random_uuid(), ${`app:${key}`}, 1, ${now})
    on conflict (key) do update set
      count = case when rate_limits.last_request <= ${windowStart} then 1
                   else rate_limits.count + 1 end,
      last_request = case when rate_limits.last_request <= ${windowStart} then ${now}
                          else rate_limits.last_request end
    returning count, last_request
  `);
  const row = rows[0]!;
  if (row.count <= max) return { allowed: true };
  const resetsAt = Number(row.last_request) + windowSeconds * 1000;
  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil((resetsAt - now) / 1000)),
  };
}
