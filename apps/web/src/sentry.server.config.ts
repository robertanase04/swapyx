import * as Sentry from "@sentry/nextjs";
import {
  collectOnlyErrors,
  keepBreadcrumb,
  scrubEvent,
  sentryDsn,
} from "@/lib/error-reporting";

type VercelContext = {
  get?: () => { waitUntil?: (task: Promise<unknown>) => void } | undefined;
};

/**
 * Vercel may pause the server once the answer is sent, with the report still
 * waiting. This asks it to stay up until the report is out.
 */
function sendBeforePause() {
  const context = (globalThis as Record<symbol, unknown>)[
    Symbol.for("@vercel/request-context")
  ] as VercelContext | undefined;
  context?.get?.()?.waitUntil?.(Sentry.flush(2000));
}

Sentry.init({
  dsn: sentryDsn,
  integrations: [
    // Errors we handle are written with console.error, also in the packages,
    // which know nothing about Sentry. Members still felt them: report them.
    Sentry.captureConsoleIntegration({ levels: ["error"] }),
    // No count of visits.
    Sentry.httpIntegration({ sessions: false }),
  ],
  // Adds nothing to our requests to Stripe, Resend and Cloudflare.
  tracePropagationTargets: [],
  // Warnings of Node.js itself, which Vercel writes with console.error, such
  // as "(node:2) Warning: …" about a setting that will change.
  ignoreErrors: [/^\(node:\d+\) /],
  dataCollection: collectOnlyErrors,
  beforeBreadcrumb: keepBreadcrumb,
  beforeSend(event) {
    sendBeforePause();
    return scrubEvent(event);
  },
});
