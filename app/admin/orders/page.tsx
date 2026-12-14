"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { formatDate, formatIDR } from "@/lib/utils";
import {
  adminConfirmOrderPayment,
  adminSetShippingCost,
  adminUpdateOrderStatus,
  getOrders,
} from "@/lib/supabase/service";
import type { OrderWithItems } from "@/lib/supabase/database.types";
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  FilterIcon,
  PackageIcon,
  RefreshIcon,
  SearchIcon,
  ShieldIcon,
  TruckIcon,
} from "@/components/icons";
import { EmptyState, Modal, Spinner } from "@/components/ui";

const STATUS_OPTIONS = [
  { value: "semua", label: "Semua Status" },
  { value: "menunggu_ongkir", label: "Menunggu Ongkir" },
  { value: "menunggu_pembayaran", label: "Menunggu Pembayaran" },
  { value: "menunggu_konfirmasi", label: "Menunggu Konfirmasi" },
  { value: "diproses", label: "Diproses (Cold Storage)" },
  { value: "dikirim", label: "Dalam Pengiriman" },
  { value: "selesai", label: "Selesai" },
  { value: "dibatalkan", label: "Dibatalkan" },
];

export default function AdminOrdersPage() {
  const { isAdmin, isStaff } = useApp();
  const { toast } = useToast();

  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("semua");
  const [search, setSearch] = useState("");

  // Modals
  const [shippingModalOrder, setShippingModalOrder] = useState<OrderWithItems | null>(null);
  const [shippingCostInput, setShippingCostInput] = useState<number>(15000);
  const [shippingNotes, setShippingNotes] = useState("");
  const [submittingShipping, setSubmittingShipping] = useState(false);

  const [confirmModalOrder, setConfirmModalOrder] = useState<OrderWithItems | null>(null);
  const [submittingConfirm, setSubmittingConfirm] = useState(false);

  const [shipModalOrder, setShipModalOrder] = useState<OrderWithItems | null>(null);
  const [trackingNumberInput, setTrackingNumberInput] = useState("");
  const [submittingShip, setSubmittingShip] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await getOrders({
        status: statusFilter !== "semua" ? statusFilter : undefined,
      });
      setOrders(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  if (!isAdmin && !isStaff) {
    return (
      <AppShell title="Akses Terbatas" subtitle="Hanya staf atau admin yang dapat mengelola pesanan.">
        <EmptyState
          icon={<ShieldIcon size={36} />}
          title="Akses Ditolak"
          description="Anda tidak memiliki wewenang untuk membuka modul pengelolaan pesanan admin."
        />
      </AppShell>
    );
  }

  const filteredOrders = orders.filter((o) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      o.order_number.toLowerCase().includes(q) ||
      o.recipient_name.toLowerCase().includes(q) ||
      o.recipient_phone.toLowerCase().includes(q)
    );
  });

  const handleSaveShippingCost = async () => {
    if (!shippingModalOrder) return;
    if (shippingCostInput < 0) {
      toast("Ongkir tidak boleh bernilai negatif.", "error");
      return;
    }
    setSubmittingShipping(true);
    const res = await adminSetShippingCost(
      shippingModalOrder.id,
      shippingCostInput,
      shippingNotes.trim() || undefined,
    );
    if (res.ok) {
      toast(
        `Ongkir GoSend ${formatIDR(shippingCostInput)} berhasil ditetapkan untuk ${shippingModalOrder.order_number}!`,
        "success",
      );
      setShippingModalOrder(null);
      await loadData();
    } else {
      toast(res.error || "Gagal menetapkan ongkos kirim.", "error");
    }
    setSubmittingShipping(false);
  };

  const handleConfirmPayment = async () => {
    if (!confirmModalOrder) return;
    setSubmittingConfirm(true);
    const res = await adminConfirmOrderPayment(confirmModalOrder.id);
    if (res.ok) {
      toast(
        `Pembayaran ${confirmModalOrder.order_number} dikonfirmasi! Stok produk berhasil dikurangi secara atomik.`,
        "success",
      );
      setConfirmModalOrder(null);
      await loadData();
    } else {
      toast(res.error || "Gagal mengonfirmasi pembayaran.", "error");
    }
    setSubmittingConfirm(false);
  };

  const handleDispatchOrder = async () => {
    if (!shipModalOrder) return;
    setSubmittingShip(true);
    const res = await adminUpdateOrderStatus(shipModalOrder.id, "dikirim", {
      trackingNumber: trackingNumberInput.trim() || "GoSend Instant",
    });
    if (res.ok) {
      toast(`Pesanan ${shipModalOrder.order_number} telah diserahkan ke kurir GoSend!`, "success");
      setShipModalOrder(null);
      setTrackingNumberInput("");
      await loadData();
    } else {
      toast(res.error || "Gagal memperbarui status pengiriman.", "error");
    }
    setSubmittingShip(false);
  };

  const handleCompleteOrder = async (orderId: string, orderNumber: string) => {
    if (!confirm(`Tandai pesanan ${orderNumber} sebagai telah diterima dan selesai?`)) return;
    const res = await adminUpdateOrderStatus(orderId, "selesai");
    if (res.ok) {
      toast(`Pesanan ${orderNumber} selesai!`, "success");
      await loadData();
    } else {
      toast(res.error || "Gagal menyelesaikan pesanan.", "error");
    }
  };

  const handleCancelOrder = async (orderId: string, orderNumber: string) => {
    if (
      !confirm(
        `Batalkan pesanan ${orderNumber}? Jika pesanan sudah diproses, stok akan dikembalikan secara otomatis.`,
      )
    )
      return;
    const res = await adminUpdateOrderStatus(orderId, "dibatalkan");
    if (res.ok) {
      toast(`Pesanan ${orderNumber} dibatalkan.`, "info");
      await loadData();
    } else {
      toast(res.error || "Gagal membatalkan pesanan.", "error");
    }
  };

  return (
    <AppShell
      title="Kelola Pesanan Online (GoSend)"
      subtitle="Tetapkan ongkir, verifikasi bukti pembayaran, dan pantau pengiriman cold-chain Kota Semarang."
      actions={
        <button type="button" className="btn btn-outline" onClick={loadData}>
          <RefreshIcon size={16} />
          Segarkan Data
        </button>
      }
    >
      {/* Search & Filter Bar */}
      <div
        className="panel"
        style={{
          display: "flex",
          gap: "12px",
          flexWrap: "wrap",
          alignItems: "center",
          marginBottom: "20px",
          padding: "16px",
        }}
      >
        <div className="input-icon-wrap" style={{ flex: 1, minWidth: "220px" }}>
          <SearchIcon size={17} />
          <input
            type="text"
            placeholder="Cari nomor pesanan atau nama penerima…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <FilterIcon size={16} style={{ color: "#64748b" }} />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Orders Table */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "60px 20px" }}>
          <Spinner label="Memuat data pesanan online…" />
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="panel" style={{ padding: "50px 20px", textAlign: "center" }}>
          <EmptyState
            icon={<PackageIcon size={36} />}
            title="Tidak Ada Pesanan"
            description={
              statusFilter === "semua"
                ? "Belum ada pesanan online yang masuk dari Customer Portal."
                : `Tidak ada pesanan dengan status '${statusFilter}'.`
            }
          />
        </div>
      ) : (
        <div className="panel" style={{ padding: 0, overflowX: "auto" }}>
          <table className="table" style={{ width: "100%", fontSize: "13px" }}>
            <thead>
              <tr style={{ background: "#f8fafc", textAlign: "left" }}>
                <th style={{ padding: "12px 16px" }}>No. Pesanan</th>
                <th style={{ padding: "12px 16px" }}>Penerima & Alamat</th>
                <th style={{ padding: "12px 16px" }}>Item Barang</th>
                <th style={{ padding: "12px 16px" }}>Total Belanja</th>
                <th style={{ padding: "12px 16px" }}>Status</th>
                <th style={{ padding: "12px 16px", textAlign: "right" }}>Tindakan Admin</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((order) => {
                const totalQty = (order.items || []).reduce((s, it) => s + it.quantity, 0);

                return (
                  <tr key={order.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "14px 16px", verticalAlign: "top" }}>
                      <strong style={{ color: "#0f172a", display: "block" }}>
                        {order.order_number}
                      </strong>
                      <span style={{ fontSize: "11px", color: "#64748b" }}>
                        {formatDate(order.created_at)}
                      </span>
                    </td>

                    <td style={{ padding: "14px 16px", verticalAlign: "top", maxWidth: "260px" }}>
                      <strong>{order.recipient_name}</strong>
                      <div style={{ color: "#0284c7", fontSize: "12px" }}>
                        {order.recipient_phone}
                      </div>
                      <div
                        style={{
                          fontSize: "12px",
                          color: "#64748b",
                          marginTop: "2px",
                          lineHeight: 1.3,
                        }}
                      >
                        {order.shipping_address}, {order.shipping_city}
                      </div>
                      {order.customer_notes && (
                        <div style={{ fontSize: "11px", color: "#b45309", marginTop: "2px" }}>
                          Catatan: {order.customer_notes}
                        </div>
                      )}
                    </td>

                    <td style={{ padding: "14px 16px", verticalAlign: "top" }}>
                      <div>{totalQty} pack total</div>
                      <small style={{ color: "#64748b" }}>
                        {(order.items || []).map((i) => i.product_name).join(", ")}
                      </small>
                    </td>

                    <td style={{ padding: "14px 16px", verticalAlign: "top" }}>
                      <strong style={{ color: "#0284c7" }}>
                        {formatIDR(order.total_amount)}
                      </strong>
                      <div style={{ fontSize: "11px", color: "#64748b" }}>
                        Ongkir:{" "}
                        {order.shipping_cost > 0
                          ? formatIDR(order.shipping_cost)
                          : "Belum Ditetapkan"}
                      </div>
                    </td>

                    <td style={{ padding: "14px 16px", verticalAlign: "top" }}>
                      <span
                        className="badge"
                        style={{
                          textTransform: "capitalize",
                          padding: "4px 8px",
                          fontSize: "11px",
                          fontWeight: 700,
                        }}
                      >
                        {order.status.replace(/_/g, " ")}
                      </span>
                      {order.tracking_number && (
                        <div style={{ fontSize: "11px", color: "#0284c7", marginTop: "4px" }}>
                          Resi: {order.tracking_number}
                        </div>
                      )}
                    </td>

                    <td style={{ padding: "14px 16px", verticalAlign: "top", textAlign: "right" }}>
                      <div
                        style={{
                          display: "flex",
                          gap: "6px",
                          justifyContent: "flex-end",
                          flexWrap: "wrap",
                        }}
                      >
                        {/* 1. Menunggu Ongkir */}
                        {order.status === "menunggu_ongkir" && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              setShippingModalOrder(order);
                              setShippingCostInput(15000);
                              setShippingNotes("");
                            }}
                          >
                            Tetapkan Ongkir
                          </button>
                        )}

                        {/* 2. Menunggu Konfirmasi (Bukti Bayar) */}
                        {order.status === "menunggu_konfirmasi" && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ background: "#16a34a", borderColor: "#16a34a" }}
                            onClick={() => setConfirmModalOrder(order)}
                          >
                            Periksa & Konfirmasi
                          </button>
                        )}

                        {/* 3. Diproses (Sudah konfirmasi, siap kirim) */}
                        {order.status === "diproses" && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              setShipModalOrder(order);
                              setTrackingNumberInput("GoSend - " + order.recipient_name);
                            }}
                          >
                            <TruckIcon size={14} />
                            Kirim GoSend
                          </button>
                        )}

                        {/* 4. Dikirim (Menuju selesai) */}
                        {order.status === "dikirim" && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleCompleteOrder(order.id, order.order_number)}
                          >
                            <CheckIcon size={14} />
                            Tandai Selesai
                          </button>
                        )}

                        {/* Batalkan Pesanan */}
                        {order.status !== "selesai" && order.status !== "dibatalkan" && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: "#ef4444" }}
                            onClick={() => handleCancelOrder(order.id, order.order_number)}
                          >
                            Batal
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Tetapkan Ongkir */}
      {shippingModalOrder && (
        <Modal
          open={Boolean(shippingModalOrder)}
          title={`Tetapkan Ongkos Kirim GoSend - ${shippingModalOrder.order_number}`}
          onClose={() => setShippingModalOrder(null)}
          size="sm"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div
              style={{
                background: "#f8fafc",
                padding: "12px",
                borderRadius: "8px",
                fontSize: "13px",
              }}
            >
              <div>
                <strong>Tujuan Pengiriman:</strong>
              </div>
              <div style={{ color: "#334155", marginTop: "2px" }}>
                {shippingModalOrder.shipping_address}, {shippingModalOrder.shipping_city}
              </div>
              <div style={{ color: "#0284c7", marginTop: "4px" }}>
                Penerima: {shippingModalOrder.recipient_name} ({shippingModalOrder.recipient_phone})
              </div>
            </div>

            <div className="field">
              <label htmlFor="ongkir-input">Nominal Tarif GoSend (Rp)</label>
              <input
                id="ongkir-input"
                type="number"
                min={0}
                step={1000}
                value={shippingCostInput}
                onChange={(e) => setShippingCostInput(Number(e.target.value))}
                required
              />
              <small style={{ color: "#64748b" }}>
                Masukkan tarif GoSend sesuai kalkulasi jarak alamat pelanggan di Semarang.
              </small>
            </div>

            <div className="field">
              <label htmlFor="notes-input">Catatan Admin (Opsional)</label>
              <input
                id="notes-input"
                type="text"
                placeholder="Contoh: Jarak 4.2 KM dari Cold Storage"
                value={shippingNotes}
                onChange={(e) => setShippingNotes(e.target.value)}
              />
            </div>

            <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={() => setShippingModalOrder(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 2 }}
                disabled={submittingShipping}
                onClick={handleSaveShippingCost}
              >
                {submittingShipping ? <Spinner label="Menyimpan…" /> : "Simpan & Buka Pembayaran"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Verifikasi Pembayaran & Atomic Stock Decrement */}
      {confirmModalOrder && (
        <Modal
          open={Boolean(confirmModalOrder)}
          title={`Konfirmasi Pembayaran - ${confirmModalOrder.order_number}`}
          onClose={() => setConfirmModalOrder(null)}
          size="md"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div
              style={{
                background: "#f0fdf4",
                border: "1px solid #bbf7d0",
                padding: "12px",
                borderRadius: "8px",
                fontSize: "13px",
              }}
            >
              <div style={{ color: "#166534", fontWeight: 700, marginBottom: "4px" }}>
                Total Wajib Bayar: {formatIDR(confirmModalOrder.total_amount)}
              </div>
              <div style={{ color: "#475569" }}>
                Termasuk Ongkir GoSend: {formatIDR(confirmModalOrder.shipping_cost)}
              </div>
            </div>

            <div>
              <strong>Bukti Transfer Pembeli:</strong>
              <div
                style={{
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  padding: "12px",
                  borderRadius: "8px",
                  marginTop: "6px",
                  wordBreak: "break-all",
                  fontSize: "13px",
                }}
              >
                {confirmModalOrder.payment_proof_url ? (
                  confirmModalOrder.payment_proof_url.startsWith("http") ? (
                    <a
                      href={confirmModalOrder.payment_proof_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-link"
                      style={{ fontWeight: 600 }}
                    >
                      Buka Foto Bukti Transfer ↗
                    </a>
                  ) : (
                    <span>Bukti: {confirmModalOrder.payment_proof_url}</span>
                  )
                ) : (
                  <span style={{ color: "#ef4444" }}>Belum ada bukti transfer diunggah.</span>
                )}
              </div>
            </div>

            <div
              style={{
                background: "#fffbeb",
                border: "1px solid #fef3c7",
                padding: "12px",
                borderRadius: "8px",
                fontSize: "12px",
                color: "#92400e",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 700 }}>
                <AlertIcon size={16} />
                Pemberitahuan Transaksi Stok Atomik:
              </div>
              <p style={{ margin: "4px 0 0", lineHeight: 1.5 }}>
                Saat Anda mengklik tombol <strong>Konfirmasi Pembayaran</strong> di bawah, sistem
                database akan memeriksa dan mengurangi kuantitas stok produk beku secara langsung.
                Jika stok produk tidak mencukupi, konfirmasi akan ditolak secara aman.
              </p>
            </div>

            <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={() => setConfirmModalOrder(null)}
              >
                Tutup
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 2, background: "#16a34a", borderColor: "#16a34a" }}
                disabled={submittingConfirm}
                onClick={handleConfirmPayment}
              >
                {submittingConfirm ? <Spinner label="Memeriksa stok…" /> : "Konfirmasi & Potong Stok"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Kirim GoSend */}
      {shipModalOrder && (
        <Modal
          open={Boolean(shipModalOrder)}
          title={`Pengiriman GoSend - ${shipModalOrder.order_number}`}
          onClose={() => setShipModalOrder(null)}
          size="sm"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <p style={{ margin: 0, fontSize: "13px", color: "#475569" }}>
              Masukkan nama driver GoSend atau nomor resi pelacakan untuk pembeli:
            </p>

            <div className="field">
              <label htmlFor="ship-driver">Nama Driver / No. Resi</label>
              <input
                id="ship-driver"
                type="text"
                placeholder="Contoh: GoSend - Bpk. Joko (0812-xxx)"
                value={trackingNumberInput}
                onChange={(e) => setTrackingNumberInput(e.target.value)}
                required
              />
            </div>

            <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={() => setShipModalOrder(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 2 }}
                disabled={submittingShip}
                onClick={handleDispatchOrder}
              >
                {submittingShip ? <Spinner label="Menyimpan…" /> : "Serahkan ke Kurir"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
