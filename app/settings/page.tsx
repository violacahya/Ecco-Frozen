"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { DEFAULT_SETTINGS, useApp } from "@/lib/app-context";
import type { AppSettings } from "@/lib/types";
import { formatDateTime, relativeTime } from "@/lib/utils";
import {
  AlertIcon,
  CheckIcon,
  DownloadIcon,
  RefreshIcon,
  ShieldIcon,
} from "@/components/icons";
import { cn } from "@/lib/utils";

export default function SettingsPage() {
  const {
    isAdmin,
    settings,
    updateSettings,
    auditLog,
    exportBackup,
    importBackup,
    resetDemoData,
  } = useApp();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [restoreText, setRestoreText] = useState("");

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    updateSettings(form);
    setSaving(false);
    toast("Pengaturan perusahaan berhasil disimpan.");
  };

  const handleDownload = () => {
    const payload = exportBackup();
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ecco-crm-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast("Cadangan JSON berhasil diunduh.");
  };

  const handleRestoreText = (raw: string) => {
    if (!raw.trim()) {
      toast("Tidak ada data cadangan untuk dipulihkan.", "warning");
      return;
    }
    if (!window.confirm("Pulihkan data dari cadangan ini? Data saat ini akan diganti.")) return;
    const result = importBackup(raw);
    if (!result.ok) {
      toast(result.error ?? "Gagal memulihkan cadangan.", "error");
      return;
    }
    setRestoreText("");
    if (fileRef.current) fileRef.current.value = "";
    toast(`Cadangan dipulihkan: ${result.summary}.`);
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => handleRestoreText(String(reader.result ?? ""));
    reader.readAsText(file);
  };

  if (!isAdmin) {
    return (
      <AppShell title="Pengaturan" subtitle="Hanya admin yang dapat membuka halaman ini.">
        <section className="panel">
          <h3 className="panel-title">Akses ditolak</h3>
          <p className="panel-subtitle">
            Akun Anda tidak memiliki izin untuk mengubah pengaturan perusahaan.
          </p>
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Pengaturan"
      subtitle="Profil perusahaan, pajak, template struk, cadangan data, dan audit aktivitas."
      actions={
        <button type="submit" form="settings-form" className="btn btn-primary" disabled={saving}>
          <CheckIcon size={18} />
          {saving ? "Menyimpan…" : "Simpan Pengaturan"}
        </button>
      }
    >
      <div className="settings-grid">
        <form id="settings-form" className="panel" onSubmit={handleSave}>
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Profil Perusahaan</h3>
              <p className="panel-subtitle">Tampil pada invoice, struk, dan halaman publik.</p>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="set-company">Nama merek</label>
              <input
                id="set-company"
                className="input"
                value={form.companyName}
                onChange={(event) => update("companyName", event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="set-phone">Telepon</label>
              <input
                id="set-phone"
                className="input"
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="set-wa">WhatsApp (format 62…)</label>
              <input
                id="set-wa"
                className="input"
                value={form.whatsapp}
                onChange={(event) => update("whatsapp", event.target.value)}
              />
            </div>
            <div className="field settings-col-span">
              <label htmlFor="set-address">Alamat</label>
              <input
                id="set-address"
                className="input"
                value={form.address}
                onChange={(event) => update("address", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="set-city">Kota / provinsi</label>
              <input
                id="set-city"
                className="input"
                value={form.city}
                onChange={(event) => update("city", event.target.value)}
              />
            </div>
          </div>
        </form>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Pajak & Pembayaran</h3>
              <p className="panel-subtitle">Dipakai pada perhitungan invoice dan struk.</p>
            </div>
          </div>

          <div className="form-stack">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.taxEnabled}
                onChange={(event) => update("taxEnabled", event.target.checked)}
              />
              <span>Aktifkan PPN pada invoice</span>
            </label>
            <div className="field">
              <label htmlFor="set-tax">Persentase PPN (%)</label>
              <input
                id="set-tax"
                className="input"
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={form.taxPercent}
                onChange={(event) => update("taxPercent", Number(event.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="set-bank">Nama bank</label>
              <input
                id="set-bank"
                className="input"
                value={form.bankName}
                onChange={(event) => update("bankName", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="set-account">Nomor rekening</label>
              <input
                id="set-account"
                className="input"
                value={form.bankAccount}
                onChange={(event) => update("bankAccount", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="set-holder">Atas nama</label>
              <input
                id="set-holder"
                className="input"
                value={form.bankHolder}
                onChange={(event) => update("bankHolder", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="set-footer">Catatan kaki struk</label>
              <textarea
                id="set-footer"
                className="input"
                rows={3}
                value={form.receiptFooter}
                onChange={(event) => update("receiptFooter", event.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setForm(DEFAULT_SETTINGS);
                toast("Form dikembalikan ke nilai bawaan. Klik Simpan untuk menerapkan.", "info");
              }}
            >
              <RefreshIcon size={16} />
              Kembalikan nilai bawaan
            </button>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Cadangan & Pemulihan</h3>
              <p className="panel-subtitle">
                Ekspor seluruh data ke JSON, atau pulihkan dari file cadangan.
              </p>
            </div>
          </div>

          <div className="backup-actions">
            <button type="button" className="btn btn-primary" onClick={handleDownload}>
              <DownloadIcon size={18} />
              Unduh Cadangan JSON
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => fileRef.current?.click()}
            >
              <RefreshIcon size={18} />
              Pulihkan dari File
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={handleFile}
            />
          </div>

          <div className="field">
            <label htmlFor="restore-text">Atau tempel isi file cadangan</label>
            <textarea
              id="restore-text"
              className="input"
              rows={5}
              placeholder='{"app":"ecco-crm", ...}'
              value={restoreText}
              onChange={(event) => setRestoreText(event.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => handleRestoreText(restoreText)}
          >
            Pulihkan dari teks
          </button>

          <div className="panel-note">
            <span className="panel-note-icon">
              <AlertIcon size={16} />
            </span>
            <p>
              Cadangan memuat data akun (termasuk hash kata sandi) dan pelanggan. Simpan file
              di tempat aman dan jangan dibagikan.
            </p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Zona Berbahaya</h3>
              <p className="panel-subtitle">Tindakan berikut tidak dapat dibatalkan.</p>
            </div>
          </div>
          <div className="danger-zone">
            <div>
              <strong>Atur ulang data demo</strong>
              <p>
                Menghapus seluruh perubahan dan mengembalikan data contoh. Unduh cadangan
                terlebih dahulu bila diperlukan.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (
                  window.confirm(
                    "Yakin mengatur ulang seluruh data? Semua perubahan lokal akan hilang.",
                  )
                ) {
                  resetDemoData();
                }
              }}
            >
              <RefreshIcon size={18} />
              Atur Ulang Data
            </button>
          </div>
        </section>

        <section className="panel settings-span">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Audit Log</h3>
              <p className="panel-subtitle">
                {auditLog.length} aktivitas terakhir pada perangkat ini.
              </p>
            </div>
            <span className="panel-badge">
              <ShieldIcon size={14} /> Keamanan
            </span>
          </div>

          {auditLog.length === 0 ? (
            <p className="empty-state">Belum ada aktivitas.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Aksi</th>
                    <th>Pelaku</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLog.slice(0, 30).map((entry) => (
                    <tr key={entry.id}>
                      <td className="cell-muted" title={formatDateTime(entry.createdAt)}>
                        {relativeTime(entry.createdAt)}
                      </td>
                      <td>
                        <span className={cn("badge", "badge-soft")}>{entry.action}</span>
                      </td>
                      <td className="cell-strong">{entry.actorName}</td>
                      <td>{entry.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
