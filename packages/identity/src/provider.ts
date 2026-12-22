/**
 * What Swapyx needs from a company that checks identity documents. Another
 * one than Stripe means another file like stripe.ts; the pages, the rules
 * and the database stay as they are.
 */
export type ProviderResult = {
  state:
    | "open" // the member hasn't finished
    | "processing"
    | "verified"
    | "failed" // they may try again on the same page
    | "closed"; // can't be used any more
  /** Where the member goes to do or repeat the check. */
  url: string | null;
  /** For a failure: what to tell the member. */
  reason: string | null;
  /** The provider confirmed that photos and details are deleted. */
  deleted: boolean;
};

export type IdentityProvider = {
  /** Kept with each check; never change it. */
  name: string;
  /** Must give the same check when called again with the same checkId. */
  create(input: {
    checkId: string;
    returnUrl: string;
  }): Promise<{ ref: string; url: string }>;
  read(ref: string): Promise<ProviderResult>;
  /** Asks for the deletion of everything the provider keeps for us. */
  deleteData(ref: string): Promise<{ deleted: boolean }>;
};
