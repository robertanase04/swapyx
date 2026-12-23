"use server";

import {
  acceptExchange,
  cancelExchange,
  declineExchange,
  DomainError,
  proposeDates,
  requestExchange,
  submitReview,
  withdrawExchange,
} from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { after } from "next/server";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { asMember, asStayingMember } from "@/modules/auth/server";
import {
  getBilling,
  membershipIsRequired,
  settleRefunds,
} from "@/modules/billing/server";
import { requireIdentity } from "@/modules/identity/server";

/** Anyone can call an action with anything, so every input is checked. */
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new DomainError("INVALID", "Check the form and try again.");
  }
  return result.data;
}

const id = z.uuid();

const rules = () => ({
  /** While payments are on, a guest may ask with too few points. */
  mayBuyPoints: getBilling() !== null,
  membershipRequired: membershipIsRequired(),
});

/** offerNumber: the dates on screen, so that only those can be accepted. */
export async function acceptSwap(
  exchangeId: string,
  offerNumber: number,
): Promise<ActionResult> {
  return asStayingMember((member) =>
    acceptExchange(getDb(), {
      exchangeId: parse(id, exchangeId),
      memberId: member.id,
      offerNumber: parse(z.int(), offerNumber),
      ...rules(),
    }),
  );
}

const datesSchema = z.object({
  exchangeId: id,
  offerNumber: z.int(),
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  hostCheckIn: z.iso.date().optional(),
  hostCheckOut: z.iso.date().optional(),
  settleDifference: z.boolean().optional(),
  note: z.string().max(4000),
});

export async function suggestDates(
  input: z.input<typeof datesSchema>,
): Promise<ActionResult> {
  return asStayingMember((member) =>
    proposeDates(getDb(), {
      ...parse(datesSchema, input),
      memberId: member.id,
      ...rules(),
    }),
  );
}

export async function declineSwap(exchangeId: string): Promise<ActionResult> {
  return asMember((member) =>
    declineExchange(getDb(), {
      exchangeId: parse(id, exchangeId),
      hostId: member.id,
    }),
  );
}

export async function withdrawSwap(exchangeId: string): Promise<ActionResult> {
  return asMember((member) =>
    withdrawExchange(getDb(), {
      exchangeId: parse(id, exchangeId),
      requesterId: member.id,
    }),
  );
}

/** Cancels a confirmed swap; money paid for its points starts back at once. */
export async function cancelSwap(
  exchangeId: string,
  reason: string,
): Promise<ActionResult> {
  return asMember(async (member) => {
    await cancelExchange(getDb(), {
      exchangeId: parse(id, exchangeId),
      actorId: member.id,
      reason: parse(z.string().max(1000), reason),
    });
    after(settleRefunds);
  });
}

const requestSchema = z.object({
  hostListingId: id,
  kind: z.enum(["reciprocal", "points"]),
  requesterListingId: id.optional(),
  settleDifference: z.boolean().optional(),
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  message: z.string().max(4000),
});

export async function requestSwap(
  input: z.input<typeof requestSchema>,
): Promise<ActionResult> {
  return asStayingMember(async (member) => {
    await requireIdentity(member.id);
    await requestExchange(getDb(), {
      ...parse(requestSchema, input),
      requesterId: member.id,
      ...rules(),
    });
  });
}

const stars = z.int().min(1).max(5).optional();
const reviewSchema = z.object({
  exchangeId: id,
  rating: z.int().min(1).max(5),
  ratings: z.object({
    accuracy: stars,
    cleanliness: stars,
    workspace: stars,
    care: stars,
    houseRules: stars,
    communication: stars,
  }),
  body: z.string().max(2000),
  privateNote: z.string().max(1000),
});

export async function sendReview(
  input: z.input<typeof reviewSchema>,
): Promise<ActionResult> {
  return asMember((member) =>
    submitReview(getDb(), {
      ...parse(reviewSchema, input),
      authorId: member.id,
    }),
  );
}
