import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Daftar Pelanggan — Ecco Frozen",
  description:
    "Buat akun pelanggan Ecco Frozen untuk mengakses portal mitra dan mengajukan pesanan produk frozen food.",
};

export default function RegisterLayout({ children }: { children: ReactNode }) {
  return children;
}
