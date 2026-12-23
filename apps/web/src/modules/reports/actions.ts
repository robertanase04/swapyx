"use server";

import { decideReport, DomainError, liftMeasure } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { REPORT_MEASURES } from "@swapyx/validation";
import { after } from "next/server";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { asStaff } from "@/modules/auth/server";
import {
  settleClosedSubscriptions,
  settleRefunds,
} from "@/modules/billing/server";

const decisionSchema = z.object({
  reportId: z.uuid(),
  measure: z.enum(REPORT_MEASURES).nullable(),
  decision: z.string(),
  ground: z.string(),
});

export async function decide(
  input: z.infer<typeof decisionSchema>,
): Promise<ActionResult> {
  return asStaff(async (member) => {
    const parsed = decisionSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError("INVALID", "Choose what to do about it.");
    }
    const { suspendedId } = await decideReport(getDb(), {
      ...parsed.data,
      staffId: member.id,
    });
    if (suspendedId) {
      after(async () => {
        await settleClosedSubscriptions(suspendedId);
        await settleRefunds();
      });
    }
  });
}

export async function takeBack(reportId: string): Promise<ActionResult> {
  return asStaff(async (member) => {
    if (!z.uuid().safeParse(reportId).success) {
      throw new DomainError("NOT_FOUND", "Report not found.");
    }
    await liftMeasure(getDb(), { reportId, staffId: member.id });
  });
}
