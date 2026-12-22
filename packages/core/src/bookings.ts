import {
  billingCheckouts,
  exchangeOffers,
  exchanges,
  listings,
} from "@swapyx/db";
import { MAX_BOUGHT_NIGHTS, missingPointsPrice } from "@swapyx/validation";
import { and, eq, isNull, sql } from "drizzle-orm";
import { nightsBetween } from "./dates";
import { DomainError } from "./errors";
import { membershipLevel } from "./membership";
import { getBalance, postEntry } from "./points";
import type { Executor, Tx } from "./tx";

/**
 * Points bought for one stay. The guest asks without paying; once the host
 * agrees they have a day to buy what is missing, and the payment confirms
 * the stay. If the stay is cancelled the bought part goes back as money, so
 * bought points never pile up in a wallet.
 */
export const PAY_WITHIN_MS = 24 * 3_600_000;

/** Nights' worth of points bought in the last 12 months and not returned. */
export async function boughtNights(
  db: Executor,
  userId: string,
): Promise<number> {
  const { rows } = await db.execute<{ nights: number }>(sql`
    select coalesce(sum(bought_nights), 0)::float8 as nights
    from billing_checkouts
    where user_id = ${userId}::uuid and status = 'paid'
      and refund_due_at is null and paid_at > now() - interval '12 months'
  `);
  return rows[0]!.nights;
}

/**
 * The points a member lacks for a stay and how many of its nights they pay
 * for. Refuses more nights than a member may buy in a year.
 */
export async function missingFor(
  db: Executor,
  userId: string,
  total: number,
  nights: number,
): Promise<{ points: number; nights: number }> {
  const { available } = await getBalance(db, userId);
  const points = Math.max(0, total - available);
  const missingNights = (nights * points) / total;
  if (points > 0) {
    const before = await boughtNights(db, userId);
    // A hair of tolerance: the sum is of fractions.
    if (before + missingNights > MAX_BOUGHT_NIGHTS + 0.001) {
      throw new DomainError(
        "INSUFFICIENT_POINTS",
        `You can buy points for at most ${MAX_BOUGHT_NIGHTS} nights in 12 months. Choose fewer nights, or earn points by hosting.`,
      );
    }
  }
  return { points, nights: missingNights };
}

/** How many nights the difference in a swap amounts to, at the home the
 *  payer stays in. The service fee doesn't count, as in a points stay. */
export const nightsPaid = (difference: number, perNight: number) =>
  difference / perNight;

/** The host said yes to the dates on the table, by accepting or by
 *  suggesting them. */
export function hostAgreed(
  exchange: { hostId: string; hostAcceptedOffer: number | null },
  offer: { number: number; proposerId: string },
): boolean {
  return (
    offer.proposerId === exchange.hostId ||
    exchange.hostAcceptedOffer === offer.number
  );
}

/** The other member said yes to what is on the table, so this member's yes
 *  settles it. */
export function otherAgreed(
  exchange: {
    hostId: string;
    requesterId: string;
    hostAcceptedOffer: number | null;
  },
  offer: { number: number; proposerId: string },
  memberId: string,
): boolean {
  return memberId === exchange.hostId
    ? offer.proposerId === exchange.requesterId
    : hostAgreed(exchange, offer);
}

export type BookingQuote = {
  offerNumber: number;
  points: number;
  nights: number;
  /** Euro cents. */
  amount: number;
};

/**
 * What a member has to buy to settle a stay the other one agreed to: the
 * guest, or in a swap also a host who gets the better stay.
 */
