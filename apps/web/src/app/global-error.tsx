"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/**
 * The last resort, when even the layout broke. It can't count on the styles
 * or the translations, which come from the layout.
 */
export default function GlobalError({ error }: { error: unknown }) {
  useEffect(() => {
    if (error instanceof Error && "digest" in error) return;
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          margin: "20vh auto",
          maxWidth: "24rem",
          padding: "0 1.25rem",
        }}
      >
        <title>Swapyx</title>
        <h1>This page isn&apos;t working</h1>
        <p>Something broke on our side. Try again in a moment.</p>
        <button type="button" onClick={() => window.location.reload()}>
          Try again
        </button>
      </body>
    </html>
  );
}
