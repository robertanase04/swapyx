import {
  conversationParticipants,
  conversations,
  messages,
  type Database,
} from "@swapyx/db";
import { and, eq, sql } from "drizzle-orm";
import { redactContactInfo } from "./contact-filter";
import { DomainError } from "./errors";
import { enqueue } from "./outbox";
import { inTransaction, type Executor, type Tx } from "./tx";

/**
 * Conversations between members. Each exchange has one.
 *
 * Order and unread counts use `seq`, a number from a Postgres sequence, not
 * timestamps: two messages in the same millisecond still have a fixed
 * order, and "read up to 1042" is one number per member. Writers lock the
 * conversation row first, so within a conversation a message with a
 * higher seq is never visible before one with a lower seq.
 */

export type Message = {
  id: string;
  seq: number;
  conversationId: string;
  senderId: string | null;
  kind: "text" | "system";
  body: string;
  redacted: boolean;
  clientId: string | null;
  createdAt: Date;
};

const MAX_LENGTH = 4000;

export async function createConversation(
  tx: Tx,
  input: { exchangeId: string; participantIds: string[] },
): Promise<string> {
  const [conversation] = await tx
    .insert(conversations)
    .values({ exchangeId: input.exchangeId })
    .returning({ id: conversations.id });
  if (!conversation) throw new Error("Conversation insert returned nothing.");
  await tx.insert(conversationParticipants).values(
    input.participantIds.map((userId) => ({
      conversationId: conversation.id,
      userId,
    })),
  );
  return conversation.id;
}

export async function appendMessage(
  tx: Tx,
  values: typeof messages.$inferInsert,
): Promise<{ message: Message; duplicate: boolean }> {
  await tx.execute(
    sql`select 1 from conversations where id = ${values.conversationId} for update`,
  );
  const inserted = await tx
    .insert(messages)
    .values(values)
    .onConflictDoNothing({ target: [messages.senderId, messages.clientId] })
    .returning();

  const message = inserted[0];
  if (!message) {
    // Same sender and client id: the device sent this one before.
    const [existing] = await tx
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.senderId, values.senderId as string),
          eq(messages.clientId, values.clientId as string),
        ),
      );
    if (!existing) throw new Error("Duplicate message vanished.");
    return { message: existing, duplicate: true };
  }

  await tx
    .update(conversations)
    .set({
      lastMessageSeq: sql`greatest(${conversations.lastMessageSeq}, ${message.seq})`,
      lastMessageAt: message.createdAt,
    })
    .where(eq(conversations.id, message.conversationId));

  if (message.senderId) {
    // Your own message is read by you, and un-archives the conversation.
    await tx
      .update(conversationParticipants)
      .set({
        lastReadSeq: sql`greatest(${conversationParticipants.lastReadSeq}, ${message.seq})`,
        lastReadAt: sql`now()`,
      })
      .where(
        and(
          eq(conversationParticipants.conversationId, message.conversationId),
          eq(conversationParticipants.userId, message.senderId),
        ),
      );
  }
  await tx
    .update(conversationParticipants)
    .set({ archivedAt: null })
    .where(eq(conversationParticipants.conversationId, message.conversationId));

  await enqueue(tx, "message.created", {
    messageId: message.id,
    conversationId: message.conversationId,
    senderId: message.senderId,
  });
  return { message, duplicate: false };
}

/**
 * "Request accepted" and the like, shown in the thread to both members.
 * It isn't news to the member who caused it, so they get no unread count,
 * unless something the other member wrote before it is still unread.
 */
export async function postSystemMessage(
  tx: Tx,
  conversationId: string,
  body: string,
  actorId: string | null = null,
): Promise<{ message: Message; duplicate: boolean }> {
  const posted = await appendMessage(tx, {
    conversationId,
    kind: "system",
    body,
  });
  if (actorId) {
    await tx.execute(sql`
      update conversation_participants p set last_read_seq = ${posted.message.seq}
      where p.conversation_id = ${conversationId} and p.user_id = ${actorId}
        and not exists (
          select 1 from messages m
          where m.conversation_id = p.conversation_id
            and m.seq > p.last_read_seq and m.seq < ${posted.message.seq}
            and m.sender_id is distinct from p.user_id
        )
    `);
  }
  return posted;
}

type ConversationAccess = {
  exchangeStatus: string | null;
  otherUserId: string | null;
  blocked: boolean;
};

