import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: [
    "@swapyx/auth",
    "@swapyx/billing",
    "@swapyx/core",
    "@swapyx/db",
    "@swapyx/i18n",
    "@swapyx/identity",
    "@swapyx/notifications",
    "@swapyx/validation",
  ],
  poweredByHeader: false,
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

export default createNextIntlPlugin()(nextConfig);
