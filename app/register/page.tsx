"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthVisual } from "@/components/auth-visual";
import {
  MailIcon,
  PhoneIcon,
  ShieldIcon,
  SnowflakeIcon,
  UsersIcon,
} from "@/components/icons";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { validateRegistrationInput } from "@/lib/auth-validation";

export default function RegisterPage() {
  const { ready, currentUser, registerCustomer } = useApp();
  const { toast } = useToast();
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (ready && currentUser) {
      router.replace(currentUser.role === "customer" ? "/portal" : "/dashboard");
    }
  }, [ready, currentUser, router]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");

    const check = validateRegistrationInput({
      name,
      email,
      phone,
      password,
      confirmPassword,
    });
    if (!check.ok) {
      const message = check.error ?? "Mohon periksa kembali data pendaftaran Anda.";
      setError(message);
      toast(message, "error");
      return;
    }

    setSubmitting(true);
    const result = await registerCustomer({
      name,
      email,
      phone,
      password,
      confirmPassword,
      autoLogin: false,
    });

    if (result.ok) {
      toast("Pendaftaran berhasil! Silakan masuk menggunakan akun baru Anda.");
      router.push("/login");
      return;
    }

    if (result.needsEmailVerification) {
      const infoMessage =
        result.error ??
        "Pendaftaran berhasil. Silakan cek email Anda untuk verifikasi akun, lalu masuk kembali.";
      toast(infoMessage, "info");
      router.push("/login");
      return;
    }

    const message = result.error ?? "Pendaftaran gagal. Silakan coba lagi.";
    setError(message);
    toast(message, "error");
    setSubmitting(false);
  };

  return (
    <div className="login-page">
      <AuthVisual />

      <section className="login-panel">
        <div className="login-box login-box-register">
          <div className="login-heading">
            <span className="login-mobile-brand">
              <SnowflakeIcon size={18} />
              Ecco Frozen
            </span>
            <h2>Daftar Akun Pelanggan</h2>
            <p>Buat akun baru untuk mengakses Portal Mitra Ecco Frozen.</p>
          </div>

          <form onSubmit={handleSubmit} className="login-form login-form-compact" noValidate>
            <div className="field">
              <label htmlFor="register-name">Nama Lengkap</label>
              <div className="input-icon-wrap">
                <UsersIcon size={17} />
                <input
                  id="register-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Contoh: Budi Santoso"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setError("");
                  }}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="register-email">Email</label>
              <div className="input-icon-wrap">
                <MailIcon size={17} />
                <input
                  id="register-email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError("");
                  }}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="register-phone">Nomor WhatsApp</label>
              <div className="input-icon-wrap">
                <PhoneIcon size={17} />
                <input
                  id="register-phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="0812-3456-7890"
                  value={phone}
                  onChange={(event) => {
                    setPhone(event.target.value);
                    setError("");
                  }}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="register-password">Password</label>
              <div className="input-icon-wrap">
                <ShieldIcon size={17} />
                <input
                  id="register-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Minimal 6 karakter"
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

            <div className="field">
              <label htmlFor="register-confirm-password">Konfirmasi Password</label>
              <div className="input-icon-wrap">
                <ShieldIcon size={17} />
                <input
                  id="register-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Ulangi password"
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    setError("");
                  }}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowConfirmPassword((value) => !value)}
                >
                  {showConfirmPassword ? "Sembunyikan" : "Lihat"}
                </button>
              </div>
            </div>

            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? <Spinner label="Mendaftarkan akun…" /> : "Daftar Akun"}
            </button>
          </form>

          <p className="login-switch">
            Sudah punya akun? <Link href="/login">Masuk di sini</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
