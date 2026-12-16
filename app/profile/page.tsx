"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { checkPasswordStrength } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/types";
import { avatarColor, cn, formatDate, initials, relativeTime } from "@/lib/utils";
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  LogoutIcon,
  ShieldIcon,
  UserCheckIcon,
} from "@/components/icons";

export default function ProfilePage() {
  const {
    currentUser,
    isCustomer,
    linkedCustomer,
    sessionExpiresAt,
    updateOwnProfile,
    changePassword,
    logout,
    auditLog,
    logAudit,
  } = useApp();
  const { toast } = useToast();

  const [name, setName] = useState(currentUser?.name ?? "");
  const [phone, setPhone] = useState(currentUser?.phone ?? "");
  const [title, setTitle] = useState(currentUser?.title ?? "");
  const [profileError, setProfileError] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const strength = useMemo(() => checkPasswordStrength(newPassword), [newPassword]);
  const myAudit = useMemo(
    () => auditLog.filter((entry) => entry.actorId === currentUser?.id).slice(0, 8),
    [auditLog, currentUser?.id],
  );

  if (!currentUser) return null;

  const handleProfileSubmit = (event: FormEvent) => {
    event.preventDefault();
    setProfileError("");
    setSavingProfile(true);
    const result = updateOwnProfile({ name, phone, title });
    setSavingProfile(false);
    if (!result.ok) {
      setProfileError(result.error ?? "Gagal menyimpan profil.");
      return;
    }
    toast("Profil berhasil diperbarui.");
  };

  const handlePasswordSubmit = (event: FormEvent) => {
    event.preventDefault();
    setPasswordError("");
    setSavingPassword(true);
    const result = changePassword(currentPassword, newPassword, confirmPassword);
    setSavingPassword(false);
    if (!result.ok) {
      setPasswordError(result.error ?? "Gagal mengubah kata sandi.");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    toast(result.warning ?? "Kata sandi berhasil diubah.");
  };

  return (
    <AppShell
      title="Profil & Keamanan Akun"
      subtitle="Kelola data diri, kata sandi, dan pantau aktivitas keamanan akun Anda."
      actions={
        isCustomer ? (
          <Link href="/portal-profile" className="btn btn-ghost">
            <UserCheckIcon size={18} />
            Profil Perusahaan
          </Link>
        ) : undefined
      }
    >
      <div className="settings-grid">
        <section className="panel">
          <div className="profile-hero">
            <span
              className="avatar avatar-lg"
              style={{ background: avatarColor(currentUser.id) }}
              aria-hidden="true"
            >
              {initials(currentUser.name)}
            </span>
            <div>
              <h2 className="profile-name">{currentUser.name}</h2>
              <p className="profile-meta">
                {ROLE_LABEL[currentUser.role]} · {currentUser.title}
              </p>
              <p className="profile-meta">{currentUser.email}</p>
            </div>
          </div>

          <dl className="detail-list">
            <div>
              <dt>Terdaftar sejak</dt>
              <dd>{formatDate(currentUser.createdAt)}</dd>
            </div>
            <div>
              <dt>Kata sandi terakhir diubah</dt>
              <dd>
                {currentUser.passwordUpdatedAt
                  ? formatDate(currentUser.passwordUpdatedAt)
                  : "Belum pernah"}
              </dd>
            </div>
            <div>
              <dt>Sesi berakhir</dt>
              <dd>{sessionExpiresAt ? formatDate(sessionExpiresAt) : "Sesi ini"}</dd>
            </div>
            {isCustomer && (
              <div>
                <dt>Perusahaan</dt>
                <dd>{linkedCustomer?.company ?? "-"}</dd>
              </div>
            )}
          </dl>

          {!isCustomer && (
            <form className="form-stack" onSubmit={handleProfileSubmit}>
              <h3 className="panel-title">Data Diri</h3>
              <div className="field">
                <label htmlFor="profile-name">Nama lengkap</label>
                <input
                  id="profile-name"
                  className="input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="profile-phone">Nomor telepon / WhatsApp</label>
                <input
                  id="profile-phone"
                  className="input"
                  value={phone}
                  placeholder="0812-xxxx-xxxx"
                  onChange={(event) => setPhone(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="profile-title">Jabatan</label>
                <input
                  id="profile-title"
                  className="input"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="profile-email">Email (tidak dapat diubah)</label>
                <input id="profile-email" className="input" value={currentUser.email} disabled />
              </div>
              {profileError && (
                <p className="form-error" role="alert">
                  {profileError}
                </p>
              )}
              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                <CheckIcon size={18} />
                {savingProfile ? "Menyimpan…" : "Simpan Profil"}
              </button>
            </form>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Keamanan Akun</h3>
              <p className="panel-subtitle">Ganti kata sandi secara berkala.</p>
            </div>
            <span className="panel-badge">
              <ShieldIcon size={14} /> Terenkripsi
            </span>
          </div>

          <form className="form-stack" onSubmit={handlePasswordSubmit}>
            <div className="field">
              <label htmlFor="current-password">Kata sandi saat ini</label>
              <input
                id="current-password"
                className="input"
                type={showPasswords ? "text" : "password"}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="new-password">Kata sandi baru</label>
              <input
                id="new-password"
                className="input"
                type={showPasswords ? "text" : "password"}
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
              {newPassword && (
                <div className="password-strength">
                  <div className="progress">
                    <span
                      className={cn(
                        "progress-bar",
                        strength.score >= 4
                          ? "progress-aktif"
                          : strength.score >= 2
                            ? "progress-retail"
                            : "progress-nonaktif",
                      )}
                      style={{ width: `${Math.min(strength.score * 20, 100)}%` }}
                    />
                  </div>
                  <small>{strength.message}</small>
                </div>
              )}
            </div>
            <div className="field">
              <label htmlFor="confirm-password">Ulangi kata sandi baru</label>
              <input
                id="confirm-password"
                className="input"
                type={showPasswords ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </div>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={showPasswords}
                onChange={(event) => setShowPasswords(event.target.checked)}
              />
              <span>Tampilkan kata sandi</span>
            </label>
            {passwordError && (
              <p className="form-error" role="alert">
                {passwordError}
              </p>
            )}
            <button type="submit" className="btn btn-primary" disabled={savingPassword}>
              <ShieldIcon size={18} />
              {savingPassword ? "Memproses…" : "Ubah Kata Sandi"}
            </button>
          </form>

          <div className="panel-note">
            <span className="panel-note-icon">
              <AlertIcon size={16} />
            </span>
            <p>
              Mode demo menyimpan data di browser ini. Untuk keamanan produksi, gunakan
              autentikasi server (Supabase Auth) agar sesi dan kata sandi tidak dapat diubah
              dari konsol perangkat.
            </p>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={() => {
              logAudit("logout", "Mengakhiri semua sesi di perangkat ini");
              logout();
            }}
          >
            <LogoutIcon size={18} />
            Keluar dari perangkat ini
          </button>
        </section>

        <section className="panel settings-span">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Aktivitas Keamanan</h3>
              <p className="panel-subtitle">8 aktivitas terakhir pada akun Anda.</p>
            </div>
            <span className="panel-badge">
              <ClockIcon size={14} /> Audit log
            </span>
          </div>
          {myAudit.length === 0 ? (
            <p className="empty-state">Belum ada aktivitas tercatat.</p>
          ) : (
            <ul className="audit-list">
              {myAudit.map((entry) => (
                <li key={entry.id}>
                  <span className="audit-dot" aria-hidden="true" />
                  <div>
                    <strong>{entry.detail}</strong>
                    <small>
                      {entry.action} · {relativeTime(entry.createdAt)}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
