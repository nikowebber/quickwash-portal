import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Photo uploads go one per request; Vercel caps request bodies at 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