async function accessFor(
  tx: Executor,
  conversationId: string,
  userId: string,
): Promise<ConversationAccess> {
  const { rows } = await tx.execute<{
    is_participant: boolean;
    exchange_status: string | null;
    other_user_id: string | null;
    blocked: boolean;
  }>(sql`
    select
      exists (select 1 from conversation_participants
              where conversation_id = c.id and user_id = ${userId}) as is_participant,
      e.status as exchange_status,
      other.user_id as other_user_id,
      exists (select 1 from user_blocks b
              where (b.blocker_id = ${userId} and b.blocked_id = other.user_id)
                 or (b.blocker_id = other.user_id and b.blocked_id = ${userId}))
        or exists (select 1 from users u
              where u.id = other.user_id and u.status = 'erased') as blocked
    from conversations c
    left join exchanges e on e.id = c.exchange_id
    left join lateral (
      select user_id from conversation_participants
      where conversation_id = c.id and user_id <> ${userId}
      limit 1
    ) other on true
    where c.id = ${conversationId}
  `);
  const row = rows[0];
  // The same answer for "no such conversation" and "not yours", so ids
  // can't be probed.
  if (!row || !row.is_participant) {
    throw new DomainError("NOT_FOUND", "Conversation not found.");
  }
  return {
    exchangeStatus: row.exchange_status,
    otherUserId: row.other_user_id,
    blocked: row.blocked,
  };
}

const CONTACT_OPEN = new Set(["confirmed", "completed"]);

export function contactDetailsAllowed(exchangeStatus: string | null): boolean {
  return exchangeStatus !== null && CONTACT_OPEN.has(exchangeStatus);
}

/**
 * Sends a message. clientId is generated by the device for each message it
 * composes; sending again with the same one (a retry after a timeout, a
 * double tap) returns the first message instead of writing a second.
 */
export async function sendMessage(
  db: Database,
  input: {
    conversationId: string;
    senderId: string;
    body: string;
    clientId: string;
  },
): Promise<{ message: Message; duplicate: boolean }> {
  const body = input.body.trim();
  if (body.length === 0) {
    throw new DomainError("INVALID", "A message can't be empty.");
  }
  if (body.length > MAX_LENGTH) {
    throw new DomainError(
      "INVALID",
      `A message can be at most ${MAX_LENGTH} characters.`,
    );
  }
  if (input.clientId.length < 8 || input.clientId.length > 64) {
    throw new DomainError("INVALID", "clientId must be 8 to 64 characters.");
  }

  return inTransaction(db, async (tx) => {
    const access = await accessFor(tx, input.conversationId, input.senderId);
    if (access.blocked) {
      throw new DomainError(
        "BLOCKED",
        "You can't message this member any more.",
      );
    }

    const filtered = contactDetailsAllowed(access.exchangeStatus)
      ? { text: body, redacted: false }
      : redactContactInfo(body);

    return appendMessage(tx, {
      conversationId: input.conversationId,
      senderId: input.senderId,
      kind: "text",
      body: filtered.text,
      redacted: filtered.redacted,
      clientId: input.clientId,
    });
  });
}

/**
 * A page of messages, oldest first. Pass the smallest seq you have as
 * beforeSeq to load older ones, or the largest as afterSeq for what came
 * since; hasMore then says whether even newer ones are left.
 * otherReadUpToSeq is how far the other member has read, shown as "Seen";
 * it is null unless both members allow read receipts.
 */
export async function listMessages(
  db: Database,
  input: {
    conversationId: string;
    viewerId: string;
    beforeSeq?: number;
    afterSeq?: number;
    limit?: number;
  },
): Promise<{
  messages: Message[];
  hasMore: boolean;
  otherReadUpToSeq: number | null;
  /** One of them blocked the other, or the other is gone (./erasing.ts):
   *  nobody can write any more. */
  blocked: boolean;
}> {
  const newer = input.afterSeq !== undefined;
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
  const access = await accessFor(db, input.conversationId, input.viewerId);

  const rows = await db
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.conversationId, input.conversationId),
        input.beforeSeq === undefined
          ? undefined
          : sql`${messages.seq} < ${input.beforeSeq}`,
        newer ? sql`${messages.seq} > ${input.afterSeq}` : undefined,
      ),
    )
    .orderBy(newer ? sql`${messages.seq} asc` : sql`${messages.seq} desc`)
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  if (!newer) page.reverse();

  let otherReadUpToSeq: number | null = null;
  if (access.otherUserId) {
    const { rows: receipt } = await db.execute<{
      last_read_seq: string | number;
      allowed: boolean;
    }>(sql`
      select p.last_read_seq,
             coalesce((select read_receipts from user_preferences where user_id = ${input.viewerId}), true)
             and coalesce((select read_receipts from user_preferences where user_id = ${access.otherUserId}), true) as allowed
      from conversation_participants p
      where p.conversation_id = ${input.conversationId} and p.user_id = ${access.otherUserId}
    `);
    if (receipt[0]?.allowed)
      otherReadUpToSeq = Number(receipt[0].last_read_seq);
  }

  return {
    messages: page,
    hasMore,
    otherReadUpToSeq,
    blocked: access.blocked,
  };
}

