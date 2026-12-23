import {
  contentReports,
  listings,
  sessions,
  users,
  type Database,
} from "@swapyx/db";
import type {
  ContentReport,
  ReportCategory,
  ReportMeasure,
} from "@swapyx/validation";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { endSwapsOfClosingAccounts } from "./closing";
import { DomainError } from "./errors";
import { enqueue } from "./outbox";
import { inTransaction, type Executor, type Tx } from "./tx";

/**
 * Reports about members and content, from the notice (DSA art. 16) to our
 * decision with its reasons (art. 17) and taking a measure back. The
 * reported member never learns who reported them.
 */

export type ReportTarget = {
  reportedId: string | null;
  listingId: string | null;
  conversationId: string | null;
};

const NO_TARGET: ReportTarget = {
  reportedId: null,
  listingId: null,
  conversationId: null,
};

/**
 * Who and what a page of the site is about: a home, or a conversation the
 * reporter takes part in. Anyone else's conversation counts as unknown, so
 * that a report never opens messages its sender couldn't read.
 */
async function findTarget(
  db: Executor,
  path: string | null,
  reporterId: string | null,
): Promise<ReportTarget> {
  const match =
    /^\/(homes|messages)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/|$)/i.exec(
      path ?? "",
    );
  if (!match) return NO_TARGET;
  const id = match[2]!;
  if (match[1]!.toLowerCase() === "homes") {
    const [home] = await db
      .select({ ownerId: listings.ownerId })
      .from(listings)
      .where(eq(listings.id, id));
    return home
      ? { ...NO_TARGET, reportedId: home.ownerId, listingId: id }
      : NO_TARGET;
  }
  if (!reporterId) return NO_TARGET;
  const { rows } = await db.execute<{ user_id: string }>(sql`
    select other.user_id
    from conversation_participants mine
    join conversation_participants other
      on other.conversation_id = mine.conversation_id
     and other.user_id <> mine.user_id
    where mine.conversation_id = ${id}::uuid
      and mine.user_id = ${reporterId}::uuid
    limit 1
  `);
  return rows[0]
    ? { ...NO_TARGET, reportedId: rows[0].user_id, conversationId: id }
    : NO_TARGET;
}

/** Stores a notice, and queues the e-mails to the reporter and to us. */
export async function submitReport(
  db: Database,
  report: ContentReport & {
    /** The path of targetUrl, if it is on this site. */
    targetPath?: string | null;
    reporterId?: string | null;
    ip?: string | null;
  },
): Promise<{ id: string }> {
  return inTransaction(db, async (tx) => {
    const reporterId = report.reporterId ?? null;
    const target = await findTarget(tx, report.targetPath ?? null, reporterId);
    const [row] = await tx
      .insert(contentReports)
      .values({
        reporterId,
        reporterName: report.reporterName,
        reporterEmail: report.reporterEmail,
        category: report.category,
        targetUrl: report.targetUrl,
        ...target,
        explanation: report.explanation,
        goodFaith: report.goodFaith,
        ip: report.ip ?? null,
      })
      .returning({ id: contentReports.id });
    await enqueue(tx, "report.received", { reportId: row!.id });
    return { id: row!.id };
  });
}

// ── Deciding ────────────────────────────────────────────────────────────

/** Asked again here, whatever the caller checked before. */
async function requireStaff(tx: Executor, userId: string): Promise<void> {
  const [user] = await tx
    .select({ isStaff: users.isStaff, status: users.status })
    .from(users)
    .where(eq(users.id, userId));
  if (!user?.isStaff || user.status === "suspended") {
    throw new DomainError("FORBIDDEN", "Only the Swapyx team can do this.");
  }
}

async function lockReport(tx: Tx, reportId: string) {
  const [report] = await tx
    .select()
    .from(contentReports)
    .where(eq(contentReports.id, reportId))
    .for("update");
  if (!report) throw new DomainError("NOT_FOUND", "Report not found.");
  return report;
}

/**
 * Hides a home. Requests and agreed stays there go on: if the home isn't
 * real or safe, the account is what has to stop.
 */
