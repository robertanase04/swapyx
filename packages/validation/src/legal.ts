import { z } from "zod";

/** What a report is about. Shown as choices on the report form. */
export const REPORT_CATEGORIES = [
  "scam_or_fraud",
  "fake_listing",
  "safety_risk",
  "harassment_or_hate",
  "discrimination",
  "illegal_content",
  "intellectual_property",
  "privacy_violation",
  "other_rules_breach",
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const reportCategoryLabels: Record<ReportCategory, string> = {
  scam_or_fraud: "Scam, fraud or a request for money",
  fake_listing: "Fake or misleading listing or profile",
  safety_risk: "Safety risk",
  harassment_or_hate: "Harassment, threats or hate",
  discrimination: "Discrimination",
  illegal_content: "Other illegal content",
  intellectual_property: "Copyright or trademark infringement",
  privacy_violation: "Someone's personal data shared without consent",
  other_rules_breach: "Breaks the Community Guidelines in another way",
};

/** What we can do about a report, from the mildest to the hardest. */
export const REPORT_MEASURES = [
  "warning",
  "home_hidden",
  "account_suspended",
] as const;

export type ReportMeasure = (typeof REPORT_MEASURES)[number];

/**
 * Body of POST /api/v1/reports: a notice under article 16 of the Digital
 * Services Act. It needs where the content is, why it is a problem, who
 * sends it and a statement of good faith.
 */
export const contentReportSchema = z.object({
  category: z.enum(REPORT_CATEGORIES, { error: "Choose what this is about." }),
  targetUrl: z
    .string({ error: "Paste the link to the listing, profile or message." })
    .trim()
    .max(2000, "That link is too long.")
    .pipe(z.url("Paste a full link, starting with https://.")),
  explanation: z
    .string({ error: "Tell us what is wrong." })
    .trim()
    .min(20, "Please explain in at least 20 characters.")
    .max(5000, "Keep it under 5,000 characters."),
  reporterName: z
    .string({ error: "Enter your name." })
    .trim()
    .min(1, "Enter your name.")
    .max(100, "Keep your name under 100 characters."),
  reporterEmail: z
    .string({ error: "Enter your email address." })
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email("Enter a valid email address.")),
  goodFaith: z.literal(true, {
    error: "Confirm that the report is accurate and made in good faith.",
  }),
});

export type ContentReport = z.infer<typeof contentReportSchema>;

/**
 * The Terms of Service in force. Members must accept this version to use
 * the app; a new date asks everyone again.
 */
export const TERMS_VERSION = "2026-12-22";

/** Body of POST /api/v1/me/legal-acceptances. */
export const termsAcceptanceSchema = z.object({
  version: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  acceptTerms: z.literal(true, {
    error: "Accept the Terms of Service to continue.",
  }),
  /** Civil Code art. 1203: the standard clauses listed in the Terms. */
  acceptExpressClauses: z.literal(true, {
    error: "Accept the clauses listed to continue.",
  }),
});

export type TermsAcceptance = z.infer<typeof termsAcceptanceSchema>;
