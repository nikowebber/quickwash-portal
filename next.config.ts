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
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
      // The booking form can sit inside quickwashct.com (Elementor HTML widget, via /embed.js).
      { source: "/book", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self' https://quickwashct.com https://*.quickwashct.com" }] },
      { source: "/embed.js", headers: [{ key: "Cache-Control", value: "public, max-age=300" }] },
    ];
  },
};

export default nextConfig;
