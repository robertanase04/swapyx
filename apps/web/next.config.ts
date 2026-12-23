import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: [
    "@swapyx/auth",
    "@swapyx/billing",
    "@swapyx/core",
    "@swapyx/db",
    "@swapyx/flights",
    "@swapyx/i18n",
    "@swapyx/identity",
    "@swapyx/notifications",
    "@swapyx/validation",
  ],
  // The help and legal pages: packages/i18n/pages.
  turbopack: { rules: { "*.md": { type: "text" } } },
  poweredByHeader: false,
  // Tells the browser too where it runs; empty off Vercel. See
  // lib/error-reporting.ts.
  env: { NEXT_PUBLIC_VERCEL_ENV: process.env.VERCEL_ENV ?? "" },
  // The preview app is open to anyone with the link, on test data, so search
  // engines must skip it. The live site stays indexable.
  async headers() {
    if (process.env.VERCEL_ENV !== "preview") return [];
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default withSentryConfig(createNextIntlPlugin()(nextConfig), {
  org: "tanase-robert-eduard-persoana",
  project: "swapyx-web",
  // With the token, a build sends Sentry the source maps, so that an error
  // shows our code instead of the minified one. Builds work without it.
  authToken: process.env.SENTRY_AUTH_TOKEN,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  widenClientFileUpload: true,
  silent: true,
  telemetry: false,
});