async function hideHome(tx: Tx, listingId: string): Promise<void> {
  await tx
    .update(listings)
    .set({
      status: sql`case when ${listings.status} = 'published' then 'paused'::listing_status else ${listings.status} end`,
      // Or a new membership would make it public again.
      membershipPausedAt: null,
      moderationHiddenAt: sql`coalesce(${listings.moderationHiddenAt}, now())`,
      version: sql`${listings.version} + 1`,
    })
    .where(eq(listings.id, listingId));
}

/** Signs the member out everywhere and keeps them out. */
async function suspendAccount(tx: Tx, userId: string): Promise<void> {
  const [member] = await tx
    .select({ isStaff: users.isStaff })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (member?.isStaff) {
    throw new DomainError(
      "FORBIDDEN",
      "This account belongs to the Swapyx team. Remove its staff access first.",
    );
  }
  await tx
    .update(users)
    // Also one that was closing, or closing would be a way out of it.
    .set({ status: "suspended", deleteAfter: null })
    // An erased one has nobody left to keep out.
    .where(and(eq(users.id, userId), ne(users.status, "erased")));
  await tx.delete(sessions).where(eq(sessions.userId, userId));
}

/**
 * Records our decision and carries it out. `measure` is null when we found
 * nothing wrong. After a suspension the caller also stops the member's
 * payments (packages/billing).
 */
export async function decideReport(
  db: Database,
  input: {
    reportId: string;
    staffId: string;
    measure: ReportMeasure | null;
    /** Why. Read by the reported member if we act, or by the reporter. */
    decision: string;
    /** The rule or law that was broken; needed when we act. */
    ground?: string;
    now?: Date;
  },
): Promise<{ suspendedId: string | null }> {
  const { measure } = input;
  const decision = input.decision.trim();
  const ground = input.ground?.trim() ?? "";
  if (decision.length < 20 || decision.length > 3000) {
    throw new DomainError(
      "INVALID",
      "Explain the decision in 20 to 3,000 characters.",
    );
  }
  if (measure && (ground.length < 5 || ground.length > 500)) {
    throw new DomainError("INVALID", "Say which rule or law was broken.");
  }

  const suspendedId = await inTransaction(db, async (tx) => {
    await requireStaff(tx, input.staffId);
    const report = await lockReport(tx, input.reportId);
    if (report.decidedAt) {
      throw new DomainError("STATE_CHANGED", "This report is already decided.");
    }
    if (report.reportedId === input.staffId) {
      throw new DomainError("FORBIDDEN", "This report is about you.");
    }
    if (measure && !report.reportedId) {
      throw new DomainError(
        "INVALID",
        "We don't know which member this is about, so there is nobody to act on.",
      );
    }
    if (measure === "home_hidden") {
      if (!report.listingId) {
        throw new DomainError("INVALID", "This report isn't about a home.");
      }
      await hideHome(tx, report.listingId);
    }
    if (measure === "account_suspended") {
      await suspendAccount(tx, report.reportedId!);
    }
    await tx
      .update(contentReports)
      .set({
        status: measure ? "actioned" : "no_action",
        measure,
        ground: measure ? ground : null,
        decision,
        decidedBy: input.staffId,
        decidedAt: sql`now()`,
      })
      .where(eq(contentReports.id, report.id));
    await enqueue(tx, "report.decided", { reportId: report.id });
    return measure === "account_suspended" ? report.reportedId : null;
  });
  // The timed job does what fails here.
  if (suspendedId) await endSwapsOfClosingAccounts(db, suspendedId, input.now);
  return { suspendedId };
}

/**
 * Takes a measure back, such as after a complaint. A suspended member can
 * sign in again; swaps and payments that ended don't come back. A hidden
 * home stays paused until its owner makes it public.
 */
