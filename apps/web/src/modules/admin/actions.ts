"use server";

import {
  adjustPoints,
  decideHomeCheck,
  DomainError,
  openCase,
  revokeHomeCheck,
} from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { decideCall } from "@swapyx/identity";
import { REPORT_CATEGORIES } from "@swapyx/validation";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { siteUrl } from "@/lib/site-url";
import { asStaff } from "@/modules/auth/server";

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new DomainError("INVALID", "Check the form and try again.");
  }
  return result.data;
}

const answerSchema = z.object({
  id: z.uuid(),
  passed: z.boolean(),
  reason: z.string(),
});
type Answer = z.infer<typeof answerSchema>;

export async function answerHomeCheck(input: Answer): Promise<ActionResult> {
  return asStaff((member) => {
    const { id, ...answer } = parse(answerSchema, input);
    return decideHomeCheck(getDb(), {
      ...answer,
      checkId: id,
      staffId: member.id,
    });
  });
}

export async function answerCall(input: Answer): Promise<ActionResult> {
  return asStaff(() => {
    const { id, ...answer } = parse(answerSchema, input);
    return decideCall(getDb(), { ...answer, checkId: id });
  });
}

export async function unverifyHome(
  listingId: string,
  reason: string,
): Promise<ActionResult> {
  return asStaff((member) =>
    revokeHomeCheck(getDb(), {
      listingId: parse(z.uuid(), listingId),
      reason: parse(z.string(), reason),
      staffId: member.id,
    }),
  );
}

const pointsSchema = z.object({
  memberId: z.uuid(),
  amount: z.number(),
  reason: z.string(),
  requestId: z.uuid(),
});

export async function changePoints(
  input: z.infer<typeof pointsSchema>,
): Promise<ActionResult> {
  return asStaff((member) =>
    adjustPoints(getDb(), {
      ...parse(pointsSchema, input),
      staffId: member.id,
    }),
  );
}

const caseSchema = z.object({
  memberId: z.uuid(),
  listingId: z.uuid().nullable(),
  category: z.enum(REPORT_CATEGORIES),
  explanation: z.string(),
});

/** Opens a case and goes to it, where it is decided like a report. */
export async function startCase(
  input: z.infer<typeof caseSchema>,
): Promise<ActionResult> {
  let reportId = "";
  const result = await asStaff(async (member) => {
    const values = parse(caseSchema, input);
    reportId = await openCase(getDb(), {
      ...values,
      staffId: member.id,
      targetUrl: `${siteUrl()}${
        values.listingId
          ? `/homes/${values.listingId}`
          : `/admin/members/${values.memberId}`
      }`,
    });
  });
  if (result.ok) redirect(`/admin/reports/${reportId}`);
  return result;
}
