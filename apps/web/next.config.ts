import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: ["@swapyx/db", "@swapyx/validation"],
  poweredByHeader: false,
};

export default nextConfig;
