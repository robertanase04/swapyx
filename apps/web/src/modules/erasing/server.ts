import "server-only";

import { deleteCustomer } from "@swapyx/billing";
import { eraseClosedAccounts } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { getStripe } from "@/lib/stripe";
import { photoStorage } from "@/modules/hosting/server";

/**
 * Erases the accounts whose time to come back is over, with what Stripe and
 * the photo storage hold. Unlike removeFiles(), a photo that can't be
 * deleted counts here: the account then waits for the next run.
 */
export function eraseAccountsThatAreDue(): Promise<number> {
  return eraseClosedAccounts(getDb(), {
    eraseElsewhere: async ({ stripeCustomerId, files }) => {
      if (stripeCustomerId) {
        const stripe = getStripe();
        if (!stripe) throw new Error("Stripe is off, so its customer stays.");
        await deleteCustomer(stripe, stripeCustomerId);
      }
      if (files.length > 0) {
        const storage = photoStorage();
        if (!storage) throw new Error("Photo storage is off, so files stay.");
        await storage.remove(files);
      }
    },
  });
}
