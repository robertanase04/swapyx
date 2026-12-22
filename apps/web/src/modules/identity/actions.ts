"use server";

import { DomainError, hitRateLimit } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import {
  askForCall,
  deletePhotosNow,
  startSelfieCheck,
  type Identity,
} from "@swapyx/identity";
import type { ActionResult } from "@/lib/action-result";
import { siteUrl } from "@/lib/site-url";
import { asMember } from "@/modules/auth/server";
import { getIdentity, identityIsOn } from "./server";

async function forStart(memberId: string): Promise<Identity> {
  const identity = getIdentity();
  if (!identity || !identityIsOn()) {
    throw new DomainError("NOT_FOUND", "ID checks are off right now.");
  }
  const limit = await hitRateLimit(getDb(), `identity:${memberId}`, 10, 3600);
  if (!limit.allowed) {
    throw new DomainError("INVALID", "Too many tries. Wait an hour.");
  }
  return identity;
}

/** On success, the provider's page to go to. */
export async function startCheck(
  consent: boolean,
): Promise<{ ok: true; url: string } | Extract<ActionResult, { ok: false }>> {
  let url = "";
  const result = await asMember(async (member) => {
    url = await startSelfieCheck(await forStart(member.id), {
      userId: member.id,
      consent: consent === true,
      returnUrl: `${siteUrl()}/account/verification`,
    });
  });
  return result.ok ? { ok: true, url } : result;
}

export async function askForVideoCall(): Promise<ActionResult> {
  return asMember(async (member) =>
    askForCall(await forStart(member.id), member.id),
  );
}

/** Also works while new checks are off: taking back consent always must. */
export async function deletePhotos(): Promise<ActionResult> {
  return asMember(async (member) => {
    const identity = getIdentity();
    if (!identity) {
      throw new DomainError("NOT_FOUND", "Try again later, or write to us.");
    }
    await deletePhotosNow(identity, member.id);
  });
}
