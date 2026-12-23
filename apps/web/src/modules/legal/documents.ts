import { TERMS_VERSION } from "@swapyx/validation";
import type { PublicPage } from "@/i18n/public-pages";

/**
 * Every legal document, with the version members accept. Bump `version`
 * (a date) when a document changes in a way members must agree to again;
 * fix typos without bumping it. Titles and summaries are in the messages
 * (`legal.documents`) and the texts in packages/i18n/pages, by language.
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
  href: PublicPage;
  version: string;
  /** Members must accept it at sign-up and again after a new version. */
  requiresAcceptance: boolean;
};

export const legalDocuments: Record<LegalDocumentId, LegalDocumentMeta> = {
  terms: {
    id: "terms",
    href: "/legal/terms",
    version: TERMS_VERSION,
    requiresAcceptance: true,
  },
  privacy: {
    id: "privacy",
    href: "/legal/privacy",
    version: "2026-12-23",
    requiresAcceptance: false,
  },
  cookies: {
    id: "cookies",
    href: "/legal/cookies",
    version: "2026-12-23",
    requiresAcceptance: false,
  },
  community: {
    id: "community",
    href: "/legal/community",
    version: "2026-12-23",
    requiresAcceptance: false,
  },
  cancellations: {
    id: "cancellations",
    href: "/legal/cancellations",
    version: "2026-12-23",
    requiresAcceptance: false,
  },
  points: {
    id: "points",
    href: "/legal/points",
    version: "2026-12-23",
    requiresAcceptance: false,
  },
  notice: {
    id: "notice",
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
