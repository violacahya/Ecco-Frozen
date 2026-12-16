"use client";

import Link from "next/link";
import { useMemo } from "react";
import { AppShell } from "./app-shell";
import { EmptyState, OrderStatusBadge, StatusBadge, TicketStatusBadge } from "./ui";
import { useApp } from "@/lib/app-context";
import { SEGMENT_LABEL, type OrderStatus } from "@/lib/types";
import { cn, compactIDR, formatDate, formatIDR, relativeTime } from "@/lib/utils";
import {
  CartIcon,
  ChevronRightIcon,
  MessageIcon,
  PackageIcon,
  SparkIcon,
  ThermometerIcon,
  TruckIcon,
  WalletIcon,
} from "./icons";

const ORDER_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: "menunggu", label: "Menunggu" },
  { key: "diproses", label: "Dikemas (-18°C)" },
  { key: "dikirim", label: "Dikirim Cold-Truck" },
  { key: "selesai", label: "Tiba & Selesai" },
];

function stepIndex(status: OrderStatus) {
  const idx = ORDER_STEPS.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

export function CustomerPortalHome() {
  const { currentUser, linkedCustomer, orders, products, tickets } = useApp();

  const myOrders = useMemo(
    () =>
      orders.filter((o) => o.customerId === linkedCustomer?.id),
    [orders, linkedCustomer],
  );

  const myTickets = useMemo(
    () =>
      tickets.filter((t) => t.customerId === linkedCustomer?.id),
    [tickets, linkedCustomer],
  );

  const activeOrders = useMemo(
    () =>
      myOrders.filter(
        (o) => o.status === "menunggu" || o.status === "diproses" || o.status === "dikirim",
      ),
    [myOrders],
  );

  const totalSpent = useMemo(
    () =>
      myOrders
        .filter((o) => o.status !== "dibatalkan")
        .reduce((sum, o) => sum + (o.totalAmount ?? 0), 0),
    [myOrders],
  );

  const latestActiveOrder = activeOrders[0] ?? myOrders[0] ?? null;
  const featuredProducts = products.slice(0, 4);
  const firstName = currentUser?.name.split(" ")[0] ?? "Mitra";

  return (
    <AppShell
      title="Portal Pelanggan"
      subtitle={`Selamat datang di layanan B2B ${linkedCustomer?.company ?? "Ecco Frozen Food"}.`}
      actions={
        <>
          <Link href="/portal-profile" className="btn btn-ghost">
            <MessageIcon size={17} />
            Kirim Permintaan
          </Link>
          <Link href="/catalog" className="btn btn-primary">
            <CartIcon size={17} />
            Pesan Produk
          </Link>
        </>
      }
    >
      <section className="welcome-banner portal-banner">
        <div>
          <p className="welcome-eyebrow">
            <SparkIcon size={15} />
            Mitra {linkedCustomer ? SEGMENT_LABEL[linkedCustomer.segment] : "Resmi"} · Ecco Frozen Food
          </p>
          <h2 className="welcome-title">Halo, {firstName} 👋</h2>
          <p className="welcome-text">
            {linkedCustomer ? (
              <>
                Akun <strong>{linkedCustomer.company}</strong> berstatus{" "}
                <strong>{linkedCustomer.status.toUpperCase()}</strong>. Pantau pengiriman armada
                cold-chain Anda atau buat pesanan baru langsung dari katalog grosir.
              </>
            ) : (
              "Kelola pesanan dan pengadaan produk frozen food Anda dengan mudah."
            )}
          </p>
          <div style={{ marginTop: "12px", display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <span className="cold-pill">
              <ThermometerIcon size={14} />
              Jaminan Cold-Chain -18°C
            </span>
            {linkedCustomer && <StatusBadge status={linkedCustomer.status} />}
          </div>
        </div>
        <div className="welcome-stats">
          <div>
            <span>Nilai Kontrak Mitra</span>
            <strong>{linkedCustomer ? formatIDR(linkedCustomer.value) : "—"}</strong>
          </div>
          <div>
            <span>Armada Dalam Perjalanan</span>
            <strong>{activeOrders.length} pesanan aktif</strong>
          </div>
        </div>
      </section>

      <section className="stat-grid">
        <article className="stat-card">
          <div className="stat-top">
            <span className="stat-icon stat-icon-blue">
              <TruckIcon size={20} />
            </span>
            <span className="stat-chip">Cold-Chain</span>
          </div>
          <p className="stat-label">Pesanan Aktif</p>
          <p className="stat-value">{activeOrders.length}</p>
          <p className="stat-foot">Sedang diproses atau dikirim</p>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <span className="stat-icon stat-icon-green">
              <PackageIcon size={20} />
            </span>
            <span className="stat-chip stat-chip-muted">Riwayat PO</span>
          </div>
          <p className="stat-label">Total Pesanan</p>
          <p className="stat-value">{myOrders.length}</p>
          <p className="stat-foot">Tersimpan di portal Anda</p>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <span className="stat-icon stat-icon-purple">
              <WalletIcon size={20} />
            </span>
            <span className="stat-chip stat-chip-muted">Termin B2B</span>
          </div>
          <p className="stat-label">Total Transaksi Portal</p>
          <p className="stat-value stat-value-sm">{compactIDR(totalSpent)}</p>
          <p className="stat-foot">Akumulasi seluruh PO</p>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <span className="stat-icon stat-icon-orange">
              <MessageIcon size={20} />
            </span>
            <span className="stat-chip stat-chip-warm">Layanan Mitra</span>
          </div>
          <p className="stat-label">Tiket & Permintaan</p>
          <p className="stat-value">{myTickets.length}</p>
          <p className="stat-foot">
            {myTickets.filter((t) => t.status !== "selesai").length} masih ditangani
          </p>
        </article>
      </section>

      <section className="grid-bottom">
        <article className="panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Pelacakan Pengiriman Terbaru</h3>
              <p className="panel-subtitle">Pantau status dan suhu rantai dingin armada Anda</p>
            </div>
            <Link href="/orders" className="text-link">
              Semua pesanan
              <ChevronRightIcon size={16} />
            </Link>
          </div>

          {!latestActiveOrder ? (
            <EmptyState
              icon={<PackageIcon size={26} />}
              title="Belum ada pesanan"
              description="Mulai pesan produk frozen food melalui katalog untuk melihat status pengiriman di sini."
              action={
                <Link href="/catalog" className="btn btn-primary btn-sm">
                  Buka Katalog Produk
                </Link>
              }
            />
          ) : (
            <div>
              <div className="order-card-head">
                <div>
                  <strong style={{ fontSize: "15px" }}>{latestActiveOrder.id.toUpperCase()}</strong>
                  <p className="panel-subtitle">
                    Diperbarui {formatDate(latestActiveOrder.updatedAt)} · Rantai dingin{" "}
                    <strong>-18°C</strong>
                  </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <OrderStatusBadge status={latestActiveOrder.status} />
                  <strong className="cell-strong">
                    {formatIDR(latestActiveOrder.totalAmount ?? 0)}
                  </strong>
                </div>
              </div>

              {latestActiveOrder.status !== "dibatalkan" && (
                <div className="order-stepper">
                  {ORDER_STEPS.map((st, idx) => {
                    const currentIdx = stepIndex(latestActiveOrder.status);
                    const isDone = idx < currentIdx || latestActiveOrder.status === "selesai";
                    const isCurrent =
                      idx === currentIdx && latestActiveOrder.status !== "selesai";
                    return (
                      <div
                        key={st.key}
                        className={cn(
                          "order-step",
                          isDone && "done",
                          isCurrent && "current",
                        )}
                      >
                        <span>Langkah {idx + 1}</span>
                        <strong>{st.label}</strong>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="order-items-preview">
                {(latestActiveOrder.items ?? []).map((item) => (
                  <span key={item.productId} className="order-item-chip">
                    {item.productName} × {item.qty}
                  </span>
                ))}
              </div>
            </div>
          )}
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Tiket & Bantuan Terbaru</h3>
              <p className="panel-subtitle">Komunikasi langsung dengan tim Ecco Frozen Food</p>
            </div>
            <Link href="/portal-profile" className="text-link">
              Kelola
              <ChevronRightIcon size={16} />
            </Link>
          </div>

          {myTickets.length === 0 ? (
            <EmptyState
              icon={<MessageIcon size={24} />}
              title="Belum ada permintaan"
              description="Butuh jadwal bongkar muat khusus atau sampel produk baru? Kirim tiket bantuan."
            />
          ) : (
            <div className="timeline-list">
              {myTickets.slice(0, 2).map((t) => (
                <div key={t.id} className="ticket-card">
                  <div className="order-card-head">
                    <strong style={{ fontSize: "13px" }}>{t.subject}</strong>
                    <TicketStatusBadge status={t.status} />
                  </div>
                  <p style={{ fontSize: "12px", color: "var(--muted)" }}>
                    {relativeTime(t.createdAt)} · {formatDate(t.createdAt)}
                  </p>
                  {t.reply && <div className="ticket-reply">Balasan Tim: {t.reply}</div>}
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      <section className="panel" style={{ marginTop: "16px" }}>
        <div className="panel-head">
          <div>
            <h3 className="panel-title">Produk Unggulan Siap Kirim</h3>
            <p className="panel-subtitle">Harga khusus mitra untuk pemesanan hari ini</p>
          </div>
          <Link href="/catalog" className="text-link">
            Lihat seluruh katalog
            <ChevronRightIcon size={16} />
          </Link>
        </div>

        <div className="catalog-grid">
          {featuredProducts.map((product) => (
            <div key={product.id} className="product-card">
              <div className="product-card-top">
                <span className="product-sku">{product.sku}</span>
                {product.badge && <span className="product-badge">{product.badge}</span>}
              </div>
              <h4 className="product-title">{product.name}</h4>
              <p className="product-desc">{product.description}</p>
              <div className="product-foot">
                <div>
                  <span className="catalog-price">{formatIDR(product.price)}</span>
                  <span className="catalog-unit">
                    per {product.unit} · min {product.minOrder}
                  </span>
                </div>
                <Link href="/catalog" className="btn btn-ghost btn-sm">
                  Pesan
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