/** Marks everything up to seq as read. Never moves backwards. */
export async function markRead(
  db: Database,
  input: { conversationId: string; userId: string; upToSeq: number },
): Promise<number> {
  const [row] = await db
    .update(conversationParticipants)
    .set({
      lastReadSeq: sql`greatest(${conversationParticipants.lastReadSeq}, least(${input.upToSeq}::bigint,
        (select last_message_seq from conversations where id = ${input.conversationId})))`,
      lastReadAt: sql`now()`,
    })
    .where(
      and(
        eq(conversationParticipants.conversationId, input.conversationId),
        eq(conversationParticipants.userId, input.userId),
      ),
    )
    .returning({ lastReadSeq: conversationParticipants.lastReadSeq });
  if (!row) throw new DomainError("NOT_FOUND", "Conversation not found.");
  return Number(row.lastReadSeq);
}

export type InboxItem = {
  conversationId: string;
  exchangeId: string | null;
  exchangeStatus: string | null;
  otherUserId: string | null;
  otherName: string | null;
  lastMessageAt: Date | null;
  lastMessagePreview: string | null;
  lastMessageKind: Message["kind"] | null;
  /** Null when the last message came from the system. */
  lastMessageMine: boolean | null;
  unread: number;
};

/** The member's conversations, newest activity first, with unread counts. */
export async function listInbox(
  db: Executor,
  userId: string,
  options: { includeArchived?: boolean; limit?: number } = {},
): Promise<InboxItem[]> {
  const limit = Math.min(options.limit ?? 30, 100);
  const { rows } = await db.execute<{
    conversation_id: string;
    exchange_id: string | null;
    exchange_status: string | null;
    other_user_id: string | null;
    other_name: string | null;
    last_message_at: string | null;
    last_message_preview: string | null;
    last_message_kind: Message["kind"] | null;
    last_message_mine: boolean | null;
    unread: number;
  }>(sql`
    select c.id as conversation_id, c.exchange_id, e.status as exchange_status,
           other.user_id as other_user_id, prof.display_name as other_name,
           c.last_message_at, last.body as last_message_preview,
           last.kind as last_message_kind,
           last.sender_id = ${userId} as last_message_mine,
           (select count(*)::int from messages m
             where m.conversation_id = c.id and m.seq > me.last_read_seq
               and m.sender_id is distinct from ${userId}) as unread
    from conversation_participants me
    join conversations c on c.id = me.conversation_id
    left join exchanges e on e.id = c.exchange_id
    left join lateral (
      select user_id from conversation_participants
      where conversation_id = c.id and user_id <> ${userId} limit 1
    ) other on true
    left join user_profiles prof on prof.user_id = other.user_id
    left join lateral (
      select left(body, 140) as body, kind, sender_id from messages
      where conversation_id = c.id order by seq desc limit 1
    ) last on true
    where me.user_id = ${userId}
      and (${options.includeArchived ?? false} or me.archived_at is null)
    order by c.last_message_at desc nulls last
    limit ${limit}
  `);
  return rows.map((row) => ({
    conversationId: row.conversation_id,
    exchangeId: row.exchange_id,
    exchangeStatus: row.exchange_status,
    otherUserId: row.other_user_id,
    otherName: row.other_name,
    lastMessageAt: row.last_message_at ? new Date(row.last_message_at) : null,
    lastMessagePreview: row.last_message_preview,
    lastMessageKind: row.last_message_kind,
    lastMessageMine: row.last_message_mine,
    unread: Number(row.unread),
  }));
}

/** The number on the Messages tab. */
export async function unreadTotal(
  db: Executor,
  userId: string,
): Promise<number> {
  const { rows } = await db.execute<{ total: number }>(sql`
    select count(*)::int as total
    from conversation_participants me
    join messages m on m.conversation_id = me.conversation_id
    where me.user_id = ${userId}
      and m.seq > me.last_read_seq
      and m.sender_id is distinct from ${userId}
  `);
  return Number(rows[0]?.total ?? 0);
}

/** Hides a conversation until a new message arrives in it. */
export async function archiveConversation(
  db: Database,
  input: { conversationId: string; userId: string },
): Promise<void> {
  const updated = await db
    .update(conversationParticipants)
    .set({ archivedAt: sql`now()` })
    .where(
      and(
        eq(conversationParticipants.conversationId, input.conversationId),
        eq(conversationParticipants.userId, input.userId),
      ),
    )
    .returning({ userId: conversationParticipants.userId });
  if (updated.length === 0) {
    throw new DomainError("NOT_FOUND", "Conversation not found.");
  }
}
