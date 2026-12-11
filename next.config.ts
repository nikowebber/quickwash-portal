import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Photo uploads go one per request; Vercel caps request bodies at 4.5 MB.
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
    // Keep visited pages for 30s so going back or switching tabs is instant. Saves refresh them right away.
    staleTimes: { dynamic: 30 },
  },
  // The push-alert service worker must never be cached, or phones keep an old copy.
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] }];
  },
};

export default nextConfig;
