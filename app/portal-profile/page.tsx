"use client";

import { useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { BUSINESS, whatsappUrl } from "@/lib/business";
import {
  BuildingIcon,
  CheckIcon,
  MailIcon,
  MapPinIcon,
  MessageIcon,
  PhoneIcon,
  ShieldIcon,
  SnowflakeIcon,
  ThermometerIcon,
  TruckIcon,
  UserCheckIcon,
} from "@/components/icons";

export default function PortalProfilePage() {
  const { currentUser, linkedCustomer, isCustomer } = useApp();
  const { toast } = useToast();

  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketMessage, setTicketMessage] = useState("");
  const [submittingTicket, setSubmittingTicket] = useState(false);

  const handleSubmitTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) {
      toast("Harap lengkapi judul dan rincian pesan bantuan.", "warning");
      return;
    }
    setSubmittingTicket(true);
    setTimeout(() => {
      setSubmittingTicket(false);
      toast(`Pesan bantuan Anda telah dikirim ke Tim Layanan Pelanggan ${BUSINESS.brandName}.`, "success");
      setTicketSubject("");
      setTicketMessage("");
    }, 600);
  };

  return (
    <AppShell
      title="Profil & Bantuan Pelanggan"
      subtitle="Kelola informasi akun, panduan rantai pendingin, dan hubungi layanan pelanggan."
    >
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
        {/* Kolom Kiri: Profil Pengguna & Perusahaan */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          {/* Card Info Akun */}
          <div className="card" style={{ padding: "1.25rem" }}>
            <h3 style={{ margin: "0 0 1rem", fontSize: "1.05rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <UserCheckIcon size={18} />
              <span>Data Akun Terdaftar</span>
            </h3>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", fontSize: "0.9rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px dashed var(--border)", paddingBottom: "0.5rem" }}>
                <span style={{ color: "var(--text-muted)" }}>Nama Lengkap</span>
                <strong>{currentUser?.name || "-"}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px dashed var(--border)", paddingBottom: "0.5rem" }}>
                <span style={{ color: "var(--text-muted)" }}>Email Akun</span>
                <span>{currentUser?.email || "-"}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px dashed var(--border)", paddingBottom: "0.5rem" }}>
                <span style={{ color: "var(--text-muted)" }}>Nomor Telepon</span>
                <span>{currentUser?.phone || linkedCustomer?.phone || "-"}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px dashed var(--border)", paddingBottom: "0.5rem" }}>
                <span style={{ color: "var(--text-muted)" }}>Perusahaan / Afiliasi</span>
                <strong>{linkedCustomer?.company || "Pelanggan Retail Ecco"}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--text-muted)" }}>Wilayah Pengiriman</span>
                <span style={{ color: "var(--accent)", fontWeight: 600 }}>
                  {BUSINESS.shippingArea} ({BUSINESS.shippingMethod})
                </span>
              </div>
            </div>
          </div>

          {/* Card Panduan Cold Chain */}
          <div
            className="card"
            style={{
              padding: "1.25rem",
              backgroundColor: "rgba(14, 165, 233, 0.05)",
              border: "1px solid rgba(14, 165, 233, 0.2)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "#0284c7", marginBottom: "0.75rem" }}>
              <ThermometerIcon size={20} />
              <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>
                Standar Mutu Cold Chain (-18°C)
              </h3>
            </div>
            <ul style={{ margin: 0, paddingLeft: "1.25rem", fontSize: "0.85rem", lineHeight: 1.6, color: "var(--text-secondary)" }}>
              <li>
                <strong>Suhu Penyimpanan:</strong> Seluruh produk beku {BUSINESS.brandName} wajib disimpan di dalam freezer bersuhu minimal <code>-18°C</code>.
              </li>
              <li>
                <strong>Pengiriman GoSend Instant:</strong> Dikemas dengan thermal insulated cold-pack agar suhu tetap stabil selama perjalanan di Kota Semarang.
              </li>
              <li>
                <strong>Saat Pesanan Tiba:</strong> Harap langsung masukkan produk ke freezer sebelum kemasan dibuka untuk menjaga kesegaran daging dan protein.
              </li>
            </ul>
          </div>
        </div>

        {/* Kolom Kanan: Bantuan & Kontak Tim CS */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          {/* Card Kontak CS */}
          <div className="card" style={{ padding: "1.25rem" }}>
            <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.05rem" }}>Kontak Layanan Pelanggan</h3>
            <p style={{ margin: "0 0 1rem", fontSize: "0.85rem", color: "var(--text-muted)" }}>
              Butuh informasi stok partai besar, kustomisasi potongan daging, atau bantuan pesanan?
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <a
                href={whatsappUrl(
                  "Halo Admin Ecco Frozen Food, saya butuh bantuan",
                )}
                target="_blank"
                rel="noreferrer"
                className="button button-outline"
                style={{ justifyContent: "flex-start", gap: "0.75rem", padding: "0.6rem 0.85rem" }}
              >
                <PhoneIcon size={18} />
                <div style={{ textAlign: "left" }}>
                  <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>WhatsApp Admin / Sales</div>
                  <small style={{ color: "var(--text-muted)" }}>
                    {BUSINESS.whatsappDisplay} (Respon Cepat)
                  </small>
                </div>
              </a>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.75rem",
                  padding: "0.6rem 0.85rem",
                  borderRadius: "8px",
                  border: "1px solid var(--border)",
                }}
              >
                <MapPinIcon size={18} style={{ color: "var(--accent)" }} />
                <div style={{ fontSize: "0.85rem" }}>
                  <div style={{ fontWeight: 600 }}>Kantor &amp; Cold Storage</div>
                  <div style={{ color: "var(--text-muted)" }}>{BUSINESS.address}</div>
                  <div style={{ color: "var(--text-muted)" }}>{BUSINESS.hours}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Form Kirim Pesan Bantuan */}
          <div className="card" style={{ padding: "1.25rem" }}>
            <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.05rem" }}>Kirim Pertanyaan / Tiket Bantuan</h3>
            <form onSubmit={handleSubmitTicket} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontSize: "0.8rem" }}>
                  Topik / Subjek
                </label>
                <input
                  type="text"
                  className="input"
                  required
                  placeholder="Contoh: Pertanyaan seputar jadwal kirim GoSend"
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontSize: "0.8rem" }}>
                  Rincian Pesan
                </label>
                <textarea
                  className="input"
                  required
                  rows={3}
                  placeholder="Tuliskan pertanyaan atau kendala yang Anda alami..."
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="button button-primary"
                disabled={submittingTicket}
                style={{ alignSelf: "flex-end", marginTop: "0.25rem" }}
              >
                <MessageIcon size={16} />
                <span>{submittingTicket ? "Mengirim..." : "Kirim Pesan"}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
