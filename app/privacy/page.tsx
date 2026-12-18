import type { Metadata } from "next";
import Link from "next/link";
import { LegalShell } from "@/components/legal-shell";
import { BUSINESS, whatsappUrl } from "@/lib/business";

export const metadata: Metadata = {
  title: "Kebijakan Privasi — Ecco Frozen Food",
  description:
    "Kebijakan privasi Ecco Frozen Food: data apa yang dikumpulkan, bagaimana digunakan, dan hak pengguna.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalShell
      title="Kebijakan Privasi"
      subtitle="Kami menghormati privasi mitra dan berkomitmen melindungi data yang Anda berikan."
      updated="17 Desember 2026"
    >
      <h2>1. Data yang kami kumpulkan</h2>
      <p>Untuk menjalankan layanan pemesanan mitra, kami dapat mengumpulkan:</p>
      <ul>
        <li>Identitas kontak: nama, jabatan, email, dan nomor telepon/WhatsApp.</li>
        <li>
          Informasi perusahaan: nama usaha, alamat pengiriman, dan data penagihan yang
          diperlukan untuk invoice.
        </li>
        <li>Riwayat pesanan, pembayaran, dan komunikasi layanan pelanggan.</li>
        <li>Data teknis terbatas seperti jenis perangkat dan aktivitas login untuk keamanan akun.</li>
      </ul>

      <h2>2. Bagaimana data digunakan</h2>
      <ul>
        <li>Memproses pesanan, pengiriman, penagihan, dan layanan purna jual.</li>
        <li>Menyediakan akses portal mitra dan menampilkan riwayat transaksi Anda.</li>
        <li>Mengirim informasi status pesanan, tagihan, dan pemberitahuan layanan.</li>
        <li>Meningkatkan kualitas produk dan layanan secara agregat.</li>
      </ul>

      <h2>3. Dasar pemrosesan</h2>
      <p>
        Kami memproses data berdasarkan pelaksanaan kontrak kerja sama, kewajiban hukum
        (termasuk perpajakan), serta persetujuan Anda untuk komunikasi pemasaran yang dapat
        dicabut kapan saja.
      </p>

      <h2>4. Berbagi data</h2>
      <p>
        Data tidak dijual kepada pihak ketiga. Data dapat dibagikan kepada mitra logistik
        (termasuk GoSend Instant untuk pengiriman), penyedia jasa pembayaran, atau otoritas
        yang berwenang apabila diwajibkan hukum.
      </p>

      <h2>5. Penyimpanan &amp; keamanan</h2>
      <p>
        Kami menyimpan data selama hubungan kerja sama berlangsung dan sesuai kewajiban
        hukum. Kata sandi disimpan dalam bentuk hash, bukan teks polos. Akses internal
        dibatasi berdasarkan peran.
      </p>

      <h2>6. Hak Anda</h2>
      <p>
        Anda berhak meminta akses, koreksi, atau penghapusan data pribadi, serta menarik
        persetujuan komunikasi pemasaran. Ajukan permintaan melalui{" "}
        <Link href="/contact">halaman kontak</Link> atau WhatsApp Admin / Sales{" "}
        <a href={whatsappUrl()} target="_blank" rel="noreferrer">
          {BUSINESS.whatsappDisplay}
        </a>
        .
      </p>

      <h2>7. Cookie &amp; penyimpanan lokal</h2>
      <p>
        Portal mitra menggunakan penyimpanan lokal peramban untuk menjaga sesi masuk dan
        preferensi tampilan. Anda dapat menghapusnya melalui pengaturan peramban, namun sesi
        masuk akan berakhir.
      </p>

      <h2>8. Perubahan kebijakan</h2>
      <p>
        Perubahan kebijakan akan diumumkan pada halaman ini beserta tanggal pembaruan.
        Pertanyaan lebih lanjut dapat disampaikan melalui{" "}
        <Link href="/contact">halaman kontak</Link>.
      </p>
    </LegalShell>
  );
}
