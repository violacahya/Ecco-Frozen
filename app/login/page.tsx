"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthVisual } from "@/components/auth-visual";
import { MailIcon, ShieldIcon, SnowflakeIcon } from "@/components/icons";
import { Spinner } from "@/components/ui";
import { useApp } from "@/lib/app-context";

export default function LoginPage() {
  const { ready, currentUser, login } = useApp();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (ready && currentUser) {
      router.replace(currentUser.role === "customer" ? "/portal" : "/");
    }
  }, [ready, currentUser, router]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Email dan kata sandi wajib diisi.");
      return;
    }
    setSubmitting(true);
    const result = await login(email, password);
    if (result.ok) {
      router.push(result.user?.role === "customer" ? "/portal" : "/");
    } else {
      setError(result.error ?? "Gagal masuk. Silakan coba lagi.");
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <AuthVisual />

      <section className="login-panel">
        <div className="login-box">
          <div className="login-heading">
            <span className="login-mobile-brand">
              <SnowflakeIcon size={18} />
              Ecco Frozen
            </span>
            <h2>Masuk ke Akun Anda</h2>
            <p>Gunakan email dan kata sandi yang terdaftar untuk melanjutkan.</p>
          </div>

          <form onSubmit={handleSubmit} className="login-form" noValidate>
            <div className="field">
              <label htmlFor="login-email">Email</label>
              <div className="input-icon-wrap">
                <MailIcon size={17} />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  placeholder="nama@eccofrozen.id"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError("");
                  }}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="login-password">Kata Sandi</label>
              <div className="input-icon-wrap">
                <ShieldIcon size={17} />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError("");
                  }}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? "Sembunyikan" : "Lihat"}
                </button>
              </div>
            </div>

            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? <Spinner label="Memeriksa akun…" /> : "Masuk ke Sistem"}
            </button>
          </form>

          <p className="login-switch">
            Belum punya akun? <Link href="/register">Daftar sekarang</Link>
          </p>

          <p className="login-note">
            <ShieldIcon size={14} />
            Akses dashboard dan portal mitra disesuaikan secara otomatis dengan peran akun Anda.
          </p>
        </div>
      </section>
    </div>
  );
}
