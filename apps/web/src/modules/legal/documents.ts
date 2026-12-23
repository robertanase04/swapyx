import { TERMS_VERSION } from "@swapyx/validation";

/**
 * Every legal document, with the version members accept. Bump `version`
 * (a date) when a document changes in a way members must agree to again;
 * fix typos without bumping it.
 */
export type LegalDocumentId =
  | "terms"
  | "privacy"
  | "cookies"
  | "community"
  | "cancellations"
  | "points"
  | "notice";

export type LegalDocumentMeta = {
  id: LegalDocumentId;
  title: string;
  summary: string;
  href: string;
  version: string;
  /** Members must accept it at sign-up and again after a new version. */
  requiresAcceptance: boolean;
};

export const legalDocuments: Record<LegalDocumentId, LegalDocumentMeta> = {
  terms: {
    id: "terms",
    title: "Terms of Service",
    summary: "The agreement between you and Swapyx, and between members.",
    href: "/legal/terms",
    version: TERMS_VERSION,
    requiresAcceptance: true,
  },
  privacy: {
    id: "privacy",
    title: "Privacy Policy",
    summary: "What we collect, why, who we share it with and your rights.",
    href: "/legal/privacy",
    version: "2026-12-23",
    requiresAcceptance: false,
  },
  cookies: {
    id: "cookies",
    title: "Cookie Policy",
    summary: "The cookies we use and how to control them.",
    href: "/legal/cookies",
    version: "2026-12-22",
    requiresAcceptance: false,
  },
  community: {
    id: "community",
    title: "Community Guidelines",
    summary: "How we treat each other and each other's homes.",
    href: "/legal/community",
    version: "2026-12-21",
    requiresAcceptance: false,
  },
  cancellations: {
    id: "cancellations",
    title: "Cancellation Policy",
    summary: "What happens when plans change before or during a stay.",
    href: "/legal/cancellations",
    version: "2026-12-21",
    requiresAcceptance: false,
  },
  points: {
    id: "points",
    title: "Points Terms",
    summary: "How points are earned, spent, held and when they expire.",
    href: "/legal/points",
    version: "2026-12-22",
    requiresAcceptance: false,
  },
  notice: {
    id: "notice",
    title: "Legal Notice",
    summary: "Who runs Swapyx and how to contact us, including authorities.",
    href: "/legal/notice",
    version: "2026-12-22",
    requiresAcceptance: false,
  },
};

export const documentOrder: LegalDocumentId[] = [
  "terms",
  "privacy",
  "cookies",
  "community",
  "cancellations",
  "points",
  "notice",
];

/** The terms version a member must have accepted to use the app. */
export const currentTermsVersion = legalDocuments.terms.version;

export function formatLegalDate(version: string): string {
  return new Date(`${version}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
