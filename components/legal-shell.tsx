import Link from "next/link";
import type { ReactNode } from "react";
import { SnowflakeIcon } from "@/components/icons";
import { BUSINESS } from "@/lib/business";

export function LegalShell({
  title,
  subtitle,
  updated,
  children,
}: {
  title: string;
  subtitle: string;
  updated?: string;
  children: ReactNode;
}) {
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
          <div className="landing-header-actions">
            <Link href="/" className="btn btn-ghost btn-sm">
              Beranda
            </Link>
            <Link href="/login" className="btn btn-primary btn-sm">
              Masuk
            </Link>
          </div>
        </div>
      </header>

      <main className="legal-page">
        <div className="landing-container legal-container">
          <p className="landing-eyebrow">Informasi Perusahaan</p>
          <h1>{title}</h1>
          <p className="legal-subtitle">{subtitle}</p>
          {updated && <p className="legal-updated">Terakhir diperbarui: {updated}</p>}
          <div className="legal-body">{children}</div>
        </div>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-bottom">
          <p>
            © {new Date().getFullYear()} {BUSINESS.brandName}
          </p>
          <div>
            <Link href="/about">Tentang</Link>
            <Link href="/contact">Kontak</Link>
            <Link href="/privacy">Privasi</Link>
            <Link href="/terms">Ketentuan</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
