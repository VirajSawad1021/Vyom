import type { MetadataRoute } from "next";

/** What a phone needs to keep Vyom on a home screen: the name, the colours and the mark. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vyom",
    short_name: "Vyom",
    description: "An AI intelligence layer for small and medium businesses: a clear view across every dimension, so owners can decide with confidence.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
