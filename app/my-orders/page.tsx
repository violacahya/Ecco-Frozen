"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { formatDate, formatIDR } from "@/lib/utils";
import { BUSINESS } from "@/lib/business";
import { customerSubmitPaymentProof, getOrders } from "@/lib/supabase/service";
import type { OrderWithItems } from "@/lib/supabase/database.types";
import {
  CartIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  PackageIcon,
  ShieldIcon,
  SnowflakeIcon,
  TruckIcon,
} from "@/components/icons";
import { EmptyState, Modal, Spinner } from "@/components/ui";

const STATUS_MAP: Record<
  string,
  { label: string; bg: string; color: string; desc: string }
> = {
  menunggu_ongkir: {
    label: "Menunggu Ongkir",
    bg: "#fef3c7",
    color: "#b45309",
    desc: "Admin sedang menghitung tarif GoSend Instant sesuai jarak alamat Anda.",
  },
  menunggu_pembayaran: {
    label: "Menunggu Pembayaran",
    bg: "#e0f2fe",
    color: "#0284c7",
    desc: "Ongkir telah ditetapkan. Silakan lakukan transfer bank dan unggah bukti transfer.",
  },
  menunggu_konfirmasi: {
    label: "Menunggu Konfirmasi",
    bg: "#f3e8ff",
    color: "#7e22ce",
    desc: "Bukti transfer telah dikirim. Admin sedang memverifikasi pembayaran Anda.",
  },
  diproses: {
    label: "Diproses di Cold Storage",
    bg: "#ecfdf5",
    color: "#059669",
    desc: "Pembayaran terverifikasi! Produk sedang dikemas dalam thermal box (-18°C).",
  },
  dikirim: {
    label: "Dalam Pengiriman GoSend Instant",
    bg: "#e0f2fe",
    color: "#0369a1",
    desc: "Driver GoSend sedang menuju ke alamat pengiriman Anda.",
  },
  selesai: {
    label: "Selesai",
    bg: "#dcfce7",
    color: "#16a34a",
    desc: "Pesanan telah diterima dengan baik.",
  },
  dibatalkan: {
    label: "Dibatalkan",
    bg: "#fee2e2",
    color: "#dc2626",
    desc: "Pesanan dibatalkan.",
  },
};

