"use client";

import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useApp } from "@/lib/app-context";
import { formatIDR } from "@/lib/utils";
import { BUSINESS } from "@/lib/business";
import {
  CartIcon,
  ChevronRightIcon,
  PackageIcon,
  SnowflakeIcon,
  TrashIcon,
  TruckIcon,
} from "@/components/icons";
import { EmptyState } from "@/components/ui";

export default function CartPage() {
  const { cart, updateCartQuantity, removeFromCart, clearCart } = useApp();

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return (
    <AppShell
      title="Keranjang Belanja"
      subtitle="Periksa kembali daftar pesanan makanan beku Anda sebelum checkout."
      actions={
        cart.length > 0 ? (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={clearCart}
            style={{ color: "#ef4444" }}
          >
            <TrashIcon size={16} />
            Kosongkan Keranjang
          </button>
        ) : undefined
      }
    >
      {cart.length === 0 ? (
        <div className="panel" style={{ padding: "60px 20px", textAlign: "center" }}>
          <EmptyState
            icon={<CartIcon size={40} />}
            title="Keranjang Belanja Anda Kosong"
            description="Belum ada produk yang dimasukkan ke dalam keranjang. Jelajahi katalog kami untuk memilih produk makanan beku berkualitas."
          />
          <div style={{ marginTop: "24px" }}>
            <Link href="/catalog" className="btn btn-primary">
              <PackageIcon size={16} />
              Buka Katalog Produk
            </Link>
          </div>
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: "24px",
            alignItems: "start",
          }}
        >
          {/* List Item Keranjang */}
          <div className="panel" style={{ padding: "20px" }}>
            <h3 style={{ fontSize: "16px", fontWeight: 700, marginBottom: "16px" }}>
              Daftar Barang ({totalItems} item)
            </h3>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {cart.map((item) => (
                <div
                  key={item.productId}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "14px",
                    paddingBottom: "16px",
                    borderBottom: "1px solid #f1f5f9",
                  }}
                >
                  <div
                    style={{
                      width: "60px",
                      height: "60px",
                      borderRadius: "8px",
                      background: "#f8fafc",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      border: "1px solid #e2e8f0",
                      flexShrink: 0,
                    }}
                  >
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      <SnowflakeIcon size={24} style={{ color: "#94a3b8" }} />
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h4
                      style={{
                        fontSize: "14px",
                        fontWeight: 600,
                        margin: "0 0 4px",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {item.name}
                    </h4>
                    <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
                      {formatIDR(item.price)} / {item.unit}
                    </p>
                  </div>

                  {/* Quantity Controls */}
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ padding: "2px 8px", minWidth: "28px" }}
                      onClick={() => updateCartQuantity(item.productId, item.quantity - 1)}
                    >
                      -
                    </button>
                    <span style={{ fontSize: "13px", fontWeight: 700, minWidth: "24px", textAlign: "center" }}>
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ padding: "2px 8px", minWidth: "28px" }}
                      onClick={() => updateCartQuantity(item.productId, item.quantity + 1)}
                    >
                      +
                    </button>
                  </div>

                  <div style={{ textAlign: "right", minWidth: "85px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 700, color: "#0284c7" }}>
                      {formatIDR(item.price * item.quantity)}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="icon-button"
                    title="Hapus"
                    onClick={() => removeFromCart(item.productId)}
                    style={{ color: "#94a3b8", flexShrink: 0 }}
                  >
                    <TrashIcon size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Ringkasan & Checkout Card */}
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div className="panel" style={{ padding: "20px" }}>
              <h3 style={{ fontSize: "16px", fontWeight: 700, marginBottom: "16px" }}>
                Ringkasan Belanja
              </h3>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "10px",
                  fontSize: "14px",
                }}
              >
                <span style={{ color: "#64748b" }}>Subtotal Produk</span>
                <span style={{ fontWeight: 600 }}>{formatIDR(subtotal)}</span>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "14px",
                  fontSize: "14px",
                }}
              >
                <span style={{ color: "#64748b" }}>Ongkos Kirim GoSend</span>
                <span style={{ color: "#0284c7", fontWeight: 600 }}>
                  Dihitung Admin saat Checkout
                </span>
              </div>

              <div
                style={{
                  borderTop: "1px solid #e2e8f0",
                  paddingTop: "14px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  marginBottom: "20px",
                }}
              >
                <span style={{ fontSize: "15px", fontWeight: 700 }}>Total Estimasi</span>
                <span style={{ fontSize: "20px", fontWeight: 800, color: "#0284c7" }}>
                  {formatIDR(subtotal)}
                </span>
              </div>

              <Link href="/checkout" className="btn btn-primary btn-block" style={{ fontWeight: 700 }}>
                Lanjut ke Pengiriman (Checkout)
                <ChevronRightIcon size={16} />
              </Link>
            </div>

            {/* Syarat & Kebijakan Cold Chain */}
            <div
              style={{
                background: "#f0fdf4",
                border: "1px solid #bbf7d0",
                borderRadius: "12px",
                padding: "16px",
                fontSize: "13px",
                color: "#166534",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, marginBottom: "6px" }}>
                <TruckIcon size={18} />
                Ketentuan Pengiriman {BUSINESS.brandName}
              </div>
              <ul style={{ margin: "6px 0 0", paddingLeft: "18px", lineHeight: 1.5 }}>
                <li>
                  Pengiriman online hanya berlaku untuk area <strong>{BUSINESS.shippingArea}</strong>.
                </li>
                <li>
                  Dikirim via <strong>{BUSINESS.shippingMethod}</strong> dengan pengemasan thermal
                  bersuhu -18°C.
                </li>
                <li>
                  Metode pembayaran transfer bank {BUSINESS.bank.name} a.n. {BUSINESS.bank.holder}.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
