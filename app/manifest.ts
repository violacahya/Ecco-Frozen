import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ecco Frozen Food — Portal Mitra",
    short_name: "Ecco Frozen Food",
    description:
      "Distributor frozen food B2B: katalog grosir, pemesanan, dan pemantauan pengiriman rantai dingin.",
    start_url: "/",
    display: "standalone",
    background_color: "#f1f5fb",
    theme_color: "#0b7fe8",
    lang: "id",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
