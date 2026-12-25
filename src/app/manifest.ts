import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CareerRadar",
    short_name: "CareerRadar",
    start_url: "/",
    display: "standalone",
    // Puts CareerRadar in Android's share list. The Tracker fills its form from it.
    share_target: { action: "/applications", method: "GET", params: { title: "title", text: "text", url: "url" } },
    background_color: "#e7eef7",
    theme_color: "#1f2b6b",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
