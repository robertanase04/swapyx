import type Stripe from "stripe";
import type { IdentityProvider, ProviderResult } from "./provider";

type Session = Stripe.Identity.VerificationSession;

/** What went wrong, in words for the member. */
const reasons: Record<string, string> = {
  consent_declined:
    "You chose not to share your photos with Stripe. You can ask for a video call instead.",
  country_not_supported:
    "Documents from this country can't be checked online. Ask for a video call instead.",
  device_not_supported:
    "This device has no camera we can use. Try again on your phone.",
  document_expired: "The document has expired. Use one that is still valid.",
  document_type_not_supported:
    "Use a passport, an ID card or a driving licence.",
  selfie_document_missing_photo:
    "The document has no photo of you. Use another one.",
  selfie_face_mismatch: "The selfie didn't match the photo on the document.",
  under_supported_age: "Swapyx is for adults only.",
};
const OTHER_REASON =
  "The photos couldn't be checked. Try again in good light, with the whole document in view.";

function toResult(session: Session): ProviderResult {
  const code = session.last_error?.code;
  // "abandoned" means they left before the end: nothing was checked.
  const failed = Boolean(code) && code !== "abandoned";
  const state =
    session.status === "verified"
      ? "verified"
      : session.status === "processing"
        ? "processing"
        : session.status === "requires_input"
          ? failed
            ? "failed"
            : "open"
          : "closed";
  return {
    state,
    url: session.url,
    reason: state === "failed" ? (reasons[code!] ?? OTHER_REASON) : null,
    deleted: session.redaction?.status === "redacted",
  };
}

/** Stripe Identity: https://docs.stripe.com/identity */
export function stripeIdentity(stripe: Stripe): IdentityProvider {
  const sessions = stripe.identity.verificationSessions;
  return {
    name: "stripe",
    async create({ checkId, returnUrl }) {
      const session = await sessions.create(
        {
          type: "document",
          options: {
            document: {
              require_matching_selfie: true,
              require_live_capture: true,
            },
          },
          // Our own number for the check, so Stripe learns nothing else.
          client_reference_id: checkId,
          return_url: returnUrl,
        },
        { idempotencyKey: `identity:${checkId}` },
      );
      if (!session.url) throw new Error(`Session ${session.id} has no page.`);
      return { ref: session.id, url: session.url };
    },
    async read(ref) {
      return toResult(await sessions.retrieve(ref));
    },
    async deleteData(ref) {
      const { redaction } = await sessions.retrieve(ref);
      // Already asked for, such as by hand in the dashboard.
      if (redaction) return { deleted: redaction.status === "redacted" };
      return toResult(await sessions.redact(ref));
    },
  };
}

/** The events the webhook endpoint in Stripe should also send. */
export const identityEvents = [
  "identity.verification_session.processing",
  "identity.verification_session.verified",
  "identity.verification_session.requires_input",
  "identity.verification_session.canceled",
  "identity.verification_session.redacted",
] as const satisfies Stripe.WebhookEndpointCreateParams.EnabledEvent[];

/** The check an event is about, or null for an event about something else. */
export function identityEventRef(event: Stripe.Event): string | null {
  return (identityEvents as readonly string[]).includes(event.type)
    ? (event.data.object as Session).id
    : null;
}
