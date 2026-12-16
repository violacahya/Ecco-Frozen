import Link from "next/link";
import type { Metadata } from "next";
import {
  SnowflakeIcon,
  ShieldIcon,
  ThermometerIcon,
  TruckIcon,
  PackageIcon,
  WalletIcon,
  UsersIcon,
  PhoneIcon,
  MapPinIcon,
  ClockIcon,
  CheckIcon,
  SparkIcon,
  ChevronRightIcon,
} from "@/components/icons";
import { SEED_PRODUCTS } from "@/lib/seed";
import { CATEGORY_LABEL, type ProductCategory } from "@/lib/types";
import { formatIDR } from "@/lib/utils";
import { BUSINESS, PHONE_URL, whatsappUrl } from "@/lib/business";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const CATEGORIES: ProductCategory[] = ["seafood", "daging", "olahan", "sayur"];

const FAQ = [
  {
    q: "Apakah produk Ecco Frozen Food memiliki sertifikasi?",
    a: "Informasi sertifikasi dan izin edar setiap produk dapat ditanyakan langsung kepada tim kami melalui WhatsApp. Kami hanya bekerja sama dengan pemasok terpilih.",
  },
  {
    q: "Berapa minimal pembelian (MOQ)?",
    a: "Minimal pembelian mengikuti ketentuan setiap produk yang tercantum di katalog. Untuk kebutuhan grosir dalam jumlah besar, silakan hubungi tim sales kami.",
  },
  {
    q: "Bagaimana sistem pengiriman dan rantai pendinginnya?",
    a: "Pengiriman online saat ini khusus melayani Kota Semarang melalui GoSend Instant. Produk dikemas dengan insulated cold-pack agar tetap beku pada suhu -18°C hingga diterima.",
  },
  {
    q: "Apakah bisa membuka akun mitra dan memesan online?",
    a: "Bisa. Daftar akun pelanggan, telusuri katalog, buat pesanan, dan pantau status pengiriman langsung dari portal mitra.",
  },
  {
    q: "Metode pembayaran apa saja yang tersedia?",
    a: "Pembayaran pesanan online dilakukan melalui transfer bank ke rekening resmi BCA 7830286441 a.n. Sri Hastuti. Detail tagihan tersedia pada halaman pesanan Anda.",
  },
];