export async function quoteBooking(
  db: Executor,
  input: {
    exchangeId: string;
    memberId: string;
    membershipRequired?: boolean;
    now?: Date;
  },
): Promise<BookingQuote> {
  const now = input.now ?? new Date();
  const [row] = await db
    .select({ exchange: exchanges, offer: exchangeOffers })
    .from(exchanges)
    .innerJoin(
      exchangeOffers,
      and(
        eq(exchangeOffers.exchangeId, exchanges.id),
        eq(exchangeOffers.number, exchanges.offerNumber),
      ),
    )
    .where(eq(exchanges.id, input.exchangeId));
  if (
    !row ||
    (row.exchange.requesterId !== input.memberId &&
      row.exchange.hostId !== input.memberId)
  ) {
    throw new DomainError("NOT_FOUND", "Request not found.");
  }
  const { exchange, offer } = row;
  if (exchange.status !== "requested" || exchange.expiresAt <= now) {
    throw new DomainError("STATE_CHANGED", "This request is no longer open.");
  }
  const payerId = offer.pointsFromHost ? exchange.hostId : exchange.requesterId;
  if (offer.pointsTotal === 0 || payerId !== input.memberId) {
    throw new DomainError("STATE_CHANGED", "You have no points to pay here.");
  }
  if (!otherAgreed(exchange, offer, input.memberId)) {
    throw new DomainError(
      "STATE_CHANGED",
      offer.pointsFromHost
        ? "The guest hasn't agreed yet."
        : "The host hasn't agreed yet.",
    );
  }
  // The host's payment has to confirm the swap, so nothing may be missing
  // on the guest's side.
  if (
    offer.pointsFromHost &&
    input.membershipRequired &&
    (await membershipLevel(db, exchange.requesterId, now)) !== "full"
  ) {
    throw new DomainError(
      "MEMBERSHIP_REQUIRED",
      "The guest has to pay for their membership first. We'll keep this request open.",
    );
  }
  let nights = nightsBetween(offer.checkIn, offer.checkOut);
  if (exchange.kind === "reciprocal") {
    const [home] = await db
      .select({ perNight: listings.pointsPerNight })
      .from(listings)
      .where(
        eq(
          listings.id,
          offer.pointsFromHost
            ? exchange.requesterListingId!
            : exchange.hostListingId,
        ),
      );
    const agreed = offer.pointsFromHost
      ? exchange.requesterHomePoints
      : exchange.hostHomePoints;
    nights = nightsPaid(
      offer.pointsTotal - offer.pointsFee,
      agreed ?? home!.perNight,
    );
  }
  const missing = await missingFor(
    db,
    input.memberId,
    offer.pointsTotal,
    nights,
  );
  if (missing.points === 0) {
    throw new DomainError(
      "STATE_CHANGED",
      "You have enough points now. Accept to confirm the stay.",
    );
  }
  return {
    ...missing,
    offerNumber: offer.number,
    amount: missingPointsPrice(offer.pointsTotal, missing.points),
  };
}

/**
 * Takes the points bought for a stay back out of the wallet and marks the
 * payment to be refunded; packages/billing then returns the money. They must
 * be available again: release the hold first.
 */
export async function returnBoughtPoints(
  tx: Tx,
  exchangeId: string,
  /** Only this payment; every one for the stay when left out. */
  checkoutId?: string,
): Promise<number> {
  const rows = await tx
    .select()
    .from(billingCheckouts)
    .where(
      and(
        eq(billingCheckouts.exchangeId, exchangeId),
        checkoutId ? eq(billingCheckouts.id, checkoutId) : undefined,
        eq(billingCheckouts.status, "paid"),
        isNull(billingCheckouts.refundDueAt),
      ),
    )
    .for("update");
  let returned = 0;
  for (const row of rows) {
    const points = row.points - row.pointsReversed;
    if (!row.userId || points <= 0) continue;
    await postEntry(tx, {
      userId: row.userId,
      kind: "refund",
      amount: -points,
      description: "Bought points returned as money",
      idempotencyKey: `checkout:${row.id}:returned`,
    });
    await tx
      .update(billingCheckouts)
      .set({ pointsReversed: row.points, refundDueAt: new Date() })
      .where(eq(billingCheckouts.id, row.id));
    returned += points;
  }
  return returned;
}
