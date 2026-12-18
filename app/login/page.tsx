"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthVisual } from "@/components/auth-visual";
import {
  CartIcon,
  MailIcon,
  ShieldIcon,
  SnowflakeIcon,
  UsersIcon,
} from "@/components/icons";
import { Spinner } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { isRemoteAuthAvailable } from "@/lib/supabase/auth";
import { cn } from "@/lib/utils";

export default function LoginPage() {
  const { ready, currentUser, login, registerCustomer } = useApp();
  const router = useRouter();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Register Form State
  const [regName, setRegName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regAddress, setRegAddress] = useState("");
  const remoteAuthEnabled = isRemoteAuthAvailable();

  useEffect(() => {
    if (ready && currentUser) {
      if (currentUser.role === "customer") {
        router.replace("/portal");
      } else {
        router.replace("/dashboard");
      }
    }
  }, [ready, currentUser, router]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "register") {
      setMode("register");
    }
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (mode === "register") {
      if (!regName.trim()) {
        setError("Nama lengkap wajib diisi.");
        return;
      }
      if (!regPhone.trim()) {
        setError("Nomor WhatsApp/HP wajib diisi.");
        return;
      }
      if (!regEmail.trim()) {
        setError("Email wajib diisi.");
        return;
      }
      if (regPassword.length < 6) {
        setError("Kata sandi minimal 6 karakter.");
        return;
      }
      setSubmitting(true);
      const res = await registerCustomer({
        name: regName,
        phone: regPhone,
        email: regEmail,
        password: regPassword,
        address: regAddress,
      });
      if (res.ok) {
        router.push("/portal");
      } else if (res.needsEmailVerification) {
        setError(res.error || "Silakan cek email Anda untuk verifikasi akun.");
        setMode("login");
        setEmail(regEmail.trim().toLowerCase());
        setSubmitting(false);
      } else {
        setError(res.error || "Gagal mendaftar.");
        setSubmitting(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setError("Email dan kata sandi wajib diisi.");
      return;
    }
    setSubmitting(true);
    const result = await login(email, password);
    if (result.ok) {
      router.push(result.user?.role === "customer" ? "/portal" : "/dashboard");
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
              Ecco Frozen Food
            </span>
            <h2>{mode === "login" ? "Masuk ke Akun Anda" : "Pendaftaran Pelanggan"}</h2>
            <p>
              {mode === "login"
                ? "Gunakan email dan kata sandi Anda yang terdaftar untuk melanjutkan."
                : "Daftarkan akun pelanggan baru untuk belanja makanan beku dan tracking pengiriman GoSend Instant."}
            </p>
          </div>

          <div
            style={{
              display: "flex",
              gap: "6px",
              marginTop: "18px",
              marginBottom: "18px",
              background: "#f1f5f9",
              padding: "4px",
              borderRadius: "8px",
            }}
          >
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={cn("btn btn-sm", mode === "login" ? "btn-primary" : "btn-ghost")}
              style={{ flex: 1, borderRadius: "6px" }}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
              }}
              className={cn("btn btn-sm", mode === "register" ? "btn-primary" : "btn-ghost")}
              style={{ flex: 1, borderRadius: "6px" }}
            >
              Daftar Pelanggan
            </button>
          </div>

          <form onSubmit={handleSubmit} className="login-form login-form-compact" noValidate>
            {mode === "register" ? (
              <>
                <div className="field">
                  <label htmlFor="reg-name">Nama Lengkap</label>
                  <div className="input-icon-wrap">
                    <UsersIcon size={17} />
                    <input
                      id="reg-name"
                      type="text"
                      placeholder="Nama Anda / Resto / Toko"
                      value={regName}
                      onChange={(e) => {
                        setRegName(e.target.value);
                        setError("");
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="reg-phone">Nomor WhatsApp / HP</label>
                  <div className="input-icon-wrap">
                    <UsersIcon size={17} />
                    <input
                      id="reg-phone"
                      type="tel"
                      placeholder="0812-xxxx-xxxx"
                      value={regPhone}
                      onChange={(e) => {
                        setRegPhone(e.target.value);
                        setError("");
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="reg-email">Email</label>
                  <div className="input-icon-wrap">
                    <MailIcon size={17} />
                    <input
                      id="reg-email"
                      type="email"
                      placeholder="alamat@email.com"
                      value={regEmail}
                      onChange={(e) => {
                        setRegEmail(e.target.value);
                        setError("");
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="reg-pass">Kata Sandi (min. 6 karakter)</label>
                  <div className="input-icon-wrap">
                    <ShieldIcon size={17} />
                    <input
                      id="reg-pass"
                      type={showPassword ? "text" : "password"}
                      placeholder="Buat kata sandi aman"
                      value={regPassword}
                      onChange={(e) => {
                        setRegPassword(e.target.value);
                        setError("");
                      }}
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? "Sembunyikan" : "Lihat"}
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="reg-address">Alamat Pengiriman (Kota Semarang)</label>
                  <div className="input-icon-wrap">
                    <CartIcon size={17} />
                    <input
                      id="reg-address"
                      type="text"
                      placeholder="Jl. Pahlawan No. 12, Semarang"
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="login-email">Email</label>
                  <div className="input-icon-wrap">
                    <MailIcon size={17} />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="username"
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
              </>
            )}

            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? (
                <Spinner label="Memproses…" />
              ) : mode === "register" ? (
                "Daftar & Mulai Belanja"
              ) : (
                "Masuk ke Sistem"
              )}
            </button>
          </form>

          {mode === "login" && (
            <p className="login-switch">
              Belum punya akun? <Link href="/register">Daftar sekarang</Link>
            </p>
          )}

          <p className="login-note">
            <ShieldIcon size={14} />
            {remoteAuthEnabled
              ? "Akun Anda tersimpan aman di server sehingga bisa masuk dari perangkat mana pun."
              : "Akses dashboard dan portal mitra disesuaikan secara otomatis dengan peran akun Anda."}
          </p>
        </div>
      </section>
    </div>
  );
}
