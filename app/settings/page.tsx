"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { DEFAULT_SETTINGS, type StoreSettings } from "@/lib/types";
import { formatIDR } from "@/lib/utils";
import { EmptyState } from "@/components/ui";
import {
  CheckIcon,
  QrCodeIcon,
  RefreshIcon,
  SettingsIcon,
  ShieldIcon,
  StoreIcon,
} from "@/components/icons";

export default function SettingsPage() {
  const { settings, updateSettings, isAdmin } = useApp();
  const { toast } = useToast();
  const [form, setForm] = useState<StoreSettings>(settings);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const update = <K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const handleQrisUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("File QRIS harus berupa gambar (PNG/JPG).", "error");
      return;
    }
    if (file.size > 1_500_000) {
      toast("Ukuran gambar QRIS maksimal 1,5 MB.", "warning");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      update("qrisImageUrl", String(reader.result || ""));
      toast("Gambar QRIS siap disimpan. Klik Simpan Pengaturan.", "info");
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.companyName.trim()) {
      toast("Nama toko wajib diisi.", "error");
      return;
    }
    if (form.taxEnabled && (form.taxPercent < 0 || form.taxPercent > 100)) {
      toast("Persentase PPN harus antara 0 - 100%.", "error");
      return;
    }
    updateSettings({
      ...form,
      companyName: form.companyName.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      whatsapp: form.whatsapp.trim(),
      bankName: form.bankName.trim(),
      bankAccount: form.bankAccount.trim(),
      bankHolder: form.bankHolder.trim(),
      receiptFooter: form.receiptFooter,
      taxPercent: Math.max(0, Math.min(100, Number(form.taxPercent) || 0)),
      minStockAlert: Math.max(0, Number(form.minStockAlert) || 0),
      expiryWarningDays: Math.max(1, Number(form.expiryWarningDays) || 30),
    });
    setSaved(true);
    toast("Pengaturan toko berhasil disimpan.", "success");
  };

  if (!isAdmin) {
    return (
      <AppShell
        title="Pengaturan Toko"
        subtitle="Konfigurasi identitas toko, pajak, rekening, dan struk kasir."
      >
        <EmptyState
          icon={<ShieldIcon size={36} />}
          title="Khusus Admin"
          description="Hanya Admin yang dapat mengubah pengaturan toko dan struk kasir."
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Pengaturan Toko"
      subtitle="Konfigurasi identitas toko, pajak (PPN), rekening transfer, QRIS, dan struk kasir POS."
      actions={
        <button
          type="button"
          className="button button-outline"
          onClick={() => {
            setForm({ ...DEFAULT_SETTINGS });
            setSaved(false);
            toast("Form diisi ulang dengan pengaturan default. Klik Simpan untuk menerapkan.", "info");
          }}
        >
          <RefreshIcon size={16} />
          <span>Default</span>
        </button>
      }
    >
      <form onSubmit={handleSubmit}>
        <div className="report-grid">
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Identitas Toko</h3>
                  <p className="panel-subtitle">Tampil di struk kasir dan pesan WhatsApp pelanggan.</p>
                </div>
                <span className="panel-badge">
                  <StoreIcon size={14} /> Toko
                </span>
              </div>
              <div className="settings-grid">
                <div className="form-group">
                  <label className="form-label">Nama Toko *</label>
                  <input
                    type="text"
                    className="input"
                    value={form.companyName}
                    onChange={(e) => update("companyName", e.target.value)}
                    placeholder="Ecco Frozen Food"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Nomor WhatsApp Toko</label>
                  <input
                    type="text"
                    className="input"
                    value={form.whatsapp}
                    onChange={(e) => update("whatsapp", e.target.value)}
                    placeholder="0812-3456-7890"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Alamat / Tagline</label>
                  <input
                    type="text"
                    className="input"
                    value={form.address}
                    onChange={(e) => update("address", e.target.value)}
                    placeholder="Pusat Frozen Food & Cold Chain"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Kota / Wilayah</label>
                  <input
                    type="text"
                    className="input"
                    value={form.city}
                    onChange={(e) => update("city", e.target.value)}
                    placeholder="Kota Semarang - Jawa Tengah"
                  />
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Pembayaran & Rekening</h3>
                  <p className="panel-subtitle">Info transfer bank dan gambar QRIS yang ditampilkan di kasir.</p>
                </div>
              </div>
              <div className="settings-grid">
                <div className="form-group">
                  <label className="form-label">Nama Bank</label>
                  <input
                    type="text"
                    className="input"
                    value={form.bankName}
                    onChange={(e) => update("bankName", e.target.value)}
                    placeholder="BCA"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Nomor Rekening</label>
                  <input
                    type="text"
                    className="input"
                    value={form.bankAccount}
                    onChange={(e) => update("bankAccount", e.target.value)}
                    placeholder="012-345-6789"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Atas Nama</label>
                  <input
                    type="text"
                    className="input"
                    value={form.bankHolder}
                    onChange={(e) => update("bankHolder", e.target.value)}
                    placeholder="Ecco Frozen"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">URL Gambar QRIS (Opsional)</label>
                  <input
                    type="url"
                    className="input"
                    value={form.qrisImageUrl.startsWith("data:") ? "" : form.qrisImageUrl}
                    onChange={(e) => update("qrisImageUrl", e.target.value)}
                    placeholder="https://... atau upload file di bawah"
                  />
                </div>
                <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                  <label className="form-label">Upload Gambar QRIS Toko</label>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="input"
                    style={{ height: "auto", padding: "8px" }}
                    onChange={handleQrisUpload}
                  />
                  <small style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>
                    Gambar disimpan di penyimpanan browser (mode demo) dan tampil di panel pembayaran QRIS kasir.
                  </small>
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Pajak (PPN) & Struk</h3>
                  <p className="panel-subtitle">Hitung PPN otomatis dan atur teks footer struk.</p>
                </div>
              </div>
              <div className="settings-grid">
                <div className="form-group">
                  <label className="form-label">Status PPN</label>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      height: "38px",
                      padding: "0 11px",
                      border: "1px solid var(--border-strong)",
                      borderRadius: "10px",
                      background: "var(--surface)",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={form.taxEnabled}
                      onChange={(e) => update("taxEnabled", e.target.checked)}
                    />
                    <span>{form.taxEnabled ? "PPN Aktif" : "PPN Nonaktif"}</span>
                  </label>
                </div>
                <div className="form-group">
                  <label className="form-label">Persentase PPN (%)</label>
                  <input
                    type="number"
                    className="input"
                    min={0}
                    max={100}
                    step={0.5}
                    value={form.taxPercent}
                    onChange={(e) => update("taxPercent", Number(e.target.value) || 0)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Batas Stok Menipis (unit)</label>
                  <input
                    type="number"
                    className="input"
                    min={0}
                    value={form.minStockAlert}
                    onChange={(e) => update("minStockAlert", Number(e.target.value) || 0)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Peringatan Kedaluwarsa (hari)</label>
                  <input
                    type="number"
                    className="input"
                    min={1}
                    value={form.expiryWarningDays}
                    onChange={(e) => update("expiryWarningDays", Number(e.target.value) || 30)}
                  />
                </div>
                <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                  <label className="form-label">Footer Struk</label>
                  <textarea
                    className="input"
                    rows={4}
                    value={form.receiptFooter}
                    onChange={(e) => update("receiptFooter", e.target.value)}
                    placeholder="* SIMPAN DALAM FREEZER (-18°C) *"
                  />
                  <small style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>
                    Mendukung baris baru. Teks ini dicetak di bagian bawah struk thermal dan WhatsApp.
                  </small>
                </div>
              </div>
            </section>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
              <button
                type="button"
                className="button button-outline"
                onClick={() => {
                  setForm(settings);
                  setSaved(false);
                }}
              >
                Batalkan Perubahan
              </button>
              <button type="submit" className="button button-primary">
                <CheckIcon size={16} />
                <span>Simpan Pengaturan</span>
              </button>
            </div>
          </div>

          {/* Preview */}
          <aside style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Pratinjau Struk</h3>
                  <p className="panel-subtitle">Tampilan ringkas header & footer struk.</p>
                </div>
                <span className="panel-badge">
                  <SettingsIcon size={14} /> Live
                </span>
              </div>
              <div className="pos-receipt" style={{ maxWidth: "100%" }}>
                <div style={{ textAlign: "center", marginBottom: "0.5rem" }}>
                  <div style={{ fontWeight: "bold", fontSize: "14px" }}>
                    {(form.companyName || "Nama Toko").toUpperCase()}
                  </div>
                  {form.address && <div>{form.address}</div>}
                  {form.city && <div>{form.city}</div>}
                  {form.whatsapp && <div>WA: {form.whatsapp}</div>}
                </div>
                <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Contoh Produk</span>
                  <span>{formatIDR(50000)}</span>
                </div>
                <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Subtotal</span>
                  <span>{formatIDR(50000)}</span>
                </div>
                {form.taxEnabled && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>PPN ({form.taxPercent}%)</span>
                    <span>{formatIDR(Math.round((50000 * form.taxPercent) / 100))}</span>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold" }}>
                  <span>GRAND TOTAL</span>
                  <span>
                    {formatIDR(
                      50000 + (form.taxEnabled ? Math.round((50000 * form.taxPercent) / 100) : 0),
                    )}
                  </span>
                </div>
                {form.bankName && form.bankAccount && (
                  <>
                    <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />
                    <div style={{ fontSize: "11px" }}>
                      Transfer: {form.bankName}
                      <br />
                      No. Rek: {form.bankAccount}
                      <br />
                      a.n. {form.bankHolder}
                    </div>
                  </>
                )}
                <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />
                <div style={{ textAlign: "center", fontSize: "11px", whiteSpace: "pre-line" }}>
                  {form.receiptFooter}
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Pratinjau QRIS</h3>
                  <p className="panel-subtitle">Gambar QRIS yang dilihat kasir saat metode QRIS dipilih.</p>
                </div>
              </div>
              <div
                style={{
                  width: "180px",
                  height: "180px",
                  margin: "0 auto",
                  borderRadius: "12px",
                  border: "1px solid var(--border)",
                  background: "#f8fafc",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}
              >
                {form.qrisImageUrl ? (
                  <img
                    src={form.qrisImageUrl}
                    alt="QRIS Toko"
                    style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  />
                ) : (
                  <div style={{ textAlign: "center", color: "var(--text-muted)" }}>
                    <QrCodeIcon size={64} style={{ margin: "0 auto 0.4rem" }} />
                    <div style={{ fontSize: "0.75rem" }}>QRIS belum diatur</div>
                  </div>
                )}
              </div>
              {form.qrisImageUrl && (
                <button
                  type="button"
                  className="button button-danger-outline"
                  style={{ marginTop: "0.75rem", width: "100%", justifyContent: "center" }}
                  onClick={() => update("qrisImageUrl", "")}
                >
                  Hapus Gambar QRIS
                </button>
              )}
            </section>

            {saved && (
              <div
                className="panel"
                style={{
                  padding: "0.85rem 1rem",
                  borderLeft: "4px solid var(--green)",
                  fontSize: "0.82rem",
                  color: "#15803d",
                  fontWeight: 600,
                }}
              >
                <CheckIcon size={15} style={{ verticalAlign: "middle", marginRight: "0.35rem" }} />
                Pengaturan tersimpan dan langsung diterapkan ke kasir.
              </div>
            )}
          </aside>
        </div>
      </form>
    </AppShell>
  );
}
