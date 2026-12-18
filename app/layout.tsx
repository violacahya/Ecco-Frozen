import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppProvider } from "@/lib/app-context";
import { ToastProvider } from "@/components/toast";
import "./globals.css";

const SITE_URL = "https://eccofrozen.vercel.app";
const SITE_NAME = "Ecco Frozen Food";
const DESCRIPTION =
  "Distributor frozen food B2B di Semarang: seafood, ayam, daging, dan makanan olahan beku dengan rantai dingin -18°C. Pesan grosir lewat portal mitra.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Ecco Frozen Food — Distributor Frozen Food B2B Semarang",
    template: "%s · Ecco Frozen Food",
  },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "frozen food semarang",
    "distributor frozen food",
    "seafood beku grosir",
    "ayam beku B2B",
    "supplier katering",
    "cold chain",
  ],
  authors: [{ name: "Ecco Frozen Food" }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  alternates: { canonical: "/" },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: "Ecco Frozen Food — Pasokan frozen food premium untuk bisnis",
    description: DESCRIPTION,
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Ecco Frozen Food — distributor frozen food B2B Semarang",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Ecco Frozen Food — Distributor Frozen Food B2B",
    description: DESCRIPTION,
    images: ["/og.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  category: "business",
};

export const viewport: Viewport = {
  themeColor: "#0b7fe8",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>
        <ToastProvider>
          <AppProvider>{children}</AppProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
