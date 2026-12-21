import "server-only";

import { hasAccepted, recordAcceptance, submitReport } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import type { ContentReport } from "@swapyx/validation";
import { currentTermsVersion } from "./documents";

export function saveReport(
  report: ContentReport & { reporterId?: string | null; ip?: string | null },
) {
  return submitReport(getDb(), report);
}

export function acceptCurrentTerms(input: {
  userId: string;
  version: string;
  ip: string | null;
  userAgent: string | null;
}) {
  return recordAcceptance(getDb(), {
    ...input,
    document: "terms",
    expressClauses: true,
  });
}

/** Has the member accepted the Terms now in force? */
export function hasAcceptedCurrentTerms(userId: string) {
  return hasAccepted(getDb(), userId, "terms", currentTermsVersion);
}
