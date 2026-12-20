import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Wishlist Saya",
  description: "Daftar produk favorit pelanggan Ecco Frozen Food.",
  robots: { index: false, follow: false },
};

export default function WishlistLayout({ children }: { children: ReactNode }) {
  return children;
}
