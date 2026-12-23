import * as Sentry from "@sentry/nextjs";

export async function register() {
  // Everything here runs on Node.js, so there is no setup for the edge.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
}

/** Errors no code caught: pages, API routes and server actions. */
export const onRequestError = Sentry.captureRequestError;