export default function MyOrdersPage() {
  const { currentUser, settings } = useApp();
  const { toast } = useToast();

  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<OrderWithItems | null>(null);

  // Upload proof modal state
  const [uploadModalOrder, setUploadModalOrder] = useState<OrderWithItems | null>(null);
  const [proofUrl, setProofUrl] = useState("");
  const [submittingProof, setSubmittingProof] = useState(false);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const data = await getOrders(
        currentUser ? { customerId: currentUser.id } : undefined,
      );
      setOrders(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [currentUser]);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast(`${label} berhasil disalin!`, "info");
  };

  const handleUploadProof = async () => {
    if (!uploadModalOrder) return;
    if (!proofUrl.trim()) {
      toast("Harap masukkan URL atau nama file bukti transfer.", "error");
      return;
    }
    setSubmittingProof(true);
    const res = await customerSubmitPaymentProof(uploadModalOrder.id, proofUrl.trim());
    if (res.ok) {
      toast("Bukti transfer berhasil dikirim. Menunggu verifikasi admin.", "success");
      setUploadModalOrder(null);
      setProofUrl("");
      await loadOrders();
    } else {
      toast(res.error || "Gagal mengirim bukti pembayaran.", "error");
    }
    setSubmittingProof(false);
  };

  return (
    <AppShell
      title="Pesanan Saya"
      subtitle={`Pantau status pengiriman ${BUSINESS.shippingMethod} dan riwayat transaksi makanan beku Anda.`}
      actions={
        <Link href="/catalog" className="btn btn-primary">
          <CartIcon size={16} />
          Pesan Produk Baru
        </Link>
      }
    >
      {loading ? (
        <div style={{ textAlign: "center", padding: "60px 20px" }}>
          <Spinner label="Memuat riwayat pesanan…" />
        </div>
      ) : orders.length === 0 ? (
        <div className="panel" style={{ padding: "60px 20px", textAlign: "center" }}>
          <EmptyState
            icon={<PackageIcon size={40} />}
            title="Belum Ada Pesanan"
            description="Anda belum melakukan pemesanan online. Pilih produk favorit Anda dari katalog dan buat pesanan pertama Anda!"
          />
          <div style={{ marginTop: "20px" }}>
            <Link href="/catalog" className="btn btn-primary">
              Buka Katalog Produk
            </Link>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {orders.map((order) => {
            const st = STATUS_MAP[order.status] || {
              label: order.status,
              bg: "#f1f5f9",
              color: "#475569",
              desc: "",
            };

            return (
              <div
                key={order.id}
                className="panel"
                style={{
                  padding: "20px",
                  borderLeft: `5px solid ${st.color}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: "14px",
                }}
              >
                {/* Header Pesanan */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    flexWrap: "wrap",
                    gap: "10px",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <strong style={{ fontSize: "16px", color: "#0f172a" }}>
                        {order.order_number}
                      </strong>
                      <span
                        style={{
                          background: st.bg,
                          color: st.color,
                          fontSize: "12px",
                          fontWeight: 700,
                          padding: "3px 10px",
                          borderRadius: "999px",
                        }}
                      >
                        {st.label}
                      </span>
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#64748b" }}>
                      Dipesan pada {formatDate(order.created_at)} · Kirim ke {order.recipient_name} (
                      {order.shipping_city})
                    </p>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <span style={{ fontSize: "18px", fontWeight: 800, color: "#0284c7" }}>
                      {formatIDR(order.total_amount)}
                    </span>
                    <div style={{ fontSize: "12px", color: "#64748b" }}>
                      Ongkir:{" "}
                      {order.shipping_cost > 0
                        ? formatIDR(order.shipping_cost)
                        : "Menunggu Penentuan"}
                    </div>
                  </div>
                </div>

                {/* Deskripsi Status Saat Ini */}
                <div
                  style={{
                    background: "#f8fafc",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    color: "#334155",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <ClockIcon size={16} style={{ color: st.color, flexShrink: 0 }} />
                  <span>{st.desc}</span>
                </div>

                {/* Tracking GoSend jika sedang dikirim */}
                {order.tracking_number && (
                  <div
                    style={{
                      background: "#eff6ff",
                      border: "1px solid #bfdbfe",
                      padding: "10px 14px",
                      borderRadius: "8px",
                      fontSize: "13px",
                      color: "#1e40af",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <TruckIcon size={18} />
                    <span>
                      <strong>Driver / Resi GoSend Instant:</strong> {order.tracking_number}
                    </span>
                  </div>
                )}

                {/* Daftar Item Singkat */}
                <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: "12px" }}>
                  <div style={{ fontSize: "13px", color: "#475569", lineHeight: 1.6 }}>
                    {(order.items || []).map((it) => (
                      <span
                        key={it.id}
                        style={{
                          display: "inline-block",
                          background: "#f1f5f9",
                          padding: "2px 8px",
                          borderRadius: "4px",
                          marginRight: "6px",
                          marginBottom: "4px",
                        }}
                      >
                        {it.product_name} ({it.quantity}x)
                      </span>
                    ))}
                  </div>
                </div>

                {/* Action Buttons */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: "10px",
                    alignItems: "center",
                    borderTop: "1px solid #f1f5f9",
                    paddingTop: "12px",
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setSelectedOrder(order)}
                  >
                    Lihat Rincian Pesanan
                  </button>

                  {/* Tombol Khusus saat Menunggu Pembayaran */}
                  {order.status === "menunggu_pembayaran" && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setUploadModalOrder(order);
                        setProofUrl("");
                      }}
                      style={{ fontWeight: 700 }}
                    >
                      Unggah Bukti Transfer
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Detail Pesanan */}
      {selectedOrder && (
        <Modal
          open={Boolean(selectedOrder)}
          title={`Rincian Pesanan: ${selectedOrder.order_number}`}
          onClose={() => setSelectedOrder(null)}
          size="md"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div
              style={{
                background: "#f8fafc",
                padding: "12px",
                borderRadius: "8px",
                fontSize: "13px",
              }}
            >
              <p style={{ margin: "0 0 4px" }}>
                <strong>Penerima:</strong> {selectedOrder.recipient_name} (
                {selectedOrder.recipient_phone})
              </p>
              <p style={{ margin: "0 0 4px" }}>
                <strong>Alamat:</strong> {selectedOrder.shipping_address},{" "}
                {selectedOrder.shipping_city}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Pengiriman:</strong> {selectedOrder.shipping_method}
              </p>
            </div>

            <div>
              <h4 style={{ fontSize: "14px", fontWeight: 700, marginBottom: "8px" }}>
                Item Produk
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {(selectedOrder.items || []).map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "13px",
                      borderBottom: "1px solid #f1f5f9",
                      paddingBottom: "6px",
                    }}
                  >
                    <span>
                      {item.product_name} ({item.quantity} {item.unit})
                    </span>
                    <strong>{formatIDR(item.subtotal)}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                borderTop: "1px solid #e2e8f0",
                paddingTop: "12px",
                fontSize: "14px",
                display: "flex",
                flexDirection: "column",
                gap: "6px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#64748b" }}>Ongkos Kirim GoSend:</span>
                <span style={{ fontWeight: 600 }}>
                  {selectedOrder.shipping_cost > 0
                    ? formatIDR(selectedOrder.shipping_cost)
                    : "Menunggu penentuan"}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "16px",
                  fontWeight: 800,
                  color: "#0284c7",
                }}
              >
                <span>Total Pembayaran:</span>
                <span>{formatIDR(selectedOrder.total_amount)}</span>
              </div>
            </div>

            {selectedOrder.status === "menunggu_pembayaran" && (
              <div
                style={{
                  background: "#eff6ff",
                  border: "1px solid #bfdbfe",
                  borderRadius: "8px",
                  padding: "14px",
                  fontSize: "13px",
                }}
              >
                <strong style={{ color: "#1e40af", display: "block", marginBottom: "6px" }}>
                  Rekening Transfer Bank {BUSINESS.brandName}:
                </strong>
                {settings.bankAccounts.map((account) => (
                  <p key={`${account.bank}-${account.account}`} style={{ margin: "2px 0" }}>
                    • <strong>{account.bank}:</strong> {account.account} (a.n. {account.holder})
                  </p>
                ))}
                <p style={{ margin: "2px 0", fontSize: "12px", color: "#475569" }}>
                  Transfer sesuai total pembayaran, lalu unggah bukti transfer melalui tombol
                  yang tersedia.
                </p>
              </div>
            )}

            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setSelectedOrder(null)}
            >
              Tutup
            </button>
          </div>
        </Modal>
      )}

      {/* Modal Unggah Bukti Transfer */}
      {uploadModalOrder && (
        <Modal
          open={Boolean(uploadModalOrder)}
          title={`Unggah Bukti Transfer - ${uploadModalOrder.order_number}`}
          onClose={() => setUploadModalOrder(null)}
          size="sm"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div
              style={{
                background: "#f0f9ff",
                border: "1px solid #bae6fd",
                borderRadius: "8px",
                padding: "12px",
                fontSize: "13px",
              }}
            >
              <div style={{ color: "#0369a1", marginBottom: "4px" }}>
                Total Transfer Wajib:{" "}
                <strong style={{ fontSize: "15px" }}>
                  {formatIDR(uploadModalOrder.total_amount)}
                </strong>
              </div>
              <div style={{ color: "#64748b", fontSize: "12px" }}>
                Sudah termasuk ongkos kirim GoSend: {formatIDR(uploadModalOrder.shipping_cost)}
              </div>
            </div>

            <div className="field">
              <label htmlFor="proof-input">URL Bukti Transfer / Referensi Foto</label>
              <input
                id="proof-input"
                type="text"
                placeholder="https://... atau nama file struk transfer"
                value={proofUrl}
                onChange={(e) => setProofUrl(e.target.value)}
                required
              />
              <small style={{ color: "#64748b", marginTop: "4px", display: "block" }}>
                Masukkan URL foto bukti transfer m-banking / struk ATM Anda.
              </small>
            </div>

            <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={() => setUploadModalOrder(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 2 }}
                disabled={submittingProof || !proofUrl.trim()}
                onClick={handleUploadProof}
              >
                {submittingProof ? <Spinner label="Mengirim…" /> : "Kirim Bukti Pembayaran"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
