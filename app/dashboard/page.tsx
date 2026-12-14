"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { CustomerPortalHome } from "@/components/customer-portal-home";
import { EmptyState, Spinner } from "@/components/ui";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { getPosSales, getProducts } from "@/lib/supabase/service";
import type {
  PosSaleWithItems,
  ProductWithInventory,
} from "@/lib/supabase/database.types";
import { frozenToProductWithInventory } from "@/lib/demo";
import { downloadCsv, getExpiryInfo } from "@/lib/pos-utils";
import { compactIDR, formatIDR } from "@/lib/utils";
import {
  AlertIcon,
  BarChartIcon,
  ClockIcon,
  DownloadIcon,
  PackageIcon,
  WalletIcon,
} from "@/components/icons";

export default function DashboardReportPage() {
  const {
    isCustomer,
    posSales: demoPosSales,
    products: demoProducts,
    demoCategories,
    settings,
  } = useApp();
  const { toast } = useToast();
  const configured = isSupabaseConfigured();

  const [sales, setSales] = useState<PosSaleWithItems[]>([]);
  const [dbProducts, setDbProducts] = useState<ProductWithInventory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!configured) {
        setSales(demoPosSales);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const [salesData, prods] = await Promise.all([
          getPosSales(500),
          getProducts(true),
        ]);
        if (!cancelled) {
          setSales(salesData);
          setDbProducts(prods);
        }
      } catch (err) {
        console.error(err);
        toast("Gagal memuat laporan omzet", "error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [configured, demoPosSales, toast]);

  const products = useMemo<ProductWithInventory[]>(() => {
    if (configured) return dbProducts;
    return demoProducts.map((product) =>
      frozenToProductWithInventory(product, demoCategories),
    );
  }, [configured, dbProducts, demoProducts, demoCategories]);

  const productMap = useMemo(() => {
    const map = new Map<string, ProductWithInventory>();
    for (const product of products) map.set(product.id, product);
    return map;
  }, [products]);

  const summary = useMemo(() => {
    const validSales = sales.filter((sale) => sale.status !== "void");
    const now = new Date();
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    const tomorrowStart = todayStart + 86_400_000;
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    let todayRevenue = 0;
    let monthRevenue = 0;
    let todayCount = 0;
    let monthCount = 0;
    const paymentCounts: Record<string, number> = { tunai: 0, transfer: 0, qris: 0 };
    const paymentRevenue: Record<string, number> = { tunai: 0, transfer: 0, qris: 0 };

    for (const sale of validSales) {
      const time = new Date(sale.created_at).getTime();
      const amount = Number(sale.total_amount || 0);
      if (time >= todayStart && time < tomorrowStart) {
        todayRevenue += amount;
        todayCount += 1;
      }
      if (time >= monthStart) {
        monthRevenue += amount;
        monthCount += 1;
      }
      const method = sale.payment_method || "tunai";
      paymentCounts[method] = (paymentCounts[method] || 0) + 1;
      paymentRevenue[method] = (paymentRevenue[method] || 0) + amount;
    }

    const topPaymentEntry = Object.entries(paymentCounts).sort(
      (a, b) => b[1] - a[1],
    )[0];
    const topPayment =
      topPaymentEntry && topPaymentEntry[1] > 0 ? topPaymentEntry[0] : "-";

    const bestSellerMap = new Map<
      string,
      {
        productId: string;
        name: string;
        qty: number;
        revenue: number;
        profit: number;
        hasCost: boolean;
      }
    >();

    let grossProfit = 0;
    let hasCostData = false;
    let costedRevenue = 0;

    for (const sale of validSales) {
      for (const item of sale.items || []) {
        const product = productMap.get(item.product_id);
        const cost = product?.cost_price;
        const gross = Number(item.price || 0) * Number(item.quantity || 0);
        const discount = Number(item.discount_amount || 0);
        const net = gross - discount;
        const hasCost = cost !== null && cost !== undefined;
        const profit = hasCost ? net - Number(cost) * Number(item.quantity || 0) : 0;
        if (hasCost) {
          hasCostData = true;
          grossProfit += profit;
          costedRevenue += net;
        }

        const current = bestSellerMap.get(item.product_id) || {
          productId: item.product_id,
          name: item.product_name,
          qty: 0,
          revenue: 0,
          profit: 0,
          hasCost: false,
        };
        current.qty += Number(item.quantity || 0);
        current.revenue += net;
        current.profit += profit;
        current.hasCost = current.hasCost || hasCost;
        bestSellerMap.set(item.product_id, current);
      }
    }

    const bestSellers = Array.from(bestSellerMap.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 8);

    const lowStock = products.filter(
      (product) =>
        product.stock > 0 &&
        product.stock <=
          (product.inventory?.min_stock_alert ?? settings.minStockAlert),
    );
    const outOfStock = products.filter((product) => product.stock <= 0);
    const nearExpiry = products.filter((product) => {
      const info = getExpiryInfo(product.expiry_date, settings.expiryWarningDays);
      return info.status === "warning";
    });
    const expired = products.filter((product) => {
      const info = getExpiryInfo(product.expiry_date, settings.expiryWarningDays);
      return info.status === "expired";
    });

    return {
      todayRevenue,
      monthRevenue,
      todayCount,
      monthCount,
      totalCount: validSales.length,
      voidCount: sales.length - validSales.length,
      paymentCounts,
      paymentRevenue,
      topPayment,
      bestSellers,
      grossProfit,
      hasCostData,
      costedRevenue,
      lowStock,
      outOfStock,
      nearExpiry,
      expired,
    };
  }, [sales, products, productMap, settings.minStockAlert, settings.expiryWarningDays]);

  const exportSalesCsv = () => {
    const rows = sales.map((sale) => [
      sale.sale_number,
      new Date(sale.created_at).toLocaleString("id-ID"),
      sale.cashier_name,
      sale.customer_name || "Pelanggan Umum",
      sale.payment_method,
      sale.subtotal ?? sale.total_amount,
      sale.discount_amount || 0,
      sale.tax_amount || 0,
      sale.total_amount,
      sale.status || "selesai",
      sale.void_reason || "",
    ]);
    downloadCsv(
      `laporan-penjualan-pos-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "No Transaksi",
        "Waktu",
        "Kasir",
        "Pelanggan",
        "Metode Pembayaran",
        "Subtotal",
        "Diskon",
        "PPN",
        "Grand Total",
        "Status",
        "Alasan Void",
      ],
      rows,
    );
    toast(`${rows.length} transaksi diekspor ke CSV.`, "success");
  };

  const exportStockCsv = () => {
    const alertProducts = products.filter((product) => {
      const expiry = getExpiryInfo(product.expiry_date, settings.expiryWarningDays);
      const minAlert =
        product.inventory?.min_stock_alert ?? settings.minStockAlert;
      return (
        product.stock <= minAlert ||
        expiry.status === "warning" ||
        expiry.status === "expired"
      );
    });
    const rows = alertProducts.map((product) => {
      const expiry = getExpiryInfo(product.expiry_date, settings.expiryWarningDays);
      const minAlert =
        product.inventory?.min_stock_alert ?? settings.minStockAlert;
      const stockStatus =
        product.stock <= 0
          ? "Habis"
          : product.stock <= minAlert
          ? "Menipis"
          : "Aman";
      const expiryStatus =
        expiry.status === "expired"
          ? "Kedaluwarsa"
          : expiry.status === "warning"
          ? "Hampir Kedaluwarsa"
          : "-";
      return [
        product.name,
        product.sku || product.slug,
        product.barcode || "",
        product.stock,
        product.unit,
        minAlert,
        product.batch_number || "",
        product.expiry_date || "",
        stockStatus,
        expiryStatus,
        product.price,
        product.cost_price ?? "",
      ];
    });
    downloadCsv(
      `laporan-stok-menipis-kedaluwarsa-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Nama Produk",
        "SKU",
        "Barcode",
        "Stok",
        "Satuan",
        "Min Stok",
        "Batch",
        "Kedaluwarsa",
        "Status Stok",
        "Status Kedaluwarsa",
        "Harga Jual",
        "Harga Modal",
      ],
      rows,
    );
    toast(`${rows.length} produk stok menipis/kedaluwarsa diekspor ke CSV.`, "success");
  };

  if (isCustomer) {
    return <CustomerPortalHome />;
  }

  const maxPaymentCount = Math.max(
    1,
    ...Object.values(summary.paymentCounts),
  );

  return (
    <AppShell
      title="Dashboard Omzet & Laporan"
      subtitle="Ringkasan omzet kasir POS, produk terlaris, estimasi laba kotor, dan ekspor laporan toko."
      actions={
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <Link href="/pos" className="button button-primary">
            <WalletIcon size={16} />
            <span>Buka Kasir POS</span>
          </Link>
          <Link href="/admin/products" className="button button-outline">
            <PackageIcon size={16} />
            <span>Produk & Stok</span>
          </Link>
        </div>
      }
    >
      {loading ? (
        <div className="card" style={{ padding: "3rem", textAlign: "center" }}>
          <Spinner />
          <p style={{ marginTop: "0.5rem", color: "var(--text-muted)" }}>
            Memuat laporan omzet...
          </p>
        </div>
      ) : (
        <>
          <section className="stat-grid" style={{ marginBottom: "1.25rem" }}>
            <article className="stat-card">
              <div className="stat-top">
                <span className="stat-icon stat-icon-blue">
                  <WalletIcon size={20} />
                </span>
                <span className="stat-chip stat-chip-muted">{summary.todayCount} trx</span>
              </div>
              <p className="stat-label">Omzet POS Hari Ini</p>
              <p className="stat-value stat-value-sm">{compactIDR(summary.todayRevenue)}</p>
              <p className="stat-foot">{formatIDR(summary.todayRevenue)}</p>
            </article>

            <article className="stat-card">
              <div className="stat-top">
                <span className="stat-icon stat-icon-green">
                  <BarChartIcon size={20} />
                </span>
                <span className="stat-chip stat-chip-muted">{summary.monthCount} trx</span>
              </div>
              <p className="stat-label">Omzet POS Bulan Ini</p>
              <p className="stat-value stat-value-sm">{compactIDR(summary.monthRevenue)}</p>
              <p className="stat-foot">{formatIDR(summary.monthRevenue)}</p>
            </article>

            <article className="stat-card">
              <div className="stat-top">
                <span className="stat-icon stat-icon-purple">
                  <ClockIcon size={20} />
                </span>
                <span className="stat-chip stat-chip-muted">
                  {summary.voidCount} void
                </span>
              </div>
              <p className="stat-label">Total Transaksi Sah</p>
              <p className="stat-value">{summary.totalCount}</p>
              <p className="stat-foot">Tidak termasuk transaksi void</p>
            </article>

            <article className="stat-card">
              <div className="stat-top">
                <span className="stat-icon stat-icon-orange">
                  <BarChartIcon size={20} />
                </span>
                <span className="stat-chip stat-chip-muted">Metode terpopuler</span>
              </div>
              <p className="stat-label">Pembayaran Favorit</p>
              <p className="stat-value" style={{ textTransform: "uppercase", fontSize: "1.25rem" }}>
                {summary.topPayment}
              </p>
              <p className="stat-foot">
                Tunai {summary.paymentCounts.tunai} · Transfer {summary.paymentCounts.transfer} · QRIS{" "}
                {summary.paymentCounts.qris}
              </p>
            </article>
          </section>

          <div className="report-grid" style={{ marginBottom: "1.25rem" }}>
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Produk Terlaris</h3>
                  <p className="panel-subtitle">Berdasarkan jumlah unit terjual dari transaksi POS sah.</p>
                </div>
                <span className="panel-badge">{summary.bestSellers.length} produk</span>
              </div>
              {summary.bestSellers.length === 0 ? (
                <EmptyState
                  icon={<PackageIcon size={32} />}
                  title="Belum Ada Penjualan"
                  description="Transaksi kasir POS akan muncul di sini setelah ada penjualan."
                />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Produk</th>
                        <th>Terjual</th>
                        <th>Omzet</th>
                        <th>Est. Laba</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.bestSellers.map((item, index) => (
                        <tr key={item.productId}>
                          <td className="cell-muted">{index + 1}</td>
                          <td className="cell-strong">{item.name}</td>
                          <td>{item.qty.toLocaleString("id-ID")} unit</td>
                          <td className="cell-strong">{formatIDR(item.revenue)}</td>
                          <td className={item.hasCost ? "cell-strong" : "cell-muted"}>
                            {item.hasCost ? formatIDR(item.profit) : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h3 className="panel-title">Metode Pembayaran</h3>
                    <p className="panel-subtitle">Jumlah transaksi per metode.</p>
                  </div>
                </div>
                <ul className="segment-list">
                  {(["tunai", "transfer", "qris"] as const).map((method) => (
                    <li key={method}>
                      <div className="segment-row">
                        <span style={{ textTransform: "capitalize" }}>{method}</span>
                        <strong>{summary.paymentCounts[method] || 0} trx</strong>
                      </div>
                      <div className="progress">
                        <span
                          className="progress-bar progress-distributor"
                          style={{
                            width: `${((summary.paymentCounts[method] || 0) / maxPaymentCount) * 100}%`,
                          }}
                        />
                      </div>
                      <span className="segment-count">
                        Omzet {formatIDR(summary.paymentRevenue[method] || 0)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h3 className="panel-title">Estimasi Laba Kotor</h3>
                    <p className="panel-subtitle">Berdasarkan harga modal (cost price) produk.</p>
                  </div>
                </div>
                {summary.hasCostData ? (
                  <>
                    <p style={{ fontSize: "1.5rem", fontWeight: 800, color: "var(--green)" }}>
                      {formatIDR(summary.grossProfit)}
                    </p>
                    <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                      Margin estimasi{" "}
                      {summary.costedRevenue > 0
                        ? Math.round((summary.grossProfit / summary.costedRevenue) * 100)
                        : 0}
                      % dari omzet produk yang memiliki harga modal.
                    </p>
                  </>
                ) : (
                  <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                    Belum ada produk dengan harga modal. Isi <strong>Harga Beli / Modal</strong> di
                    halaman Produk & Stok untuk melihat estimasi laba kotor.
                  </p>
                )}
              </section>
            </div>
          </div>

          <div className="report-grid">
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Peringatan Stok & Kedaluwarsa</h3>
                  <p className="panel-subtitle">
                    Stok menipis, habis, atau mendekati/melewati tanggal kedaluwarsa.
                  </p>
                </div>
                <span className="panel-badge">
                  <AlertIcon size={14} /> {summary.lowStock.length + summary.outOfStock.length} stok ·{" "}
                  {summary.nearExpiry.length + summary.expired.length} ED
                </span>
              </div>
              {summary.lowStock.length + summary.outOfStock.length + summary.nearExpiry.length + summary.expired.length ===
              0 ? (
                <EmptyState
                  icon={<PackageIcon size={32} />}
                  title="Semua Stok Aman"
                  description="Tidak ada produk dengan stok menipis atau kedaluwarsa saat ini."
                />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Produk</th>
                        <th>Stok</th>
                        <th>Kedaluwarsa</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {products
                        .filter((product) => {
                          const expiry = getExpiryInfo(
                            product.expiry_date,
                            settings.expiryWarningDays,
                          );
                          const minAlert =
                            product.inventory?.min_stock_alert ?? settings.minStockAlert;
                          return (
                            product.stock <= minAlert ||
                            expiry.status === "warning" ||
                            expiry.status === "expired"
                          );
                        })
                        .slice(0, 12)
                        .map((product) => {
                          const expiry = getExpiryInfo(
                            product.expiry_date,
                            settings.expiryWarningDays,
                          );
                          const minAlert =
                            product.inventory?.min_stock_alert ?? settings.minStockAlert;
                          const stockStatus =
                            product.stock <= 0
                              ? "Habis"
                              : product.stock <= minAlert
                              ? "Menipis"
                              : "Aman";
                          return (
                            <tr key={product.id}>
                              <td>
                                <div className="cell-strong">{product.name}</div>
                                <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                                  {product.sku || product.slug}
                                </div>
                              </td>
                              <td>
                                {product.stock} {product.unit}
                              </td>
                              <td>{product.expiry_date || "-"}</td>
                              <td>
                                <div style={{ display: "flex", gap: "0.3rem", flexWrap: "wrap" }}>
                                  {stockStatus !== "Aman" && (
                                    <span
                                      className={`badge ${
                                        stockStatus === "Habis" ? "badge-danger" : "badge-warning"
                                      }`}
                                    >
                                      {stockStatus}
                                    </span>
                                  )}
                                  {expiry.status === "expired" && (
                                    <span className="badge badge-danger">Kedaluwarsa</span>
                                  )}
                                  {expiry.status === "warning" && (
                                    <span className="badge badge-warning">Hampir ED</span>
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
            </section>

            <section className="panel">
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Ekspor Laporan CSV</h3>
                  <p className="panel-subtitle">Unduh laporan untuk arsip atau pembukuan toko.</p>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                <button
                  type="button"
                  className="button button-primary"
                  style={{ justifyContent: "center" }}
                  onClick={exportSalesCsv}
                >
                  <DownloadIcon size={16} />
                  <span>Ekspor CSV Penjualan POS</span>
                </button>
                <button
                  type="button"
                  className="button button-outline"
                  style={{ justifyContent: "center" }}
                  onClick={exportStockCsv}
                >
                  <DownloadIcon size={16} />
                  <span>Ekspor CSV Stok Menipis / Kedaluwarsa</span>
                </button>
                <p style={{ fontSize: "0.76rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                  File CSV dapat dibuka di Excel/Google Sheets. Laporan penjualan mencakup status
                  void, diskon, dan PPN.
                </p>
              </div>
            </section>
          </div>
        </>
      )}
    </AppShell>
  );
}
