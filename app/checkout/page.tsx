"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { formatIDR } from "@/lib/utils";
import { BUSINESS } from "@/lib/business";
import { createOnlineOrder } from "@/lib/supabase/service";
import {
  CartIcon,
  ChevronLeftIcon,
  ClockIcon,
  ShieldIcon,
  SnowflakeIcon,
  TruckIcon,
} from "@/components/icons";
import { Spinner } from "@/components/ui";

export default function CheckoutPage() {
  const { cart, clearCart, currentUser, refreshDbOrders } = useApp();
  const { toast } = useToast();
  const router = useRouter();

  const [recipientName, setRecipientName] = useState(currentUser?.name || "");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [shippingCity] = useState("Kota Semarang");
  const [postalCode, setPostalCode] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    if (cart.length === 0) {
      setError("Keranjang belanja kosong. Silakan pilih produk terlebih dahulu.");
      return;
    }

    if (!recipientName.trim()) {
      setError("Nama penerima wajib diisi.");
      return;
    }

    if (!recipientPhone.trim()) {
      setError("Nomor WhatsApp/telepon penerima wajib diisi.");
      return;
    }

    if (!shippingAddress.trim()) {
      setError("Alamat lengkap pengiriman wajib diisi.");
      return;
    }

    setSubmitting(true);

    try {
      const orderItems = cart.map((i) => ({
        productId: i.productId,
        productName: i.name,
        unit: i.unit,
        price: i.price,
        quantity: i.quantity,
      }));

      const res = await createOnlineOrder({
        customerId: currentUser?.id || null,
        recipientName: recipientName.trim(),
        recipientPhone: recipientPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        shippingCity: "Kota Semarang",
        shippingPostalCode: postalCode.trim() || undefined,
        customerNotes: customerNotes.trim() || undefined,
        items: orderItems,
      });

      if (!res.ok) {
        setError(res.error || "Gagal membuat pesanan.");
        setSubmitting(false);
        return;
      }

      // Berhasil
      clearCart();
      await refreshDbOrders();
      toast(`Pesanan ${res.orderNumber} berhasil dibuat!`, "success");
      router.push("/my-orders");
    } catch (err: any) {
      setError(err?.message || "Terjadi kesalahan koneksi.");
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Checkout Pengiriman"
      subtitle={`Pengiriman online ${BUSINESS.shippingArea} melalui ${BUSINESS.shippingMethod}.`}
      actions={
        <Link href="/cart" className="btn btn-ghost">
          <ChevronLeftIcon size={16} />
          Kembali ke Keranjang
        </Link>
      }
    >
      <form onSubmit={handleSubmit} noValidate>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: "24px",
            alignItems: "start",
          }}
        >
          {/* Kolom Kiri: Formulir Pengiriman */}
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div className="panel" style={{ padding: "20px" }}>
              <h3 style={{ fontSize: "16px", fontWeight: 700, marginBottom: "16px" }}>
                1. Data Penerima & Alamat
              </h3>

              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div className="field">
                  <label htmlFor="chk-name">Nama Penerima</label>
                  <input
                    id="chk-name"
                    type="text"
                    placeholder="Nama penerima paket"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="chk-phone">Nomor WhatsApp / Telepon</label>
                  <input
                    id="chk-phone"
                    type="tel"
                    placeholder="0812-xxxx-xxxx (Driver GoSend Instant akan menghubungi nomor ini)"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="chk-city">Kota Pengiriman (Khusus Semarang)</label>
                  <input
                    id="chk-city"
                    type="text"
                    value={shippingCity}
                    disabled
                    style={{ background: "#f8fafc", color: "#0369a1", fontWeight: 600 }}
                  />
                  <small style={{ color: "#0284c7", marginTop: "4px", display: "block" }}>
                    ✓ Layanan pengiriman online saat ini khusus melayani alamat di Kota Semarang.
                  </small>
                </div>

                <div className="field">
                  <label htmlFor="chk-address">Alamat Lengkap Pengiriman</label>
                  <textarea
                    id="chk-address"
                    rows={3}
                    placeholder="Nama jalan, nomor rumah, RT/RW, Kelurahan, Kecamatan, atau patokan lokasi"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="chk-notes">Catatan untuk Driver / Admin (Opsional)</label>
                  <input
                    id="chk-notes"
                    type="text"
                    placeholder="Contoh: Titip di pos satpam / Rumah pagar hitam"
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Metode Pengiriman & Pembayaran */}
            <div className="panel" style={{ padding: "20px" }}>
              <h3 style={{ fontSize: "16px", fontWeight: 700, marginBottom: "16px" }}>
                2. Ekspedisi & Pembayaran
              </h3>

              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div
                  style={{
                    border: "2px solid #0284c7",
                    borderRadius: "10px",
                    padding: "14px",
                    background: "#f0f9ff",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <span style={{ color: "#0284c7" }}>
                    <TruckIcon size={24} />
                  </span>
                  <div style={{ flex: 1 }}>
                    <strong style={{ color: "#0f172a", fontSize: "14px" }}>
                      {BUSINESS.shippingMethod} ({BUSINESS.shippingArea})
                    </strong>
                    <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                      Produk dikemas dengan insulated cold-pack (-18°C). Tarif ongkir dihitung
                      langsung oleh Admin berdasarkan jarak riil ke alamat Anda.
                    </p>
                  </div>
                  <span
                    style={{
                      background: "#e0f2fe",
                      color: "#0369a1",
                      fontSize: "11px",
                      fontWeight: 700,
                      padding: "4px 8px",
                      borderRadius: "6px",
                    }}
                  >
                    Resmi
                  </span>
                </div>

                <div
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: "10px",
                    padding: "14px",
                    background: "#fff",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <span style={{ color: "#16a34a" }}>
                    <ShieldIcon size={24} />
                  </span>
                  <div style={{ flex: 1 }}>
                    <strong style={{ color: "#0f172a", fontSize: "14px" }}>
                      Transfer Bank Manual ({BUSINESS.bank.name})
                    </strong>
                    <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                      Rekening resmi {BUSINESS.bank.name} {BUSINESS.bank.account} a.n.{" "}
                      {BUSINESS.bank.holder}. Nomor rekening dan nominal final (termasuk ongkir)
                      akan muncul setelah admin menetapkan ongkir.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Ringkasan & Submit */}
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div className="panel" style={{ padding: "20px" }}>
              <h3 style={{ fontSize: "16px", fontWeight: 700, marginBottom: "14px" }}>
                Ringkasan Pesanan ({cart.length} jenis produk)
              </h3>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                  maxHeight: "220px",
                  overflowY: "auto",
                  paddingRight: "6px",
                  marginBottom: "16px",
                }}
              >
                {cart.map((item) => (
                  <div
                    key={item.productId}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "13px",
                      borderBottom: "1px solid #f1f5f9",
                      paddingBottom: "8px",
                    }}
                  >
                    <div>
                      <strong>{item.name}</strong>
                      <div style={{ color: "#64748b" }}>
                        {item.quantity} x {formatIDR(item.price)}
                      </div>
                    </div>
                    <span style={{ fontWeight: 600 }}>
                      {formatIDR(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "14px",
                  marginBottom: "8px",
                }}
              >
                <span style={{ color: "#64748b" }}>Subtotal Produk</span>
                <span style={{ fontWeight: 600 }}>{formatIDR(subtotal)}</span>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "14px",
                  marginBottom: "16px",
                }}
              >
                <span style={{ color: "#64748b" }}>Ongkos Kirim GoSend</span>
                <span style={{ color: "#0284c7", fontWeight: 600 }}>Menunggu Ongkir</span>
              </div>

              <div
                style={{
                  borderTop: "1px solid #e2e8f0",
                  paddingTop: "14px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  marginBottom: "16px",
                }}
              >
                <span style={{ fontSize: "15px", fontWeight: 700 }}>Total Barang</span>
                <span style={{ fontSize: "20px", fontWeight: 800, color: "#0284c7" }}>
                  {formatIDR(subtotal)}
                </span>
              </div>

              {error && (
                <div
                  style={{
                    background: "#fee2e2",
                    color: "#dc2626",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    marginBottom: "14px",
                  }}
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={submitting || cart.length === 0}
                style={{ fontWeight: 700 }}
              >
                {submitting ? <Spinner label="Menyimpan pesanan…" /> : "Buat Pesanan Sekarang"}
              </button>
            </div>

            {/* Penjelasan Alur Pesanan */}
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                padding: "16px",
                fontSize: "12px",
                color: "#475569",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 700, color: "#0f172a", marginBottom: "8px" }}>
                <ClockIcon size={16} />
                Alur Transaksi {BUSINESS.brandName}
              </div>
              <ol style={{ margin: 0, paddingLeft: "16px", lineHeight: 1.6 }}>
                <li>Pesanan dibuat dengan status <strong>Menunggu Ongkir</strong>.</li>
                <li>Admin mengecek alamat Anda dan menetapkan tarif {BUSINESS.shippingMethod}.</li>
                <li>
                  Status berubah ke <strong>Menunggu Pembayaran</strong>, Anda transfer ke{" "}
                  {BUSINESS.bank.name} a.n. {BUSINESS.bank.holder} dan unggah bukti.
                </li>
                <li>Admin verifikasi pembayaran ➔ status <strong>Diproses</strong> ➔ stok dikurangi ➔ dikirim ke alamat Anda.</li>
              </ol>
            </div>
          </div>
        </div>
      </form>
    </AppShell>
  );
}
