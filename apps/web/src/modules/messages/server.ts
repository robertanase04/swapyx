import "server-only";

import {
  getContactDetails,
  listInbox,
  listMessages,
  type Message,
} from "@swapyx/core";
import { conversations, getDb } from "@swapyx/db";
import { eq } from "drizzle-orm";
import { getKnown } from "@/lib/known-server";
import { listSwapsByIds, type Swap } from "@/modules/swaps/server";
import type { ThreadMessage, ThreadPage } from "./index";

export function toThreadMessage(
  message: Message,
  viewerId: string,
  known: (english: string) => string,
): ThreadMessage {
  const mine = message.senderId === viewerId;
  return {
    id: message.id,
    seq: message.seq,
    from: message.kind === "system" ? "system" : mine ? "mine" : "theirs",
    body: message.kind === "system" ? known(message.body) : message.body,
    redacted: message.redacted,
    clientId: mine ? message.clientId : null,
    sentAt: message.createdAt.toISOString(),
  };
}

export type InboxEntry = {
  conversationId: string;
  swap: Swap;
  preview: string;
  previewMine: boolean;
  lastAt: Date | null;
  unread: number;
};

/** The member's conversations, newest activity first. */
export async function getInbox(userId: string): Promise<InboxEntry[]> {
  const items = await listInbox(getDb(), userId, { limit: 100 });
  const swaps = await listSwapsByIds(
    userId,
    items.flatMap((item) => (item.exchangeId ? [item.exchangeId] : [])),
  );
  const known = await getKnown();
  return items.flatMap((item) => {
    const preview = item.lastMessagePreview ?? "";
    const swap = item.exchangeId && swaps.get(item.exchangeId);
    if (!swap) return [];
    return [
      {
        conversationId: item.conversationId,
        swap,
        preview: item.lastMessageKind === "system" ? known(preview) : preview,
        previewMine: item.lastMessageMine ?? false,
        lastAt: item.lastMessageAt,
        unread: item.unread,
      },
    ];
  });
}

/** Throws a NOT_FOUND DomainError when the viewer isn't in it. */
export async function getThreadPage(input: {
  conversationId: string;
  viewerId: string;
  beforeSeq?: number;
  afterSeq?: number;
}): Promise<ThreadPage> {
  const page = await listMessages(getDb(), { ...input, limit: 40 });
  const known = await getKnown();
  return {
    messages: page.messages.map((message) =>
      toThreadMessage(message, input.viewerId, known),
    ),
    hasMore: page.hasMore,
    seenUpTo: page.otherReadUpToSeq,
    blocked: page.blocked,
  };
}

/** The swap a conversation is about, for one of its two members. */
export async function getConversationSwap(
  userId: string,
  conversationId: string,
): Promise<Swap | null> {
  const [row] = await getDb()
    .select({ exchangeId: conversations.exchangeId })
    .from(conversations)
    .where(eq(conversations.id, conversationId));
  if (!row?.exchangeId) return null;
  const swaps = await listSwapsByIds(userId, [row.exchangeId]);
  return swaps.get(row.exchangeId) ?? null;
}

/** Phone and address, once the swap is confirmed; null before that. */
export async function getContactsFor(userId: string, swap: Swap) {
  if (swap.status !== "confirmed" && swap.status !== "completed") return null;
  return getContactDetails(getDb(), {
    exchangeId: swap.id,
    viewerId: userId,
  });
}