export async function liftMeasure(
  db: Database,
  input: { reportId: string; staffId: string },
): Promise<void> {
  await inTransaction(db, async (tx) => {
    await requireStaff(tx, input.staffId);
    const report = await lockReport(tx, input.reportId);
    const { measure } = report;
    if (measure !== "home_hidden" && measure !== "account_suspended") {
      throw new DomainError("INVALID", "There is nothing to take back.");
    }
    if (report.liftedAt) {
      throw new DomainError("STATE_CHANGED", "This was already taken back.");
    }
    if (report.reportedId === input.staffId) {
      throw new DomainError("FORBIDDEN", "This report is about you.");
    }
    const column =
      measure === "home_hidden"
        ? contentReports.listingId
        : contentReports.reportedId;
    const target =
      measure === "home_hidden" ? report.listingId : report.reportedId;
    if (!target) {
      throw new DomainError("INVALID", "The home or account no longer exists.");
    }
    // Locks what the measure is on, so that two reports about it can't be
    // taken back at once, each leaving it to the other.
    if (measure === "home_hidden") {
      await tx
        .select({ id: listings.id })
        .from(listings)
        .where(eq(listings.id, target))
        .for("update");
    } else {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, target))
        .for("update");
    }
    const [other] = await tx
      .select({ id: contentReports.id })
      .from(contentReports)
      .where(
        and(
          eq(column, target),
          eq(contentReports.measure, measure),
          isNull(contentReports.liftedAt),
          ne(contentReports.id, report.id),
        ),
      )
      .limit(1);
    if (!other) {
      if (measure === "home_hidden") {
        await tx
          .update(listings)
          .set({
            moderationHiddenAt: null,
            version: sql`${listings.version} + 1`,
          })
          .where(eq(listings.id, target));
      } else {
        await tx
          .update(users)
          .set({ status: "active" })
          .where(and(eq(users.id, target), eq(users.status, "suspended")));
      }
      await enqueue(tx, "report.lifted", { reportId: report.id });
    }
    await tx
      .update(contentReports)
      .set({ liftedAt: sql`now()` })
      .where(eq(contentReports.id, report.id));
  });
}

// ── Reading, for the team ───────────────────────────────────────────────

const OPEN = ["received", "reviewing"] as const;

export type ReportSummary = {
  id: string;
  category: ReportCategory;
  status: (typeof contentReports.$inferSelect)["status"];
  measure: ReportMeasure | null;
  explanation: string;
  reporterName: string;
  reportedName: string | null;
  homeTitle: string | null;
  createdAt: Date;
  decidedAt: Date | null;
  liftedAt: Date | null;
};

/** Open ones with safety first, then the oldest; decided ones newest first. */
export async function listReports(
  db: Executor,
  input: { open: boolean; limit?: number },
): Promise<ReportSummary[]> {
  const order = input.open
    ? sql`${contentReports.category} = 'safety_risk' desc, ${contentReports.createdAt}`
    : sql`${contentReports.decidedAt} desc`;
  return db
    .select({
      id: contentReports.id,
      category: contentReports.category,
      status: contentReports.status,
      measure: contentReports.measure,
      explanation: contentReports.explanation,
      reporterName: contentReports.reporterName,
      reportedName: sql<string | null>`(select p.display_name
        from user_profiles p where p.user_id = ${contentReports.reportedId})`,
      homeTitle: listings.title,
      createdAt: contentReports.createdAt,
      decidedAt: contentReports.decidedAt,
      liftedAt: contentReports.liftedAt,
    })
    .from(contentReports)
    .leftJoin(listings, eq(listings.id, contentReports.listingId))
    .where(
      input.open
        ? inArray(contentReports.status, [...OPEN])
        : sql`${contentReports.decidedAt} is not null`,
    )
    .orderBy(order)
    .limit(input.limit ?? 100);
}

export type ReportedMember = {
  id: string;
  name: string;
  email: string;
  status: (typeof users.$inferSelect)["status"];
  joinedAt: Date;
  verified: boolean;
  publicHomes: number;
  /** What a suspension would cancel. */
  openRequests: number;
  comingStays: number;
};

