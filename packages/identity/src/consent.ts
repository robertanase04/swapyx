/**
 * What a member agrees to before a selfie check (GDPR art. 9(2)(a)). The
 * text is "consent" under "identity" in packages/i18n/messages. The version
 * is saved with each check: change it whenever the text changes.
 */
export const BIOMETRIC_CONSENT = {
  version: "2026-12-22",
} as const;

/** How long the provider keeps the photos for us after the last step. */
export const KEEP_PHOTOS_DAYS = 30;
