import type { Metadata } from "next";
import Link from "next/link";
import { LegalShell } from "@/components/legal-shell";
import { BUSINESS, whatsappUrl } from "@/lib/business";

export const metadata: Metadata = {
  title: "Syarat & Ketentuan — Ecco Frozen Food",
  description:
    "Syarat dan ketentuan pemesanan, pengiriman, pembayaran, dan penggunaan portal mitra Ecco Frozen Food.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalShell
      title="Syarat & Ketentuan"
      subtitle="Ketentuan penggunaan situs dan portal mitra serta transaksi dengan Ecco Frozen Food."
      updated="17 Desember 2026"
    >
      <h2>1. Penerimaan ketentuan</h2>
      <p>
        Dengan mengakses situs atau mendaftar sebagai mitra, Anda menyetujui syarat dan
        ketentuan ini. Bila tidak setuju, mohon tidak menggunakan layanan.
      </p>

      <h2>2. Akun mitra</h2>
      <ul>
        <li>Anda bertanggung jawab menjaga kerahasiaan kredensial akun.</li>
        <li>Data perusahaan yang diberikan harus benar dan mutakhir.</li>
        <li>
          Ecco Frozen Food berhak menangguhkan akun yang melanggar ketentuan atau melakukan
          penyalahgunaan.
        </li>
      </ul>

      <h2>3. Pesanan</h2>
      <ul>
        <li>Pesanan dianggap sah setelah dikonfirmasi oleh tim Ecco Frozen Food.</li>
        <li>
          Harga dapat berubah tanpa pemberitahuan, namun harga yang telah dikonfirmasi pada
          pesanan berlaku.
        </li>
        <li>Minimal pembelian (MOQ) mengikuti informasi pada setiap produk.</li>
        <li>Pembatalan hanya dapat dilakukan sebelum pesanan diproses, kecuali disepakati lain.</li>
      </ul>

      <h2>4. Pengiriman &amp; rantai dingin</h2>
      <ul>
        <li>
          Pengiriman online saat ini hanya melayani area {BUSINESS.shippingArea} melalui{" "}
          {BUSINESS.shippingMethod}.
        </li>
        <li>
          Penerima wajib memeriksa kondisi kemasan dan segera menyimpan produk pada suhu
          -18°C.
        </li>
        <li>
          Klaim kerusakan akibat pengiriman harus disertai bukti foto dan dilaporkan maksimal
          1x24 jam setelah barang diterima.
        </li>
      </ul>

      <h2>5. Pembayaran</h2>
      <ul>
        <li>
          Pembayaran pesanan online dilakukan melalui transfer bank ke rekening resmi{" "}
          {BUSINESS.bank.name} {BUSINESS.bank.account} a.n. {BUSINESS.bank.holder}.
        </li>
        <li>Metode pembayaran lain hanya berlaku bila disepakati dengan tim Ecco Frozen Food.</li>
        <li>PPN dikenakan sesuai tarif yang berlaku apabila diaktifkan pada invoice.</li>
        <li>Keterlambatan pembayaran dapat mengakibatkan penangguhan pesanan berikutnya.</li>
      </ul>

      <h2>6. Kekayaan intelektual</h2>
      <p>
        Seluruh konten situs, termasuk logo, teks, dan gambar produk, merupakan milik Ecco
        Frozen Food atau pemberi lisensinya dan tidak boleh digunakan tanpa izin tertulis.
      </p>

      <h2>7. Batasan tanggung jawab</h2>
      <p>
        Ecco Frozen Food tidak bertanggung jawab atas kerugian tidak langsung yang timbul dari
        penggunaan situs, sejauh diizinkan hukum. Tanggung jawab kami dibatasi pada nilai
        pesanan terkait.
      </p>

      <h2>8. Hukum yang berlaku</h2>
      <p>
        Ketentuan ini tunduk pada hukum Republik Indonesia. Sengketa diselesaikan secara
        musyawarah, dan bila perlu melalui pengadilan yang berwenang di Semarang.
      </p>

      <h2>9. Kontak</h2>
      <p>
        Pertanyaan mengenai syarat ini dapat disampaikan melalui{" "}
        <Link href="/contact">halaman kontak</Link> atau WhatsApp Admin / Sales{" "}
        <a href={whatsappUrl()} target="_blank" rel="noreferrer">
          {BUSINESS.whatsappDisplay}
        </a>
        .
      </p>
    </LegalShell>
  );
}
