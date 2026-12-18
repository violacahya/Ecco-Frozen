import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Pelanggan — Ecco Frozen Food",
  description:
    "Kelola data pelanggan, status kerja sama, segmen, dan harga khusus per pelanggan Ecco Frozen Food.",
};

export default function CustomersLayout({ children }: { children: ReactNode }) {
  return children;
}
