import {
  ShieldIcon,
  SnowflakeIcon,
  SparkIcon,
  TrendUpIcon,
  UsersIcon,
} from "@/components/icons";

/**
 * Panel visual kiri untuk halaman autentikasi (Login & Registrasi)
 * agar identitas merek Ecco Frozen konsisten di kedua halaman.
 */
export function AuthVisual() {
  return (
    <section className="login-visual">
      <div className="login-visual-inner">
        <div className="login-brand">
          <span className="brand-mark brand-mark-lg">
            <SnowflakeIcon size={26} />
          </span>
          <div>
            <strong>Ecco Frozen</strong>
            <small>CRM & Portal Mitra</small>
          </div>
        </div>

        <div className="login-hero">
          <p className="login-eyebrow">
            <SparkIcon size={15} />
            Customer Relationship Management
          </p>
          <h1>
            Mitra Ecco Frozen, dikelola dengan <span>lebih hangat.</span>
          </h1>
          <p className="login-lead">
            Satu tempat untuk memantau data pelanggan, status kerja sama, pesanan, dan performa
            penjualan tim Ecco Frozen. Portal mitra kini tersedia untuk pelanggan.
          </p>
        </div>

        <div className="login-features">
          <div>
            <span className="login-feature-icon">
              <UsersIcon size={18} />
            </span>
            <div>
              <strong>Data pelanggan terpusat</strong>
              <p>Riwayat kontak, segmen, dan nilai kontrak tersimpan rapi.</p>
            </div>
          </div>
          <div>
            <span className="login-feature-icon">
              <TrendUpIcon size={18} />
            </span>
            <div>
              <strong>Statistik real-time</strong>
              <p>Pantau pertumbuhan pelanggan dan pipeline penjualan.</p>
            </div>
          </div>
          <div>
            <span className="login-feature-icon">
              <ShieldIcon size={18} />
            </span>
            <div>
              <strong>Akses berbasis peran</strong>
              <p>Admin, staff, dan pelanggan memiliki portal masing-masing.</p>
            </div>
          </div>
        </div>

        <div className="login-visual-foot">
          <div className="login-mini-card">
            <span className="login-mini-icon">
              <TrendUpIcon size={18} />
            </span>
            <div>
              <span>Contoh performa</span>
              <strong>+18% pelanggan aktif</strong>
            </div>
          </div>
          <p>© {new Date().getFullYear()} Ecco Frozen · Tugas Akhir Mata Kuliah Sistem Informasi</p>
        </div>
      </div>
    </section>
  );
}