export type ReportDetail = {
  report: typeof contentReports.$inferSelect;
  /** How many reports this address sent, and how many were unfounded. */
  reporter: { sent: number; unfounded: number };
  member: ReportedMember | null;
  home: {
    id: string;
    title: string;
    city: string;
    description: string;
    status: string;
    hidden: boolean;
    photos: string[];
  } | null;
  /** The last messages of a reported conversation, oldest first. */
  messages: {
    id: string;
    senderId: string | null;
    body: string;
    createdAt: Date;
  }[];
  /** Other reports about the same member, newest first. */
  others: Pick<
    ReportSummary,
    "id" | "category" | "status" | "measure" | "createdAt" | "liftedAt"
  >[];
};

export async function getReport(
  db: Executor,
  reportId: string,
): Promise<ReportDetail | null> {
  const [report] = await db
    .select()
    .from(contentReports)
    .where(eq(contentReports.id, reportId));
  if (!report) return null;

  const { rows: sent } = await db.execute<{ sent: number; unfounded: number }>(
    sql`select count(*)::int as sent,
               count(*) filter (where status = 'no_action')::int as unfounded
        from content_reports where reporter_email = ${report.reporterEmail}`,
  );

  let member: ReportedMember | null = null;
  let others: ReportDetail["others"] = [];
  if (report.reportedId) {
    const { rows } = await db.execute<{
      id: string;
      name: string;
      email: string;
      status: ReportedMember["status"];
      created_at: string;
      verified: boolean;
      homes: number;
      requests: number;
      stays: number;
    }>(sql`
      select u.id, u.email, u.status, u.created_at,
             coalesce(p.display_name, split_part(u.email, '@', 1)) as name,
             exists (select 1 from identity_verifications v
               where v.user_id = u.id and v.kind = 'identity'
                 and v.status = 'verified') as verified,
             (select count(*)::int from listings l
               where l.owner_id = u.id and l.status = 'published') as homes,
             (select count(*)::int from exchanges e
               where u.id in (e.host_id, e.requester_id)
                 and e.status = 'requested' and e.expires_at > now()) as requests,
             (select count(*)::int from exchanges e
               where u.id in (e.host_id, e.requester_id)
                 and e.status = 'confirmed' and not exists (
                   select 1 from calendar_entries c
                   where c.exchange_id = e.id
                     and c.check_in <= current_date)) as stays
      from users u left join user_profiles p on p.user_id = u.id
      where u.id = ${report.reportedId}::uuid
    `);
    const row = rows[0];
    if (row) {
      member = {
        id: row.id,
        name: row.name,
        email: row.email,
        status: row.status,
        joinedAt: new Date(row.created_at),
        verified: row.verified,
        publicHomes: row.homes,
        openRequests: row.requests,
        comingStays: row.stays,
      };
    }
    others = await db
      .select({
        id: contentReports.id,
        category: contentReports.category,
        status: contentReports.status,
        measure: contentReports.measure,
        createdAt: contentReports.createdAt,
        liftedAt: contentReports.liftedAt,
      })
      .from(contentReports)
      .where(
        and(
          eq(contentReports.reportedId, report.reportedId),
          ne(contentReports.id, report.id),
        ),
      )
      .orderBy(sql`${contentReports.createdAt} desc`)
      .limit(20);
  }

  let home: ReportDetail["home"] = null;
  if (report.listingId) {
    const { rows } = await db.execute<NonNullable<ReportDetail["home"]>>(sql`
      select l.id, l.title, l.city, l.description, l.status,
             l.moderation_hidden_at is not null as hidden,
             coalesce((select json_agg(f.card_url order by f.position, f.id)
               from listing_photos f where f.listing_id = l.id), '[]'::json) as photos
      from listings l where l.id = ${report.listingId}::uuid
    `);
    home = rows[0] ?? null;
  }

  let messages: ReportDetail["messages"] = [];
  if (report.conversationId) {
    const { rows } = await db.execute<{
      id: string;
      sender_id: string | null;
      body: string;
      created_at: string;
    }>(sql`
      select id, sender_id, body, created_at from messages
      where conversation_id = ${report.conversationId}::uuid
      order by seq desc limit 200
    `);
    messages = rows.reverse().map((row) => ({
      id: row.id,
      senderId: row.sender_id,
      body: row.body,
      createdAt: new Date(row.created_at),
    }));
  }

  return { report, reporter: sent[0]!, member, home, messages, others };
}
