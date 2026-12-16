import type { Metadata } from "next";
import Link from "next/link";
import { LegalShell } from "@/components/legal-shell";
import { BUSINESS, whatsappUrl } from "@/lib/business";

export const metadata: Metadata = {
  title: "Tentang Kami — Ecco Frozen Food",
  description:
    "Ecco Frozen Food adalah distributor frozen food B2B di Kota Semarang untuk HoReCa, katering, retail, dan industri.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <LegalShell
      title="Tentang Ecco Frozen Food"
      subtitle="Mitra pasokan frozen food yang menjaga kualitas dari cold storage hingga dapur bisnis Anda."
    >
      <h2>Siapa kami</h2>
      <p>
        <strong>{BUSINESS.brandName}</strong> adalah distributor makanan beku
        business-to-business yang berbasis di Kota Semarang, Jawa Tengah. Kami memasok
        seafood, ayam dan daging, makanan olahan, serta sayur beku untuk restoran, katering,
        toko retail, dan kebutuhan industri.
      </p>
      <p>
        Kami percaya bahwa kualitas produk beku ditentukan oleh disiplin rantai dingin.
        Karena itu setiap produk disimpan dan dikirim pada suhu -18°C, dengan sortir
        kualitas harian dan kemasan food-grade.
      </p>

      <h2>Visi</h2>
      <p>
        Menjadi mitra pasokan frozen food paling terpercaya bagi pelaku usaha kuliner di
        Kota Semarang melalui kualitas produk, transparansi harga, dan layanan yang cepat.
      </p>

      <h2>Misi</h2>
      <ul>
        <li>Menyediakan produk beku berkualitas dari pemasok terpilih.</li>
        <li>Menjaga rantai dingin di setiap tahap penyimpanan dan pengiriman.</li>
        <li>Memberikan harga grosir yang kompetitif dan proses pemesanan yang mudah.</li>
        <li>Mendukung mitra dengan portal pemesanan dan layanan pelanggan yang responsif.</li>
      </ul>

      <h2>Alamat &amp; layanan</h2>
      <ul>
        <li>Alamat kantor / cold storage: {BUSINESS.address}</li>
        <li>Jam operasional: {BUSINESS.hours}</li>
        <li>Area pengiriman: {BUSINESS.shippingArea}</li>
        <li>Metode pengiriman: {BUSINESS.shippingMethod}</li>
        <li>
          Pembayaran transfer: {BUSINESS.bank.name} {BUSINESS.bank.account} a.n.{" "}
          {BUSINESS.bank.holder}
        </li>
      </ul>

      <h2>Hubungi kami</h2>
      <p>
        Pertanyaan kerja sama, permintaan sampel, atau kunjungan ke kantor &amp; cold storage
        dapat disampaikan melalui halaman <Link href="/contact">Kontak</Link>, WhatsApp{" "}
        <a href={whatsappUrl()} target="_blank" rel="noreferrer">
          {BUSINESS.whatsappDisplay}
        </a>
        , atau telepon {BUSINESS.phone}.
      </p>
    </LegalShell>
  );
}
