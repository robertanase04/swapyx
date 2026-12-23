"use server";

import {
  closeWithdrawal,
  matchWithdrawal,
  sendWithdrawal,
  withdrawFromContract,
} from "@swapyx/billing";
import { DomainError, hitRateLimit, isDomainError } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { getKnown } from "@/lib/known-server";
import { asStaff, getMember } from "@/modules/auth/server";
import {
  getBilling,
  settleRefunds,
  settleWithdrawn,
} from "@/modules/billing/server";
import { deliverMail } from "@/modules/notifications/server";
import { withdrawalSchema, type Withdrawal } from "./schema";

/** Ends the contract, sends the money and then the confirmation. */
function finish() {
  after(async () => {
    await settleWithdrawn();
    await settleRefunds();
    await deliverMail();
  });
}

/**
 * The confirmed withdrawal. Open to anyone: a member who can't sign in, or
 * who hasn't accepted the newest Terms, keeps this right.
 */
export async function withdraw(
  input: Withdrawal,
): Promise<
  { ok: true; submittedAt: string } | Extract<ActionResult, { ok: false }>
> {
  try {
    const parsed = withdrawalSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(
        "INVALID",
        "Check your name, e-mail address and purchase.",
      );
    }
    const member = await getMember();
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
    const limit = await hitRateLimit(
      getDb(),
      `withdraw:${member?.id ?? ip ?? "unknown"}`,
      10,
      3600,
    );
    if (!limit.allowed) {
      throw new DomainError("INVALID", "Too many tries. Wait an hour.");
    }

    const { checkoutId, details, ...who } = parsed.data;
    const statement = { ...who, locale: await getLocale() };
    const billing = getBilling();
    let sent: { submittedAt: Date };
    if (checkoutId !== null) {
      if (!member || !billing) {
        throw new DomainError("FORBIDDEN", "Sign in again to do this.");
      }
      sent = await withdrawFromContract(billing, {
        ...statement,
        userId: member.id,
        checkoutId,
      });
    } else {
      sent = await sendWithdrawal(getDb(), {
        ...statement,
        userId: member?.id ?? null,
        details,
      });
    }
    finish();
    return { ok: true, submittedAt: sent.submittedAt.toISOString() };
  } catch (error) {
    const known = await getKnown();
    if (isDomainError(error)) return { ok: false, error: known(error.message) };
    console.error("Withdrawal failed", error);
    return { ok: false, error: known("Something went wrong. Try again.") };
  }
}

const idSchema = z.uuid();

/** Our team found the purchase a withdrawal is about. */
export async function match(
  withdrawalId: string,
  checkoutId: string,
): Promise<ActionResult> {
  return asStaff(async (member) => {
    const billing = getBilling();
    if (
      !billing ||
      !idSchema.safeParse(withdrawalId).success ||
      !idSchema.safeParse(checkoutId).success
    ) {
      throw new DomainError("NOT_FOUND", "This withdrawal is already handled.");
    }
    await matchWithdrawal(billing, {
      withdrawalId,
      checkoutId,
      staffId: member.id,
    });
    finish();
  });
}

export async function closeByHand(
  withdrawalId: string,
  note: string,
): Promise<ActionResult> {
  return asStaff(async (member) => {
    if (!idSchema.safeParse(withdrawalId).success) {
      throw new DomainError("NOT_FOUND", "This withdrawal is already handled.");
    }
    await closeWithdrawal(getDb(), {
      withdrawalId,
      staffId: member.id,
      note: z.string().max(2000).parse(note),
    });
  });
}
