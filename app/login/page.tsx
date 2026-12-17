"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/lib/app-context";
import { isRemoteAuthAvailable } from "@/lib/supabase/auth";
import {
  BoxIcon,
  CartIcon,
  MailIcon,
  ShieldIcon,
  SnowflakeIcon,
  SparkIcon,
  StoreIcon,
  TrendUpIcon,
  UsersIcon,
} from "@/components/icons";
import { Spinner } from "@/components/ui";
import { cn } from "@/lib/utils";

const DEMO_ACCOUNTS = [
  {
    label: "Admin",
    name: "Rangga Pratama",
    email: "admin@eccocrm.id",
    password: "admin123",
    icon: ShieldIcon,
    isCustomer: false,
    description: "Akses penuh & kelola pengguna",
  },
  {
    label: "Staff",
    name: "Nadia Putri",
    email: "staff@eccocrm.id",
    password: "staff123",
    icon: UsersIcon,
    isCustomer: false,
    description: "Kelola data pelanggan & pesanan",
  },
  {
    label: "Pelanggan",
    name: "Dewi Lestari",
    email: "pelanggan@eccofrozen.id",
    password: "pelanggan123",
    icon: StoreIcon,
    isCustomer: true,
    description: "Portal mitra — distributor",
  },
  {
    label: "Pelanggan",
    name: "Andi Wijaya",
    email: "mitra@eccofrozen.id",
    password: "mitra123",
    icon: BoxIcon,
    isCustomer: true,
    description: "Portal mitra — HoReCa",
  },
];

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

  const fillDemo = (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setEmail(account.email);
    setPassword(account.password);
    setError("");
  };

  const instantDemo = async (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setEmail(account.email);
    setPassword(account.password);
    setError("");
    setSubmitting(true);
    const result = await login(account.email, account.password);
    if (result.ok) {
      router.push(result.user?.role === "customer" ? "/portal" : "/dashboard");
    } else {
      setError(result.error ?? "Gagal masuk dengan akun demo.");
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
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
                ? "Gunakan email dan kata sandi Anda atau pilih salah satu akun demo."
                : "Daftarkan akun pelanggan baru untuk belanja makanan beku dan tracking pengiriman GoSend Instant."}
            </p>
          </div>

          <div
            style={{
              display: "flex",
              gap: "6px",
              marginBottom: "20px",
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

          <form onSubmit={handleSubmit} className="login-form" noValidate>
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

          <div className="login-divider">
            <span>Akun demo untuk pengujian</span>
          </div>

          <div className="demo-accounts">
            {DEMO_ACCOUNTS.map((account) => {
              const Icon = account.icon;
              return (
                <div
                  key={account.email}
                  className={cn(
                    "demo-account-row",
                    account.isCustomer && "demo-account-customer",
                  )}
                >
                  <span
                    className={cn(
                      "demo-icon",
                      account.isCustomer && "demo-icon-customer",
                    )}
                  >
                    <Icon size={18} />
                  </span>
                  <span className="demo-body">
                    <strong>
                      {account.label} <span>· {account.name}</span>
                    </strong>
                    <small>{account.description}</small>
                    <small>
                      {account.email} · sandi: {account.password}
                    </small>
                  </span>
                  <div className="demo-actions">
                    <button
                      type="button"
                      className="demo-btn-ghost"
                      onClick={() => fillDemo(account)}
                    >
                      Isi
                    </button>
                    <button
                      type="button"
                      className="demo-btn-instant"
                      onClick={() => instantDemo(account)}
                    >
                      Masuk
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="login-note">
            <ShieldIcon size={14} />
            {remoteAuthEnabled
              ? "Akun Anda tersimpan aman di server sehingga bisa masuk dari perangkat mana pun."
              : "Mode demo lokal: akun baru hanya tersimpan di browser ini dan tidak bisa dipakai di perangkat lain. Aktifkan Supabase untuk login lintas perangkat."}
          </p>
        </div>
      </section>
    </div>
  );
}
