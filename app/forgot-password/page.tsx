"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { SnowflakeIcon, ShieldIcon, MailIcon } from "@/components/icons";
import { useApp } from "@/lib/app-context";

type Step = "email" | "code" | "done";

export default function ForgotPasswordPage() {
  const { requestPasswordReset, resetPasswordWithCode } = useApp();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentCode, setSentCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");

  const handleRequest = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const result = requestPasswordReset(email);
    if (!result.ok) {
      setError(result.error ?? "Gagal membuat kode reset.");
      return;
    }
    setSentCode(result.code ?? "");
    setStep("code");
  };

  const handleReset = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const result = resetPasswordWithCode(email, code, newPassword, confirmPassword);
    if (!result.ok) {
      setError(result.error ?? "Gagal mengatur ulang kata sandi.");
      return;
    }
    setStep("done");
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <Link href="/" className="auth-brand">
          <span className="brand-mark">
            <SnowflakeIcon size={20} />
          </span>
          <span>
            <strong>Ecco Frozen Food</strong>
            <small>Pemulihan Akun</small>
          </span>
        </Link>

        {step === "email" && (
          <>
            <h1>Lupa kata sandi?</h1>
            <p className="auth-lead">
              Masukkan email akun Anda. Kode verifikasi akan ditampilkan pada layar karena
              aplikasi masih berjalan tanpa server email.
            </p>
            <form className="form-stack" onSubmit={handleRequest}>
              <div className="field">
                <label htmlFor="fp-email">Email akun</label>
                <div className="input-icon-wrap">
                  <MailIcon size={17} />
                  <input
                    id="fp-email"
                    type="email"
                    className="input"
                    placeholder="nama@eccocrm.id"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>
              </div>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" className="btn btn-primary btn-block">
                Kirim Kode Reset
              </button>
            </form>
          </>
        )}

        {step === "code" && (
          <>
            <h1>Verifikasi & kata sandi baru</h1>
            <p className="auth-lead">
              Kode 6 digit dibuat untuk <strong>{email}</strong>. Kode berlaku 10 menit.
            </p>
            <div className="demo-code" role="status">
              <span>Kode mode demo</span>
              <strong>{sentCode}</strong>
            </div>
            <form className="form-stack" onSubmit={handleReset}>
              <div className="field">
                <label htmlFor="fp-code">Kode verifikasi</label>
                <input
                  id="fp-code"
                  className="input"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="fp-new">Kata sandi baru (min. 8 karakter, huruf & angka)</label>
                <input
                  id="fp-new"
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="fp-confirm">Ulangi kata sandi baru</label>
                <input
                  id="fp-confirm"
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                />
              </div>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" className="btn btn-primary btn-block">
                Simpan Kata Sandi Baru
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-block"
                onClick={() => {
                  setStep("email");
                  setError("");
                }}
              >
                Minta kode baru
              </button>
            </form>
          </>
        )}

        {step === "done" && (
          <>
            <div className="auth-success">
              <ShieldIcon size={28} />
            </div>
            <h1>Kata sandi diperbarui</h1>
            <p className="auth-lead">
              Silakan masuk kembali menggunakan kata sandi baru Anda.
            </p>
            <Link href="/login" className="btn btn-primary btn-block">
              Masuk ke Akun
            </Link>
          </>
        )}

        <p className="auth-foot">
          Ingat kata sandi?{" "}
          <Link href="/login" className="text-link">
            Kembali ke halaman masuk
          </Link>
        </p>
      </div>
    </div>
  );
}
