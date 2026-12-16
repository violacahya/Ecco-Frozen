"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { formatDateTime, formatIDR } from "@/lib/utils";
import { BUSINESS } from "@/lib/business";
import {
  checkoutPos,
  getCategories,
  getPosSales,
  getProducts,
} from "@/lib/supabase/service";
import type {
  CategoryRow,
  PosSaleWithItems,
  ProductWithInventory,
} from "@/lib/supabase/database.types";
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  CreditCardIcon,
  PackageIcon,
  PrinterIcon,
  QrCodeIcon,
  RefreshIcon,
  SearchIcon,
  ShieldIcon,
  ThermometerIcon,
  TrashIcon,
  WalletIcon,
} from "@/components/icons";
import { EmptyState, Modal, Spinner } from "@/components/ui";

interface PosCartItem {
  product: ProductWithInventory;
  quantity: number;
}

export default function PosCashierPage() {
  const { currentUser, isAdmin, isStaff, refreshDbProducts } = useApp();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<"pos" | "history">("pos");
  const [products, setProducts] = useState<ProductWithInventory[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [salesHistory, setSalesHistory] = useState<PosSaleWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // POS State
  const [search, setSearch] = useState("");
  const [selectedCat, setSelectedCat] = useState("semua");
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"tunai" | "transfer" | "qris">("tunai");
  const [cashGiven, setCashGiven] = useState<number>(0);
  const [submittingSale, setSubmittingSale] = useState(false);

  // Receipt Modal State
  const [receiptSale, setReceiptSale] = useState<PosSaleWithItems | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  const receiptRef = useRef<HTMLDivElement>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [prods, cats] = await Promise.all([
        getProducts(false), // only active products
        getCategories(),
      ]);
      setProducts(prods);
      setCategories(cats);
    } catch (err) {
      console.error(err);
      toast("Gagal memuat produk untuk POS", "error");
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const sales = await getPosSales(50);
      setSalesHistory(sales);
    } catch (err) {
      console.error(err);
      toast("Gagal memuat riwayat transaksi POS", "error");
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (activeTab === "history") {
      loadHistory();
    }
  }, [activeTab]);

  // Calculations
  const totalAmount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  }, [cart]);

  const changeAmount = useMemo(() => {
    if (paymentMethod !== "tunai") return 0;
    return Math.max(0, cashGiven - totalAmount);
  }, [paymentMethod, cashGiven, totalAmount]);

  // Cart operations
  const addToCart = (product: ProductWithInventory) => {
    if (product.stock <= 0) {
      toast(`Stok '${product.name}' sudah habis`, "error");
      return;
    }

    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) {
          toast(`Stok hanya tersisa ${product.stock} ${product.unit}`, "warning");
          return prev;
        }
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQuantity = (productId: string, qty: number) => {
    const item = cart.find((i) => i.product.id === productId);
    if (!item) return;

    if (qty <= 0) {
      removeFromCart(productId);
      return;
    }

    if (qty > item.product.stock) {
      toast(`Maksimal stok tersedia adalah ${item.product.stock} ${item.product.unit}`, "warning");
      qty = item.product.stock;
    }

    setCart((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, quantity: qty } : i)),
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setCashGiven(0);
    setCustomerName("");
  };

  // Quick cash buttons
  const setQuickCash = (amount: number) => {
    setCashGiven(amount);
  };

  // Submit checkout POS
  const handleProcessSale = async () => {
    if (cart.length === 0) {
      toast("Keranjang belanja kasir masih kosong", "error");
      return;
    }

    if (paymentMethod === "tunai" && cashGiven < totalAmount) {
      toast(
        `Uang pembayaran kurang Rp ${(totalAmount - cashGiven).toLocaleString("id-ID")}`,
        "error",
      );
      return;
    }

    setSubmittingSale(true);
    try {
      const res = await checkoutPos({
        cashierId: currentUser?.id || "stf_001",
        cashierName: currentUser?.name || "Kasir Ecco",
        paymentMethod,
        amountPaid: paymentMethod === "tunai" ? cashGiven : totalAmount,
        customerName: customerName.trim() || "Pelanggan Umum",
        items: cart.map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
        })),
      });

      if (!res.ok || !res.sale) {
        toast(res.error || "Gagal memproses transaksi kasir", "error");
      } else {
        toast("Transaksi berhasil! Stok diperbarui otomatis.", "success");
        setReceiptSale(res.sale);
        setShowReceiptModal(true);
        clearCart();
        await loadData();
        await refreshDbProducts();
      }
    } catch (err: any) {
      toast(err.message || "Terjadi kesalahan", "error");
    } finally {
      setSubmittingSale(false);
    }
  };

  // Print Struk
  const handlePrint = () => {
    window.print();
  };

  // Filtered products for catalog
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchCat = p.category?.name.toLowerCase().includes(q);
        if (!matchName && !matchCat) return false;
      }
      if (selectedCat !== "semua" && p.category_id !== selectedCat) {
        return false;
      }
      return true;
    });
  }, [products, search, selectedCat]);

  if (!isAdmin && !isStaff) {
    return (
      <AppShell title="Akses Terbatas" subtitle="Hanya staf atau admin yang dapat menggunakan aplikasi kasir.">
        <EmptyState
          icon={<ShieldIcon size={36} />}
          title="Akses Ditolak"
          description="Anda tidak memiliki wewenang untuk membuka modul Point of Sale (POS)."
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Aplikasi Kasir POS (Point of Sale)"
      subtitle="Sistem kasir offline & takeaway Ecco Frozen Food terhubung langsung dengan inventaris database."
      actions={
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button
            type="button"
            className={`button ${activeTab === "pos" ? "button-primary" : "button-outline"}`}
            onClick={() => setActiveTab("pos")}
          >
            <WalletIcon size={16} />
            <span>Kasir Aktif</span>
          </button>
          <button
            type="button"
            className={`button ${activeTab === "history" ? "button-primary" : "button-outline"}`}
            onClick={() => setActiveTab("history")}
          >
            <ClockIcon size={16} />
            <span>Riwayat Transaksi</span>
          </button>
        </div>
      }
    >
      {activeTab === "history" ? (
        /* TAB RIWAYAT TRANSAKSI POS */
        <div className="card">
          <div
            style={{
              padding: "1rem 1.25rem",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: "1.05rem" }}>Riwayat Transaksi Penjualan Kasir (POS)</h3>
              <p style={{ margin: "0.2rem 0 0", fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Daftar transaksi kasir yang selesai dan struk pembayaran tersimpan di database.
              </p>
            </div>
            <button
              type="button"
              className="button button-outline"
              onClick={loadHistory}
              disabled={loadingHistory}
            >
              <RefreshIcon size={16} />
              <span>Segarkan</span>
            </button>
          </div>

          {loadingHistory ? (
            <div style={{ padding: "3rem", textAlign: "center" }}>
              <Spinner />
              <p style={{ marginTop: "0.5rem", color: "var(--text-muted)" }}>
                Memuat riwayat transaksi kasir...
              </p>
            </div>
          ) : salesHistory.length === 0 ? (
            <EmptyState
              icon={<WalletIcon size={36} />}
              title="Belum Ada Transaksi POS"
              description="Belum ada transaksi kasir yang tercatat. Silakan lakukan transaksi baru di tab 'Kasir Aktif'."
            />
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th>No. Transaksi</th>
                    <th>Waktu</th>
                    <th>Kasir</th>
                    <th>Pelanggan</th>
                    <th>Metode</th>
                    <th>Total</th>
                    <th style={{ textAlign: "right" }}>Struk</th>
                  </tr>
                </thead>
                <tbody>
                  {salesHistory.map((s) => (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 600 }}>{s.sale_number}</td>
                      <td style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                        {formatDateTime(s.created_at)}
                      </td>
                      <td>{s.cashier_name}</td>
                      <td>{s.customer_name || "Pelanggan Umum"}</td>
                      <td>
                        <span
                          className={`badge ${
                            s.payment_method === "tunai"
                              ? "badge-aktif"
                              : s.payment_method === "qris"
                              ? "badge-warning"
                              : "badge-diproses"
                          }`}
                          style={{ textTransform: "uppercase" }}
                        >
                          {s.payment_method}
                        </span>
                      </td>
                      <td style={{ fontWeight: 700, color: "var(--accent)" }}>
                        {formatIDR(s.total_amount)}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className="button button-outline"
                          style={{ padding: "0.3rem 0.6rem", fontSize: "0.8rem" }}
                          onClick={() => {
                            setReceiptSale(s);
                            setShowReceiptModal(true);
                          }}
                        >
                          <PrinterIcon size={14} />
                          <span>Cetak Struk</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* TAB KASIR AKTIF (SPLIT SCREEN LAYOUT) */
        <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: "1.25rem" }}>
          {/* KOLOM KIRI: PRODUK & KATALOG */}
          <div>
            {/* Search and Category filter */}
            <div className="card" style={{ padding: "0.85rem 1rem", marginBottom: "1rem" }}>
              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
                <div style={{ flex: "1 1 200px", position: "relative" }}>
                  <span
                    style={{
                      position: "absolute",
                      left: "0.75rem",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <SearchIcon size={16} />
                  </span>
                  <input
                    type="text"
                    className="input"
                    style={{ paddingLeft: "2.25rem", width: "100%" }}
                    placeholder="Ketik nama frozen food..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <div style={{ minWidth: "150px" }}>
                  <select
                    className="select"
                    value={selectedCat}
                    onChange={(e) => setSelectedCat(e.target.value)}
                    style={{ width: "100%" }}
                  >
                    <option value="semua">Semua Kategori</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Product Grid */}
            {loading ? (
              <div className="card" style={{ padding: "3rem", textAlign: "center" }}>
                <Spinner />
                <p style={{ marginTop: "0.5rem", color: "var(--text-muted)" }}>
                  Memuat katalog produk kasir...
                </p>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="card">
                <EmptyState
                  icon={<PackageIcon size={36} />}
                  title="Produk Tidak Ditemukan"
                  description="Coba cari kata kunci lain atau pilih kategori lain."
                />
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
                  gap: "0.85rem",
                }}
              >
                {filteredProducts.map((p) => {
                  const isOutOfStock = p.stock <= 0;
                  const inCartItem = cart.find((i) => i.product.id === p.id);
                  const inCartQty = inCartItem?.quantity || 0;

                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => addToCart(p)}
                      style={{
                        background: "var(--card-bg, #ffffff)",
                        border: inCartQty > 0 ? "2px solid var(--accent)" : "1px solid var(--border)",
                        borderRadius: "10px",
                        padding: "0.75rem",
                        textAlign: "left",
                        cursor: isOutOfStock ? "not-allowed" : "pointer",
                        opacity: isOutOfStock ? 0.5 : 1,
                        position: "relative",
                        display: "flex",
                        flexDirection: "column",
                        gap: "0.4rem",
                        transition: "all 0.15s ease",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                      }}
                    >
                      {inCartQty > 0 && (
                        <span
                          style={{
                            position: "absolute",
                            top: "0.5rem",
                            right: "0.5rem",
                            background: "var(--accent)",
                            color: "#fff",
                            borderRadius: "12px",
                            padding: "0.15rem 0.5rem",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                          }}
                        >
                          {inCartQty} di keranjang
                        </span>
                      )}

                      <div
                        style={{
                          height: "90px",
                          borderRadius: "6px",
                          overflow: "hidden",
                          background: "var(--bg-subtle)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          marginBottom: "0.25rem",
                        }}
                      >
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <PackageIcon size={24} style={{ color: "var(--text-muted)" }} />
                        )}
                      </div>

                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: "0.9rem",
                          lineHeight: 1.25,
                          minHeight: "2.3rem",
                          color: "var(--text-primary)",
                        }}
                      >
                        {p.name}
                      </div>

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                          {p.unit}
                        </span>
                        <span
                          style={{
                            fontSize: "0.75rem",
                            padding: "0.1rem 0.35rem",
                            borderRadius: "4px",
                            background: isOutOfStock ? "rgba(239, 68, 68, 0.1)" : "rgba(34, 197, 94, 0.1)",
                            color: isOutOfStock ? "#ef4444" : "#16a34a",
                            fontWeight: 600,
                          }}
                        >
                          {isOutOfStock ? "Habis" : `Stok: ${p.stock}`}
                        </span>
                      </div>

                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: "0.95rem",
                          color: "var(--accent)",
                          marginTop: "0.2rem",
                        }}
                      >
                        {formatIDR(p.price)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* KOLOM KANAN: KERANJANG KASIR & PEMBAYARAN */}
          <div>
            <div className="card" style={{ position: "sticky", top: "1rem" }}>
              {/* Header Keranjang */}
              <div
                style={{
                  padding: "1rem",
                  borderBottom: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: "1rem" }}>Keranjang Kasir</h3>
                  <small style={{ color: "var(--text-muted)" }}>
                    Kasir: <strong>{currentUser?.name || "Kasir"}</strong>
                  </small>
                </div>
                {cart.length > 0 && (
                  <button
                    type="button"
                    className="button button-outline"
                    style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem", color: "var(--danger)" }}
                    onClick={clearCart}
                  >
                    Kosongkan
                  </button>
                )}
              </div>

              {/* Customer Name Input */}
              <div style={{ padding: "0.75rem 1rem", borderBottom: "1px solid var(--border)" }}>
                <input
                  type="text"
                  className="input"
                  style={{ width: "100%", fontSize: "0.85rem" }}
                  placeholder="Nama Pelanggan / Nomor Antrean (Opsional)"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>

              {/* Items List */}
              <div
                style={{
                  padding: "0.5rem 1rem",
                  maxHeight: "260px",
                  overflowY: "auto",
                }}
              >
                {cart.length === 0 ? (
                  <div style={{ padding: "2rem 1rem", textAlign: "center", color: "var(--text-muted)" }}>
                    <PackageIcon size={32} style={{ opacity: 0.4, margin: "0 auto 0.5rem" }} />
                    <p style={{ margin: 0, fontSize: "0.85rem" }}>
                      Keranjang kosong. Pilih produk di panel kiri.
                    </p>
                  </div>
                ) : (
                  cart.map(({ product, quantity }) => (
                    <div
                      key={product.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.75rem",
                        padding: "0.5rem 0",
                        borderBottom: "1px dashed var(--border)",
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>{product.name}</div>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                          {formatIDR(product.price)} / {product.unit}
                        </div>
                      </div>

                      {/* Quantity Controls */}
                      <div style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
                        <button
                          type="button"
                          className="button button-outline"
                          style={{ width: "24px", height: "24px", padding: 0, fontSize: "0.85rem" }}
                          onClick={() => updateQuantity(product.id, quantity - 1)}
                        >
                          -
                        </button>
                        <span
                          style={{
                            minWidth: "22px",
                            textAlign: "center",
                            fontSize: "0.85rem",
                            fontWeight: 600,
                          }}
                        >
                          {quantity}
                        </span>
                        <button
                          type="button"
                          className="button button-outline"
                          style={{ width: "24px", height: "24px", padding: 0, fontSize: "0.85rem" }}
                          onClick={() => updateQuantity(product.id, quantity + 1)}
                        >
                          +
                        </button>
                      </div>

                      {/* Subtotal */}
                      <div
                        style={{
                          minWidth: "75px",
                          textAlign: "right",
                          fontWeight: 600,
                          fontSize: "0.85rem",
                        }}
                      >
                        {formatIDR(product.price * quantity)}
                      </div>

                      {/* Remove Button */}
                      <button
                        type="button"
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--text-muted)",
                          cursor: "pointer",
                          padding: "0.2rem",
                        }}
                        onClick={() => removeFromCart(product.id)}
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Total & Payment Section */}
              <div
                style={{
                  padding: "1rem",
                  backgroundColor: "var(--bg-subtle)",
                  borderTop: "1px solid var(--border)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "0.75rem",
                  }}
                >
                  <span style={{ fontSize: "0.95rem", fontWeight: 600 }}>Total Pembayaran:</span>
                  <span style={{ fontSize: "1.3rem", fontWeight: 800, color: "var(--accent)" }}>
                    {formatIDR(totalAmount)}
                  </span>
                </div>

                {/* Metode Pembayaran Selector */}
                <div style={{ marginBottom: "0.75rem" }}>
                  <label className="form-label" style={{ fontSize: "0.8rem", marginBottom: "0.25rem" }}>
                    Metode Pembayaran
                  </label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.4rem" }}>
                    <button
                      type="button"
                      className={`button ${paymentMethod === "tunai" ? "button-primary" : "button-outline"}`}
                      style={{ padding: "0.4rem 0.5rem", fontSize: "0.8rem", justifyContent: "center" }}
                      onClick={() => setPaymentMethod("tunai")}
                    >
                      <WalletIcon size={14} />
                      <span>Tunai</span>
                    </button>
                    <button
                      type="button"
                      className={`button ${paymentMethod === "transfer" ? "button-primary" : "button-outline"}`}
                      style={{ padding: "0.4rem 0.5rem", fontSize: "0.8rem", justifyContent: "center" }}
                      onClick={() => setPaymentMethod("transfer")}
                    >
                      <CreditCardIcon size={14} />
                      <span>Transfer</span>
                    </button>
                    <button
                      type="button"
                      className={`button ${paymentMethod === "qris" ? "button-primary" : "button-outline"}`}
                      style={{ padding: "0.4rem 0.5rem", fontSize: "0.8rem", justifyContent: "center" }}
                      onClick={() => setPaymentMethod("qris")}
                    >
                      <QrCodeIcon size={14} />
                      <span>QRIS</span>
                    </button>
                  </div>
                </div>

                {/* FORM TUNAI */}
                {paymentMethod === "tunai" && (
                  <div style={{ marginBottom: "0.75rem" }}>
                    <label className="form-label" style={{ fontSize: "0.8rem", marginBottom: "0.25rem" }}>
                      Uang Diterima (Rp)
                    </label>
                    <input
                      type="number"
                      className="input"
                      style={{ width: "100%", fontSize: "1rem", fontWeight: 700 }}
                      value={cashGiven || ""}
                      placeholder="0"
                      onChange={(e) => setCashGiven(Number(e.target.value))}
                    />

                    {/* Quick cash options */}
                    <div style={{ display: "flex", gap: "0.3rem", marginTop: "0.4rem", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="button button-outline"
                        style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}
                        onClick={() => setQuickCash(totalAmount)}
                      >
                        Uang Pas
                      </button>
                      <button
                        type="button"
                        className="button button-outline"
                        style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}
                        onClick={() => setQuickCash(50000)}
                      >
                        50rb
                      </button>
                      <button
                        type="button"
                        className="button button-outline"
                        style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}
                        onClick={() => setQuickCash(100000)}
                      >
                        100rb
                      </button>
                      <button
                        type="button"
                        className="button button-outline"
                        style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}
                        onClick={() => setQuickCash(200000)}
                      >
                        200rb
                      </button>
                    </div>

                    {/* Kembalian */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginTop: "0.6rem",
                        padding: "0.4rem 0.6rem",
                        backgroundColor: changeAmount >= 0 && cashGiven >= totalAmount ? "#dcfce7" : "#fee2e2",
                        borderRadius: "6px",
                      }}
                    >
                      <span style={{ fontSize: "0.8rem", fontWeight: 600 }}>Kembalian:</span>
                      <span
                        style={{
                          fontWeight: 700,
                          fontSize: "0.95rem",
                          color: changeAmount >= 0 && cashGiven >= totalAmount ? "#15803d" : "#b91c1c",
                        }}
                      >
                        {cashGiven < totalAmount
                          ? `Kurang ${formatIDR(totalAmount - cashGiven)}`
                          : formatIDR(changeAmount)}
                      </span>
                    </div>
                  </div>
                )}

                {/* TRANSFER INFO */}
                {paymentMethod === "transfer" && (
                  <div
                    style={{
                      padding: "0.6rem",
                      borderRadius: "6px",
                      background: "rgba(37, 99, 235, 0.08)",
                      fontSize: "0.8rem",
                      marginBottom: "0.75rem",
                    }}
                  >
                    <div>
                      {BUSINESS.bank.name}: <strong>{BUSINESS.bank.account}</strong> (a.n.{" "}
                      {BUSINESS.bank.holder})
                    </div>
                    <small style={{ color: "var(--text-muted)" }}>
                      Pastikan mutasi transfer telah masuk ke m-banking sebelum selesaikan transaksi.
                    </small>
                  </div>
                )}

                {/* QRIS INFO */}
                {paymentMethod === "qris" && (
                  <div
                    style={{
                      padding: "0.75rem",
                      textAlign: "center",
                      borderRadius: "6px",
                      background: "#fff",
                      border: "1px solid var(--border)",
                      marginBottom: "0.75rem",
                    }}
                  >
                    <div
                      style={{
                        width: "120px",
                        height: "120px",
                        margin: "0 auto 0.5rem",
                        backgroundColor: "#f1f5f9",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: "8px",
                      }}
                    >
                      <QrCodeIcon size={80} style={{ color: "#1e293b" }} />
                    </div>
                    <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>QRIS ECCO FROZEN FOOD</div>
                    <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                      Scan QRIS menggunakan aplikasi bank atau dompet digital Anda
                    </div>
                  </div>
                )}

                {/* Action Button */}
                <button
                  type="button"
                  className="button button-primary"
                  style={{ width: "100%", padding: "0.75rem", fontSize: "0.95rem", justifyContent: "center" }}
                  disabled={
                    cart.length === 0 ||
                    submittingSale ||
                    (paymentMethod === "tunai" && cashGiven < totalAmount)
                  }
                  onClick={handleProcessSale}
                >
                  {submittingSale ? (
                    <>
                      <Spinner /> Memproses...
                    </>
                  ) : (
                    <>
                      <PrinterIcon size={18} /> Selesaikan Transaksi & Cetak Struk
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL STRUK PEMBAYARAN THERMAL */}
      <Modal
        open={showReceiptModal}
        onClose={() => setShowReceiptModal(false)}
        title="Struk Penjualan Kasir"
        size="sm"
      >
        {receiptSale && (
          <div>
            {/* Printable Receipt Container */}
            <div
              ref={receiptRef}
              id="printable-receipt"
              style={{
                fontFamily: "'Courier New', Courier, monospace",
                fontSize: "12px",
                lineHeight: "1.4",
                padding: "1rem",
                background: "#fff",
                border: "1px dashed #cbd5e1",
                borderRadius: "4px",
                color: "#000",
                maxWidth: "320px",
                margin: "0 auto",
              }}
            >
              <div style={{ textAlign: "center", marginBottom: "0.5rem" }}>
                <div style={{ fontWeight: "bold", fontSize: "14px" }}>ECCO FROZEN FOOD</div>
                <div>{BUSINESS.tagline}</div>
                <div>{BUSINESS.address}</div>
                <div>WA: {BUSINESS.whatsappDisplay}</div>
                <div>Telepon: {BUSINESS.phone}</div>
              </div>

              <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />

              <div style={{ fontSize: "11px" }}>
                <div>No. Trx : {receiptSale.sale_number}</div>
                <div>Waktu   : {formatDateTime(receiptSale.created_at)}</div>
                <div>Kasir   : {receiptSale.cashier_name}</div>
                <div>Plg     : {receiptSale.customer_name || "Umum"}</div>
              </div>

              <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />

              {/* Items */}
              <div>
                {(receiptSale.items || []).map((item, idx) => (
                  <div key={idx} style={{ marginBottom: "0.3rem" }}>
                    <div style={{ fontWeight: 600 }}>{item.product_name}</div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>
                        {item.quantity} x {item.price.toLocaleString("id-ID")}
                      </span>
                      <span>Rp {item.subtotal.toLocaleString("id-ID")}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />

              {/* Totals */}
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold" }}>
                <span>TOTAL:</span>
                <span>Rp {receiptSale.total_amount.toLocaleString("id-ID")}</span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Bayar ({receiptSale.payment_method.toUpperCase()}):</span>
                <span>Rp {receiptSale.amount_paid.toLocaleString("id-ID")}</span>
              </div>

              {receiptSale.payment_method === "tunai" && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Kembali:</span>
                  <span>Rp {receiptSale.change_amount.toLocaleString("id-ID")}</span>
                </div>
              )}

              <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />

              <div style={{ textAlign: "center", fontSize: "11px", marginTop: "0.5rem" }}>
                <div>* SIMPAN DALAM FREEZER (-18°C) *</div>
                <div>Terima kasih atas kunjungan Anda!</div>
                <div>Barang yang dibeli tidak dapat ditukar</div>
              </div>
            </div>

            {/* Print & Close buttons */}
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: "0.75rem",
                marginTop: "1.25rem",
              }}
            >
              <button
                type="button"
                className="button button-outline"
                onClick={() => setShowReceiptModal(false)}
              >
                Tutup
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={handlePrint}
              >
                <PrinterIcon size={16} />
                <span>Cetak Struk Sekarang</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Print CSS styling */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-receipt,
          #printable-receipt * {
            visibility: visible;
          }
          #printable-receipt {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            border: none !important;
            padding: 0 !important;
          }
        }
      `}</style>
    </AppShell>
  );
}
