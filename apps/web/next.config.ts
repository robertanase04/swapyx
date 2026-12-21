import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: [
    "@swapyx/auth",
    "@swapyx/core",
    "@swapyx/db",
    "@swapyx/notifications",
    "@swapyx/validation",
  ],
  poweredByHeader: false,
};

export default nextConfig;
