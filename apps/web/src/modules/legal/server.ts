import "server-only";

import { hasAccepted, recordAcceptance, submitReport } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import type { ContentReport } from "@swapyx/validation";
import { siteUrl } from "@/lib/site-url";
import { currentTermsVersion } from "./documents";

export { getPage } from "./pages";

/** `host` is the one the form was sent to: previews have several. */
export function saveReport(
  report: ContentReport & { reporterId?: string | null; ip?: string | null },
  host: string | null,
) {
  const url = new URL(report.targetUrl);
  const ours = [new URL(siteUrl()).host, host];
  return submitReport(getDb(), {
    ...report,
    targetPath: ours.includes(url.host) ? url.pathname : null,
  });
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
