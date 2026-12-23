"use server";

import { DomainError, hitRateLimit, requireMembership } from "@swapyx/core";
import {
  catalogItems,
  endTrial,
  openPortal,
  startBookingCheckout,
  startCheckout,
} from "@swapyx/billing";
import { getDb } from "@swapyx/db";
import { z } from "zod";
import { siteUrl } from "@/lib/site-url";
import type { ActionResult } from "@/lib/action-result";
import type { Member } from "@/modules/account";
import { asMember, asStayingMember } from "@/modules/auth/server";
import type { BillingPage, CatalogItem, GoToStripe } from "./index";
import { getBilling, getPrices, membershipIsRequired } from "./server";

const pageUrl = (page: BillingPage) => `${siteUrl()}/account/${page}`;

/** Runs asMember for a change that ends on a page at Stripe. */
async function goToStripe(
  makeUrl: (member: Member) => Promise<string>,
  run = asStayingMember,
): Promise<GoToStripe> {
  let url = "";
  const result = await run(async (member) => {
    const limit = await hitRateLimit(getDb(), `billing:${member.id}`, 20, 3600);
    if (!limit.allowed) {
      throw new DomainError("INVALID", "Too many tries. Wait an hour.");
    }
    url = await makeUrl(member);
  });
  return result.ok ? { ok: true, url } : result;
}

export async function buy(
  item: CatalogItem,
  immediateAccess: boolean,
): Promise<GoToStripe> {
  return goToStripe(async (member) => {
    const billing = getBilling();
    const prices = await getPrices();
    if (!billing || !prices || !catalogItems.includes(item)) {
      throw new DomainError("NOT_FOUND", "This isn't for sale right now.");
    }
    const back = pageUrl("membership");
    return startCheckout(billing, {
      member,
      item,
      price: prices[item],
      immediateAccess: immediateAccess === true,
      successUrl: (id) => `${back}?checkout=${id}`,
      cancelUrl: back,
    });
  });
}

/**
 * Buys the points missing for a stay the host agreed to. amountShown is the
 * price on screen in cents: at any other price nothing is charged.
 */
export async function payForStay(
  exchangeId: string,
  amountShown: number,
  immediateAccess: boolean,
): Promise<GoToStripe> {
  return goToStripe(async (member) => {
    const billing = getBilling();
    if (!billing) {
      throw new DomainError("NOT_FOUND", "Payments are off right now.");
    }
    if (!z.uuid().safeParse(exchangeId).success) {
      throw new DomainError("NOT_FOUND", "Request not found.");
    }
    if (membershipIsRequired()) {
      await requireMembership(getDb(), member.id, "full");
    }
    const back = `${siteUrl()}/swaps`;
    return startBookingCheckout(billing, {
      member,
      exchangeId,
      amountShown,
      immediateAccess: immediateAccess === true,
      successUrl: (id) => `${back}?checkout=${id}`,
      cancelUrl: back,
    });
  });
}

/** Ends the trial with the first payment, at the price on screen in cents. */
export async function payFirst(amountShown: number): Promise<ActionResult> {
  return asStayingMember(async (member) => {
    const billing = getBilling();
    if (!billing) {
      throw new DomainError("NOT_FOUND", "Payments are off right now.");
    }
    const limit = await hitRateLimit(getDb(), `billing:${member.id}`, 20, 3600);
    if (!limit.allowed) {
      throw new DomainError("INVALID", "Too many tries. Wait an hour.");
    }
    await endTrial(billing, member.id, amountShown);
  });
}

/** Cards, invoices and cancelling, on Stripe's own page. */
export async function manageBilling(from: BillingPage): Promise<GoToStripe> {
  return goToStripe(async (member) => {
    const billing = getBilling();
    if (!billing) {
      throw new DomainError("NOT_FOUND", "Payments are off right now.");
    }
    // "from" comes from the browser: anything unknown goes to the wallet.
    const back = pageUrl(from === "membership" ? "membership" : "wallet");
    return openPortal(billing, member.id, back);
    // Cards, invoices and cancelling stay open to someone who is leaving.
  }, asMember);
}
