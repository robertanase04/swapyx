/**
 * What a member agrees to before a selfie check (GDPR art. 9(2)(a)). The
 * version is saved with each check: change it whenever the text changes.
 */
export const BIOMETRIC_CONSENT = {
  version: "2026-12-22",
  text: "I agree that Stripe compares my face in a selfie with the photo on my ID, for Swapyx, to confirm that the document is mine. This uses biometric data.",
} as const;

/** How long the provider keeps the photos for us after the last step. */
export const KEEP_PHOTOS_DAYS = 30;
