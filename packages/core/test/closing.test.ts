import { exchanges, securityEvents, users } from "@swapyx/db";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  acceptExchange,
  closeAccount,
  closingPreview,
  endSwapsOfClosingAccounts,
  getBalance,
  reopenAccount,
  requestExchange,
} from "../src";
import { createListing, createUser, day, db, NOTE, NOW } from "./helpers";

const request = async (
  guestId: string,
  hostId: string,
  start: number,
  accept: boolean,
) => {
  const home = await createListing(hostId);
  const { exchangeId } = await requestExchange(db, {
    kind: "points",
    requesterId: guestId,
    hostListingId: home.id,
    checkIn: day(start),
    checkOut: day(start + 10),
    message: NOTE,
    now: NOW,
  });
  if (accept) {
    await acceptExchange(db, { exchangeId, memberId: hostId, now: NOW });
  }
  return exchangeId;
};

const statuses = async (ids: string[]) => {
  const rows = await db
    .select()
    .from(exchanges)
    .where(inArray(exchanges.id, ids));
  return ids.map((id) => rows.find((row) => row.id === id)!.status);
};

const load = async (id: string) =>
  (await db.select().from(users).where(eq(users.id, id)))[0]!;

describe("closing an account", () => {
  it("ends what hasn't started, gives points back, and can be undone", async () => {
    const leaving = await createUser("Greta", 5000);
    const other = await createUser("Ana", 5000);
    const before = (await getBalance(db, other.id)).available;
    const ids = [
      await request(leaving.id, other.id, 2, true),
      await request(leaving.id, other.id, 30, true),
      await request(other.id, leaving.id, 30, true),
      await request(leaving.id, other.id, 50, false),
      await request(other.id, leaving.id, 50, false),
    ];
    expect(await closingPreview(db, leaving.id, day(3))).toEqual({
      stays: 2,
      requests: 2,
    });

    // The first stay started yesterday.
    const now = new Date(NOW.getTime() + 3 * 86_400_000);
    await closeAccount(db, { userId: leaving.id, now });
    expect(await statuses(ids)).toEqual([
      "confirmed",
      "cancelled",
      "cancelled",
      "withdrawn",
      "declined",
    ]);
    expect((await getBalance(db, other.id)).available).toBe(before);
    expect(await load(leaving.id)).toMatchObject({
      status: "pending_deletion",
      deleteAfter: new Date("2027-02-12T10:00:00.000Z"),
    });
    await expect(
      closeAccount(db, { userId: leaving.id, now: NOW }),
    ).rejects.toMatchObject({ code: "STATE_CHANGED" });

    await reopenAccount(db, { userId: leaving.id });
    await reopenAccount(db, { userId: leaving.id });
    expect(await load(leaving.id)).toMatchObject({
      status: "active",
      deleteAfter: null,
    });
    const events = await db
      .select({ type: securityEvents.type })
      .from(securityEvents)
      .where(eq(securityEvents.userId, leaving.id));
    expect(events.map((event) => event.type).sort()).toEqual([
      "deletion_cancelled",
      "deletion_requested",
    ]);
  });

  it("lets the job end what came in between, and nobody else's", async () => {
    const leaving = await createUser("Greta", 5000);
    const other = await createUser("Ana", 5000);
    const third = await createUser("Mira", 5000);
    await closeAccount(db, { userId: leaving.id, now: NOW });
    const ids = [
      await request(other.id, leaving.id, 30, false),
      await request(third.id, other.id, 30, true),
    ];
    expect(await endSwapsOfClosingAccounts(db, null, NOW)).toBe(1);
    expect(await statuses(ids)).toEqual(["declined", "confirmed"]);
  });
});
