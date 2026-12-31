import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Stocking – מלאי הבית",
    short_name: "Stocking",
    description: "ניהול מלאי הבית, רשימת קניות, מתכונים ומשק הבית – משותף לכל בני הבית.",
    lang: "he",
    dir: "rtl",
    start_url: "/inventory",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F7F6F2",
    theme_color: "#F7F6F2",
    categories: ["productivity", "lifestyle", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: {
      action: "/share",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
    shortcuts: [
      { name: "סריקה", url: "/scan", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "רשימת קניות", url: "/shopping", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
