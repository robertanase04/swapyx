"use server";

import {
  acceptExchange,
  declineExchange,
  DomainError,
  requestExchange,
  submitReview,
  withdrawExchange,
} from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { asMember } from "@/modules/auth/server";

/** Anyone can call an action with anything, so every input is checked. */
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new DomainError("INVALID", "Check the form and try again.");
  }
  return result.data;
}

const id = z.uuid();

export async function acceptSwap(exchangeId: string): Promise<ActionResult> {
  return asMember((member) =>
    acceptExchange(getDb(), {
      exchangeId: parse(id, exchangeId),
      hostId: member.id,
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

const requestSchema = z.object({
  hostListingId: id,
  kind: z.enum(["reciprocal", "points"]),
  requesterListingId: id.optional(),
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  message: z.string().max(4000),
});

export async function requestSwap(
  input: z.input<typeof requestSchema>,
): Promise<ActionResult> {
  return asMember((member) =>
    requestExchange(getDb(), {
      ...parse(requestSchema, input),
      requesterId: member.id,
    }),
  );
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
