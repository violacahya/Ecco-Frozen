import {
  CartIcon,
  ShieldIcon,
  SnowflakeIcon,
  SparkIcon,
  TrendUpIcon,
  UsersIcon,
} from "@/components/icons";

/**
 * Panel visual kiri untuk halaman autentikasi (Login & Registrasi)
 * agar identitas merek Ecco Frozen Food konsisten di kedua halaman.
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
            <strong>Ecco Frozen Food</strong>
            <small>Frozen Food Division</small>
          </div>
        </div>

        <div className="login-hero">
          <p className="login-eyebrow">
            <SparkIcon size={15} />
            CRM & Portal Pelanggan Terpadu
          </p>
          <h1>
            Kelola pelanggan beku Anda dengan <span>lebih hangat.</span>
          </h1>
          <p className="login-lead">
            Satu platform untuk tim sales mengelola pipeline B2B sekaligus portal mandiri bagi
            pelanggan memesan produk cold-chain dan memantau pengiriman.
          </p>
        </div>

        <div className="login-features">
          <div>
            <span className="login-feature-icon">
              <UsersIcon size={18} />
            </span>
            <div>
              <strong>Profil pelanggan 360° & aktivitas</strong>
              <p>Riwayat kontak, segmen, follow-up, dan transaksi tersimpan rapi.</p>
            </div>
          </div>
          <div>
            <span className="login-feature-icon">
              <CartIcon size={18} />
            </span>
            <div>
              <strong>Portal mandiri pelanggan</strong>
              <p>Pelanggan dapat melihat katalog grosir, buat PO, dan lacak cold-truck.</p>
            </div>
          </div>
          <div>
            <span className="login-feature-icon">
              <ShieldIcon size={18} />
            </span>
            <div>
              <strong>Akses berbasis peran</strong>
              <p>Tampilan khusus untuk Admin, Staff, dan Pelanggan dalam satu aplikasi.</p>
            </div>
          </div>
        </div>

        <div className="login-visual-foot">
          <div className="login-mini-card">
            <span className="login-mini-icon">
              <TrendUpIcon size={18} />
            </span>
            <div>
              <span>Cold-Chain Monitor</span>
              <strong>Suhu stabil -18°C · +18% repeat order</strong>
            </div>
          </div>
          <p>© {new Date().getFullYear()} Ecco Frozen Food · Frozen Food B2B & Portal Pelanggan</p>
        </div>
      </div>
    </section>
  );
}
