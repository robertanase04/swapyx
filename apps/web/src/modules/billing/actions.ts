"use server";

import { DomainError, hitRateLimit } from "@swapyx/core";
import {
  catalog,
  catalogItems,
  openPortal,
  startCheckout,
} from "@swapyx/billing";
import { getDb } from "@swapyx/db";
import { siteUrl } from "@/lib/site-url";
import type { Member } from "@/modules/account";
import { asMember } from "@/modules/auth/server";
import type { BillingPage, CatalogItem, GoToStripe } from "./index";
import { getBilling, getPrices } from "./server";

const pageUrl = (page: BillingPage) => `${siteUrl()}/account/${page}`;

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
    const back = pageUrl(
      catalog[item].kind === "subscription" ? "membership" : "wallet",
    );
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
  });
}
