"use server";

import { DomainError, hitRateLimit } from "@swapyx/core";
import { catalogItems, openPortal, startCheckout } from "@swapyx/billing";
import { getDb } from "@swapyx/db";
import { siteUrl } from "@/lib/site-url";
import type { Member } from "@/modules/account";
import { asMember } from "@/modules/auth/server";
import type { CatalogItem, GoToStripe } from "./index";
import { getBilling, getPrices } from "./server";

const wallet = () => `${siteUrl()}/account/wallet`;

/** Runs asMember for a change that ends on a page at Stripe. */
async function goToStripe(
  makeUrl: (member: Member) => Promise<string>,
): Promise<GoToStripe> {
  let url = "";
  const result = await asMember(async (member) => {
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
    return startCheckout(billing, {
      member,
      item,
      price: prices[item],
      immediateAccess: immediateAccess === true,
      successUrl: (id) => `${wallet()}?checkout=${id}`,
      cancelUrl: wallet(),
    });
  });
}

/** Cards, invoices and cancelling, on Stripe's own page. */
export async function manageBilling(): Promise<GoToStripe> {
  return goToStripe(async (member) => {
    const billing = getBilling();
    if (!billing) {
      throw new DomainError("NOT_FOUND", "Payments are off right now.");
    }
    return openPortal(billing, member.id, wallet());
  });
}