export default function LandingPage() {
  const featured = SEED_PRODUCTS.slice(0, 4);

  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-container landing-header-inner">
          <Link
            href="/"
            className="landing-brand"
            aria-label={`${BUSINESS.brandName} — beranda`}
          >
            <span className="brand-mark">
              <SnowflakeIcon size={20} />
            </span>
            <span>
              <strong>{BUSINESS.brandName}</strong>
              <small>{BUSINESS.tagline}</small>
            </span>
          </Link>
          <nav className="landing-nav" aria-label="Navigasi situs">
            <a href="#produk">Produk</a>
            <a href="#keunggulan">Keunggulan</a>
            <a href="#faq">FAQ</a>
            <a href="#kontak">Kontak</a>
          </nav>
          <div className="landing-header-actions">
            <Link href="/login" className="btn btn-ghost btn-sm">
              Masuk
            </Link>
            <Link href="/login?mode=register" className="btn btn-primary btn-sm">
              Daftar Mitra
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-container landing-hero-grid">
            <div className="landing-hero-copy">
              <p className="landing-eyebrow">
                <SparkIcon size={15} />
                Distributor frozen food B2B · Kota Semarang
              </p>
              <h1>
                Pasokan frozen food berkualitas untuk <span>bisnis Anda.</span>
              </h1>
              <p className="landing-lead">
                Seafood, ayam, daging, dan makanan olahan beku dengan rantai dingin
                terjaga -18°C. Pesan grosir, pantau pengiriman, dan kelola pesanan mitra
                dalam satu portal.
              </p>
              <div className="landing-cta">
                <Link href="/login?mode=register" className="btn btn-primary btn-lg">
                  Jadi Mitra Grosir
                  <ChevronRightIcon size={18} />
                </Link>
                <a
                  href={whatsappUrl(
                    "Halo Ecco Frozen Food, saya ingin bertanya soal pasokan frozen food.",
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-ghost btn-lg"
                >
                  <PhoneIcon size={18} />
                  Konsultasi via WhatsApp
                </a>
              </div>
              <div className="landing-trust">
                <span>
                  <ShieldIcon size={16} /> GoSend Instant
                </span>
                <span>
                  <ThermometerIcon size={16} /> Rantai -18°C
                </span>
                <span>
                  <TruckIcon size={16} /> Khusus Kota Semarang
                </span>
              </div>
            </div>

            <div className="landing-hero-panel">
              <div className="landing-hero-card">
                <div className="landing-hero-card-head">
                  <span className="stat-icon stat-icon-blue">
                    <SnowflakeIcon size={20} />
                  </span>
                  <div>
                    <strong>Pemantauan Rantai Dingin</strong>
                    <small>Stabil sepanjang perjalanan</small>
                  </div>
                </div>
                <div className="landing-temp">
                  <strong>-18.2°C</strong>
                  <span className="badge badge-soft">Suhu ideal</span>
                </div>
                <div className="progress">
                  <span className="progress-bar progress-aktif" style={{ width: "92%" }} />
                </div>
                <ul className="landing-hero-list">
                  <li>
                    <CheckIcon size={15} /> Sortir kualitas harian
                  </li>
                  <li>
                    <CheckIcon size={15} /> Kemasan food-grade
                  </li>
                  <li>
                    <CheckIcon size={15} /> Stok real-time di portal
                  </li>
                </ul>
              </div>
              <div className="landing-hero-mini">
                <div>
                  <strong>08.00–19.00</strong>
                  <span>Buka setiap hari</span>
                </div>
                <div>
                  <strong>GoSend Instant</strong>
                  <span>Pengiriman resmi</span>
                </div>
                <div>
                  <strong>Kota Semarang</strong>
                  <span>Area layanan</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-section" id="produk">
          <div className="landing-container">
            <div className="landing-section-head">
              <p className="landing-eyebrow">Katalog Produk</p>
              <h2>Produk beku berkualitas untuk kebutuhan bisnis</h2>
              <p>
                Harga grosir, stok terbaru, dan satuan yang jelas untuk restoran, katering,
                retail, hingga industri.
              </p>
            </div>

            <div className="landing-categories">
              {CATEGORIES.map((category) => (
                <article key={category} className="landing-category-card">
                  <span className="landing-category-icon">
                    <PackageIcon size={20} />
                  </span>
                  <h3>{CATEGORY_LABEL[category]}</h3>
                  <p>
                    {SEED_PRODUCTS.filter((product) => product.category === category).length}{" "}
                    produk tersedia dengan stok siap kirim.
                  </p>
                </article>
              ))}
            </div>

            <div className="landing-products">
              {featured.map((product) => (
                <article key={product.id} className="landing-product-card">
                  <span className="landing-product-badge">
                    {product.badge ?? CATEGORY_LABEL[product.category]}
                  </span>
                  <h3>{product.name}</h3>
                  <p>{product.description}</p>
                  <div className="landing-product-foot">
                    <div>
                      <strong>{formatIDR(product.price)}</strong>
                      <small>/ {product.unit}</small>
                    </div>
                    <span className="cell-muted">
                      MOQ {product.minOrder} {product.unit}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            <div className="landing-center">
              <Link href="/login" className="btn btn-primary">
                Lihat Katalog Lengkap
                <ChevronRightIcon size={18} />
              </Link>
            </div>
          </div>
        </section>

        <section className="landing-section landing-section-alt" id="keunggulan">
          <div className="landing-container">
            <div className="landing-section-head">
              <p className="landing-eyebrow">Mengapa Ecco Frozen Food</p>
              <h2>Partner pasokan yang bisa diandalkan</h2>
            </div>
            <div className="landing-features">
              <article>
                <span className="landing-feature-icon">
                  <ThermometerIcon size={22} />
                </span>
                <h3>Rantai dingin terjaga</h3>
                <p>
                  Produk disimpan dan dikirim dalam kondisi beku -18°C dengan pengemasan
                  thermal untuk menjaga kualitas.
                </p>
              </article>
              <article>
                <span className="landing-feature-icon">
                  <ShieldIcon size={22} />
                </span>
                <h3>Pemasok terpilih</h3>
                <p>
                  Kami bekerja sama dengan pemasok terpilih. Informasi sertifikasi dan izin
                  edar produk dapat ditanyakan langsung kepada tim kami.
                </p>
              </article>
              <article>
                <span className="landing-feature-icon">
                  <WalletIcon size={22} />
                </span>
                <h3>Harga grosir transparan</h3>
                <p>
                  Daftar harga grosir yang jelas, perhitungan PPN mengikuti pengaturan
                  invoice, dan rincian biaya yang mudah dipahami.
                </p>
              </article>
              <article>
                <span className="landing-feature-icon">
                  <UsersIcon size={22} />
                </span>
                <h3>Portal mitra mandiri</h3>
                <p>
                  Pesan ulang cepat, pantau status pengiriman, dan kelola profil usaha dalam
                  satu akun.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="landing-section landing-section-alt" id="faq">
          <div className="landing-container landing-faq-grid">
            <div>
              <p className="landing-eyebrow">FAQ</p>
              <h2>Pertanyaan yang sering diajukan</h2>
              <p className="landing-lead">
                Belum menemukan jawabannya? Tim kami siap membantu melalui WhatsApp setiap
                hari pukul 08.00–19.00 WIB.
              </p>
              <a
                href={whatsappUrl()}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
              >
                <PhoneIcon size={18} />
                Tanya Tim Ecco Frozen Food
              </a>
            </div>
            <div className="landing-faq-list">
              {FAQ.map((item) => (
                <details key={item.q}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-cta-band" id="kontak">
          <div className="landing-container landing-cta-band-inner">
            <div>
              <h2>Siap menjadi mitra Ecco Frozen Food?</h2>
              <p>
                Daftar gratis, lalu dapatkan akses katalog dan portal pemesanan mitra dalam
                hitungan menit.
              </p>
            </div>
            <div className="landing-cta">
              <Link href="/login?mode=register" className="btn btn-primary btn-lg">
                Daftar Mitra Sekarang
              </Link>
              <a href={whatsappUrl()} className="btn btn-light btn-lg">
                <PhoneIcon size={18} />
                WhatsApp
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-grid">
          <div>
            <div className="landing-brand">
              <span className="brand-mark">
                <SnowflakeIcon size={20} />
              </span>
              <span>
                <strong>{BUSINESS.brandName}</strong>
                <small>{BUSINESS.tagline}</small>
              </span>
            </div>
            <p className="landing-footer-text">
              Distributor frozen food untuk kebutuhan HoReCa, katering, retail, dan industri.
              Pengiriman {BUSINESS.shippingArea} melalui {BUSINESS.shippingMethod}.
            </p>
          </div>
          <div>
            <h3>Produk</h3>
            <ul>
              <li>
                <a href="#produk">Katalog grosir</a>
              </li>
              <li>
                <Link href="/login">Portal mitra</Link>
              </li>
              <li>
                <a href="#faq">MOQ &amp; pengiriman</a>
              </li>
            </ul>
          </div>
          <div>
            <h3>Perusahaan</h3>
            <ul>
              <li>
                <Link href="/about">Tentang Kami</Link>
              </li>
              <li>
                <Link href="/privacy">Kebijakan Privasi</Link>
              </li>
              <li>
                <Link href="/terms">Syarat &amp; Ketentuan</Link>
              </li>
            </ul>
          </div>
          <div>
            <h3>Kontak</h3>
            <ul>
              <li>
                <a href={whatsappUrl()} target="_blank" rel="noreferrer">
                  <PhoneIcon size={15} /> WhatsApp {BUSINESS.whatsappDisplay}
                </a>
              </li>
              <li>
                <a href={PHONE_URL}>
                  <PhoneIcon size={15} /> {BUSINESS.phone}
                </a>
              </li>
              <li>
                <span>
                  <MapPinIcon size={15} /> {BUSINESS.address}
                </span>
              </li>
              <li>
                <span>
                  <ClockIcon size={15} /> {BUSINESS.hours}
                </span>
              </li>
            </ul>
          </div>
        </div>
        <div className="landing-container landing-footer-bottom">
          <p>© {new Date().getFullYear()} {BUSINESS.brandName}. Seluruh hak cipta dilindungi.</p>
          <div>
            <Link href="/privacy">Privasi</Link>
            <Link href="/terms">Ketentuan</Link>
            <Link href="/login">Masuk</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
