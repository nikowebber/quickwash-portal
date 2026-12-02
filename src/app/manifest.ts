import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Quickwash",
    short_name: "Quickwash",
    id: "/",
    start_url: "/",
    scope: "/",
    description: "Quickwash jobs, calendar, customers and payments",
    display: "standalone",
    background_color: "#f4f5f8",
    theme_color: "#3a87de",
    icons: [
      { src: "/brand/badge-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/badge-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/badge-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Calendar", url: "/admin/calendar" },
      { name: "New job", url: "/admin/jobs/new" },
      { name: "My jobs (worker)", url: "/worker" },
    ],
  };
}
