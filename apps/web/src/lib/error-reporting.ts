import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";

/**
 * What both halves of the site tell Sentry: errors, and nothing that says who
 * ran into them. The Privacy Policy describes this, so change them together.
 * Tracing, session replay and visit counts stay off: the first two keep data
 * in the visitor's browser, which would need a consent banner.
 */

// Only lets a browser send errors in, so it isn't a secret.
const DSN =
  "https://a5fdc47ec42c76f3d457c1009f55c48c@o4512650261692416.ingest.de.sentry.io/4512650270998608";

/** Reports go out from Vercel only, unless a developer sets an address. */
export const sentryDsn =
  process.env.NEXT_PUBLIC_SENTRY_DSN ||
  (process.env.NEXT_PUBLIC_VERCEL_ENV ? DSN : undefined);

export const collectOnlyErrors = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { allow: ["user-agent"] }, response: false },
  httpBodies: [],
  urlQueryParams: false,
  databaseQueryData: false,
  stackFrameVariables: false,
};

const EMAIL = /[^\s"'<>()=:,;/\\]+@[^\s"'<>()=:,;/\\]+\.[a-z]{2,}/gi;
// Sign-in links and the like carry their secret after the "?".
const AFTER_PATH = /((?:https?:\/)?\/[^\s?#"']*)[?#][^\s"')]*/g;
// Drizzle ends a failed query with the values that were in it.
const QUERY_VALUES = /\nparams: [\s\S]*$/;

export function scrubText(text: string): string {
  return text
    .replace(QUERY_VALUES, "\nparams: [removed]")
    .replace(AFTER_PATH, "$1")
    .replace(EMAIL, "[email]");
}

function scrubDeep<T>(value: T): T {
  if (typeof value === "string") return scrubText(value) as T;
  if (Array.isArray(value)) return value.map(scrubDeep) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, scrubDeep(item)]),
    ) as T;
  }
  return value;
}

/** For `beforeSend`: takes personal data out of an error. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  // The raw arguments of console.error, with every field of the error. Only
  // the text in front is worth keeping: it says what we were doing.
  const logged = event.extra?.arguments;
  event.extra = { ...event.extra };
  delete event.extra.arguments;
  if (Array.isArray(logged) && logged.length > 1) {
    if (typeof logged[0] === "string") event.extra.doing = logged[0];
  }
  delete event.user;
  delete event.server_name;
  if (event.message) event.message = scrubText(event.message);
  if (event.transaction) event.transaction = scrubText(event.transaction);
  for (const exception of event.exception?.values ?? []) {
    // Our JSON log lines have no type: name them after their event, such as
    // "billing.refund_failed", or Sentry titles them with minified code.
    exception.type ||= /"event":"([\w.]+)"/.exec(exception.value ?? "")?.[1];
    if (exception.value) exception.value = scrubText(exception.value);
  }
  event.request = scrubDeep(event.request);
  event.contexts = scrubDeep(event.contexts);
  event.extra = scrubDeep(event.extra);
  event.breadcrumbs = scrubDeep(event.breadcrumbs);
  return event;
}

/**
 * For `beforeBreadcrumb`: keeps the pages and requests before an error. The
 * log can hold whole e-mails, and clicks the names on the buttons.
 */
export function keepBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  const { category } = breadcrumb;
  if (category === "console" || category?.startsWith("ui.")) return null;
  return breadcrumb;
}
