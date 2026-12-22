import { userPreferences } from "@swapyx/db";
import { describe, expect, it } from "vitest";
import {
  acceptExchange,
  archiveConversation,
  blockMember,
  HIDDEN,
  listInbox,
  listMessages,
  markRead,
  requestExchange,
  sendMessage,
  unreadTotal,
} from "../src";
import { createListing, createUser, day, db, NOTE, NOW } from "./helpers";

let counter = 0;
const clientId = () => `client-${Date.now()}-${counter++}`;

async function thread() {
  const host = await createUser("Host");
  const guest = await createUser("Guest", 5000);
  const listing = await createListing(host.id);
  const r = await requestExchange(db, {
    requesterId: guest.id,
    hostListingId: listing.id,
    kind: "points",
    checkIn: day(30),
    checkOut: day(44),
    message: NOTE,
    now: NOW,
  });
  return { host, guest, ...r };
}

describe("messaging", () => {
  it("opens the conversation with the request note, unread for the host", async () => {
    const { host, guest, conversationId } = await thread();
    const page = await listMessages(db, { conversationId, viewerId: host.id });
    expect(page.messages.map((m) => m.body)).toEqual([NOTE]);
    expect(await unreadTotal(db, host.id)).toBe(1);
    expect(await unreadTotal(db, guest.id)).toBe(0);
  });

  it("hides contact details until the swap is confirmed", async () => {
    const { host, guest, exchangeId, conversationId } = await thread();
    const before = await sendMessage(db, {
      conversationId,
      senderId: guest.id,
      clientId: clientId(),
      body: "My WhatsApp is +40 744 123 456",
    });
    expect(before.message.redacted).toBe(true);
    expect(before.message.body).toContain(HIDDEN);
    expect(before.message.body).not.toContain("744");

    await acceptExchange(db, { exchangeId, memberId: host.id, now: NOW });
    const after = await sendMessage(db, {
      conversationId,
      senderId: host.id,
      clientId: clientId(),
      body: "Great, mine is +351 912 345 678",
    });
    expect(after.message).toMatchObject({
      redacted: false,
      body: "Great, mine is +351 912 345 678",
    });

    const page = await listMessages(db, { conversationId, viewerId: guest.id });
    expect(
      page.messages.filter((m) => m.kind === "system").map((m) => m.body),
    ).toEqual([expect.stringContaining("Swap confirmed")]);
  });

  it("writes a message once however often the device resends it", async () => {
    const { guest, conversationId } = await thread();
    const id = clientId();
    const first = await sendMessage(db, {
      conversationId,
      senderId: guest.id,
      clientId: id,
      body: "Hello?",
    });
    const again = await sendMessage(db, {
      conversationId,
      senderId: guest.id,
      clientId: id,
      body: "Hello?",
    });
    expect(again).toEqual({ message: first.message, duplicate: true });
    const page = await listMessages(db, { conversationId, viewerId: guest.id });
    expect(page.messages.filter((m) => m.body === "Hello?")).toHaveLength(1);
  });

  it("counts unread per conversation and only moves the read mark forward", async () => {
    const { host, guest, conversationId } = await thread();
    for (const body of ["one", "two", "three"]) {
      await sendMessage(db, {
        conversationId,
        senderId: guest.id,
        clientId: clientId(),
        body,
      });
    }
    const [item] = await listInbox(db, host.id);
    expect(item).toMatchObject({
      conversationId,
      unread: 4,
      lastMessagePreview: "three",
      otherName: "Guest",
    });

    const page = await listMessages(db, { conversationId, viewerId: host.id });
    const second = page.messages[1]!.seq;
    expect(
      await markRead(db, { conversationId, userId: host.id, upToSeq: second }),
    ).toBe(second);
    expect(await unreadTotal(db, host.id)).toBe(2);
    // An older device reporting an older position can't un-read messages.
    expect(
      await markRead(db, { conversationId, userId: host.id, upToSeq: 1 }),
    ).toBe(second);
    // Nor can anyone mark messages that don't exist yet.
    const last = page.messages.at(-1)!.seq;
    expect(
      await markRead(db, {
        conversationId,
        userId: host.id,
        upToSeq: 10 ** 12,
      }),
    ).toBe(last);
    expect(await unreadTotal(db, host.id)).toBe(0);
  });

  it("replying marks the conversation read for the sender", async () => {
    const { host, conversationId } = await thread();
    await sendMessage(db, {
      conversationId,
      senderId: host.id,
      clientId: clientId(),
      body: "Welcome!",
    });
    expect(await unreadTotal(db, host.id)).toBe(0);
  });

  it("shows 'seen' only when both members allow read receipts", async () => {
    const { host, guest, conversationId } = await thread();
    const sent = await sendMessage(db, {
      conversationId,
      senderId: guest.id,
      clientId: clientId(),
      body: "Seen?",
    });
    await markRead(db, {
      conversationId,
      userId: host.id,
      upToSeq: sent.message.seq,
    });
    let page = await listMessages(db, { conversationId, viewerId: guest.id });
    expect(page.otherReadUpToSeq).toBe(sent.message.seq);

    await db
      .insert(userPreferences)
      .values({ userId: host.id, readReceipts: false });
    page = await listMessages(db, { conversationId, viewerId: guest.id });
    expect(page.otherReadUpToSeq).toBeNull();
  });

  it("pages back through older messages", async () => {
    const { guest, conversationId } = await thread();
    for (let i = 1; i <= 7; i++) {
      await sendMessage(db, {
        conversationId,
        senderId: guest.id,
        clientId: clientId(),
        body: `m${i}`,
      });
    }
    const first = await listMessages(db, {
      conversationId,
      viewerId: guest.id,
      limit: 3,
    });
    expect(first.messages.map((m) => m.body)).toEqual(["m5", "m6", "m7"]);
    expect(first.hasMore).toBe(true);
    const older = await listMessages(db, {
      conversationId,
      viewerId: guest.id,
      limit: 10,
      beforeSeq: first.messages[0]!.seq,
    });
    expect(older.messages.map((m) => m.body)).toEqual([
      NOTE,
      "m1",
      "m2",
      "m3",
      "m4",
    ]);
    expect(older.hasMore).toBe(false);
  });

  it("keeps strangers out, with the same answer as a missing conversation", async () => {
    const { conversationId } = await thread();
    const stranger = await createUser();
    await expect(
      sendMessage(db, {
        conversationId,
        senderId: stranger.id,
        clientId: clientId(),
        body: "hi",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      listMessages(db, { conversationId, viewerId: stranger.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("stops messages after a block, both ways", async () => {
    const { host, guest, conversationId } = await thread();
    await blockMember(db, { blockerId: guest.id, blockedId: host.id });
    for (const sender of [guest.id, host.id]) {
      await expect(
        sendMessage(db, {
          conversationId,
          senderId: sender,
          clientId: clientId(),
          body: "hi",
        }),
      ).rejects.toMatchObject({ code: "BLOCKED" });
    }
  });

  it("rejects empty and oversized messages", async () => {
    const { guest, conversationId } = await thread();
    for (const body of ["   ", "x".repeat(4001)]) {
      await expect(
        sendMessage(db, {
          conversationId,
          senderId: guest.id,
          clientId: clientId(),
          body,
        }),
      ).rejects.toMatchObject({ code: "INVALID" });
    }
  });

  it("archived conversations come back when a new message arrives", async () => {
    const { host, guest, conversationId } = await thread();
    await archiveConversation(db, { conversationId, userId: host.id });
    expect(
      (await listInbox(db, host.id)).map((i) => i.conversationId),
    ).not.toContain(conversationId);
    await sendMessage(db, {
      conversationId,
      senderId: guest.id,
      clientId: clientId(),
      body: "Still there?",
    });
    expect((await listInbox(db, host.id))[0]?.conversationId).toBe(
      conversationId,
    );
  });
});
