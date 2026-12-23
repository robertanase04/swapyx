import * as Sentry from "@sentry/nextjs";
import {
  collectOnlyErrors,
  keepBreadcrumb,
  scrubEvent,
  sentryDsn,
} from "@/lib/error-reporting";

// The first measures speed, the second counts visits. Neither is an error.
const NOT_ERRORS = ["BrowserTracing", "BrowserSession"];

Sentry.init({
  dsn: sentryDsn,
  integrations: (defaults) =>
    defaults.filter(({ name }) => !NOT_ERRORS.includes(name)),
  dataCollection: collectOnlyErrors,
  beforeBreadcrumb: keepBreadcrumb,
  beforeSend: scrubEvent,
});
