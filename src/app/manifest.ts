import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Quickwash",
    short_name: "Quickwash",
    start_url: "/",
    display: "standalone",
    background_color: "#001943",
    theme_color: "#001943",
    icons: [
      { src: "/brand/badge-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/badge-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
