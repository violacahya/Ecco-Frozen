"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { cn, formatIDR, uid } from "@/lib/utils";
import {
  checkoutPos,
  getCategories,
  getPosSales,
  getProducts,
  voidPosSale,
} from "@/lib/supabase/service";
import type {
  CategoryRow,
  PosSaleWithItems,
  ProductWithInventory,
} from "@/lib/supabase/database.types";
import type { DiscountType } from "@/lib/types";
import { calcPosTotals } from "@/lib/pos-utils";
import {
  AlertIcon,
  ClockIcon,
  CreditCardIcon,
  PackageIcon,
  PrinterIcon,
  QrCodeIcon,
  RefreshIcon,
  SearchIcon,
  ShieldIcon,
  TrashIcon,
  WalletIcon,
} from "@/components/icons";
import { EmptyState, Modal, Spinner } from "@/components/ui";

interface PosCartItem {
  product: ProductWithInventory;
  quantity: number;
}

interface HoldCart {
  id: string;
  customerName: string;
  items: Array<{ productId: string; quantity: number }>;
  discountType: DiscountType;
  discountValue: number;
  createdAt: string;
}

const HOLDS_KEY = "ecco_pos_holds_v1";

function formatSaleTime(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PosCashierPage() {
  const { currentUser, isAdmin, isStaff, refreshDbProducts, settings } = useApp();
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
  const [discountType, setDiscountType] = useState<DiscountType>("nominal");
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [holds, setHolds] = useState<HoldCart[]>([]);

  // Riwayat State
  const [historySearch, setHistorySearch] = useState("");
  const [voidTarget, setVoidTarget] = useState<PosSaleWithItems | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voiding, setVoiding] = useState(false);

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
      const sales = await getPosSales(100);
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
    try {
      const raw = window.localStorage.getItem(HOLDS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setHolds(parsed as HoldCart[]);
      }
    } catch {
      // Data hold rusak atau storage diblokir: abaikan.
    }
  }, []);

  useEffect(() => {
    if (activeTab === "history") {
      loadHistory();
    }
  }, [activeTab]);

  // Calculations
  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  }, [cart]);

  const totals = useMemo(
    () =>
      calcPosTotals(
        subtotal,
        discountType,
        discountValue,
        settings.taxEnabled,
        settings.taxPercent,
      ),
    [subtotal, discountType, discountValue, settings.taxEnabled, settings.taxPercent],
  );
  const totalAmount = totals.totalAmount;

  const changeAmount = useMemo(() => {
    if (paymentMethod !== "tunai") return 0;
    return Math.max(0, cashGiven - totalAmount);
  }, [paymentMethod, cashGiven, totalAmount]);

  const filteredHistory = useMemo(() => {
    const query = historySearch.trim().toLowerCase();
    if (!query) return salesHistory;
    return salesHistory.filter((sale) =>
      `${sale.sale_number} ${sale.customer_name || ""}`.toLowerCase().includes(query),
    );
  }, [salesHistory, historySearch]);

  const persistHolds = (next: HoldCart[]) => {
    setHolds(next);
    try {
      window.localStorage.setItem(HOLDS_KEY, JSON.stringify(next));
    } catch {
      // Storage penuh atau diblokir: abaikan agar UI tetap berjalan.
    }
  };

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

    if (!Number.isFinite(qty) || qty <= 0) {
      removeFromCart(productId);
      return;
    }

    let nextQty = Math.floor(qty);
    if (nextQty > item.product.stock) {
      toast(`Maksimal stok tersedia adalah ${item.product.stock} ${item.product.unit}`, "warning");
      nextQty = item.product.stock;
    }

    setCart((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, quantity: nextQty } : i)),
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setCashGiven(0);
    setCustomerName("");
    setDiscountType("nominal");
    setDiscountValue(0);
  };

  // Quick cash buttons
  const setQuickCash = (amount: number) => {
    setCashGiven(amount);
  };

  // Hold / park cart
  const handleHoldCart = () => {
    if (cart.length === 0) {
      toast("Keranjang belanja kasir masih kosong", "error");
      return;
    }
    const hold: HoldCart = {
      id: uid("hold"),
      customerName: customerName.trim(),
      items: cart.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
      })),
      discountType,
      discountValue,
      createdAt: new Date().toISOString(),
    };
    persistHolds([hold, ...holds]);
    clearCart();
    toast(
      `Keranjang ${hold.customerName || "Pelanggan Umum"} ditahan. Panggil kembali dari daftar keranjang ditahan.`,
      "success",
    );
  };

  const handleResumeHold = (hold: HoldCart) => {
    const restored: PosCartItem[] = [];
    let adjusted = false;

    hold.items.forEach((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product || product.stock <= 0) {
        adjusted = true;
        return;
      }
      const qty = Math.min(item.quantity, product.stock);
      if (qty < item.quantity) adjusted = true;
      if (qty > 0) restored.push({ product, quantity: qty });
    });

    if (restored.length === 0) {
      persistHolds(holds.filter((h) => h.id !== hold.id));
      toast("Produk dalam keranjang tahan sudah tidak tersedia.", "error");
      return;
    }

    setCart(restored);
    setCustomerName(hold.customerName);
    setDiscountType(hold.discountType ?? "nominal");
    setDiscountValue(Number(hold.discountValue) || 0);
    setCashGiven(0);
    persistHolds(holds.filter((h) => h.id !== hold.id));
    toast(
      adjusted
        ? "Keranjang tahan dipanggil kembali; sebagian jumlah disesuaikan dengan stok."
        : "Keranjang tahan dipanggil kembali.",
      adjusted ? "warning" : "success",
    );
  };

  const handleDeleteHold = (id: string) => {
    persistHolds(holds.filter((hold) => hold.id !== id));
    toast("Keranjang tahan dihapus.", "info");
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
        discountType: totals.discountAmount > 0 ? discountType : undefined,
        discountValue: totals.discountAmount > 0 ? discountValue : undefined,
        taxEnabled: settings.taxEnabled,
        taxPercent: settings.taxPercent,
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

  // Void transaksi & kembalikan stok
  const handleVoidSale = async () => {
    if (!voidTarget) return;
    setVoiding(true);
    try {
      const res = await voidPosSale(
        voidTarget.id,
        voidReason.trim() || "Dibatalkan oleh kasir",
        currentUser?.name || "Kasir",
      );
      if (!res.ok) {
        toast(res.error || "Gagal membatalkan transaksi", "error");
        return;
      }
      toast(
        `Transaksi ${voidTarget.sale_number} dibatalkan. Stok produk dikembalikan otomatis.`,
        "success",
      );
      setVoidTarget(null);
      setVoidReason("");
      await loadHistory();
      await loadData();
      await refreshDbProducts();
    } catch (err: any) {
      toast(err.message || "Terjadi kesalahan saat void transaksi", "error");
    } finally {
      setVoiding(false);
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

  const receiptSubtotal = receiptSale
    ? typeof receiptSale.subtotal === "number"
      ? receiptSale.subtotal
      : (receiptSale.items || []).reduce(
          (sum, item) => sum + item.subtotal,
          0,
        ) || receiptSale.total_amount
    : 0;
  const receiptDiscount = receiptSale?.discount_amount ?? 0;
  const receiptTax = receiptSale?.tax_amount ?? 0;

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
            className={cn("btn", activeTab === "pos" ? "btn-primary" : "btn-ghost")}
            onClick={() => setActiveTab("pos")}
          >
            <WalletIcon size={16} />
            <span>Kasir Aktif</span>
          </button>
          <button
            type="button"
            className={cn("btn", activeTab === "history" ? "btn-primary" : "btn-ghost")}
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
        <div className="panel pos-history-panel">
          <div className="pos-history-head">
            <div>
              <h3 className="panel-title">Riwayat Transaksi Penjualan Kasir (POS)</h3>
              <p className="panel-subtitle">
                Cari nomor transaksi atau pelanggan, cetak ulang struk, atau batalkan (void) transaksi.
              </p>
            </div>
            <div className="pos-history-actions">
              <div className="pos-search pos-history-search">
                <SearchIcon size={16} />
                <input
                  type="search"
                  placeholder="Cari no. transaksi / nama pelanggan..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  aria-label="Cari riwayat transaksi"
                />
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={loadHistory}
                disabled={loadingHistory}
              >
                <RefreshIcon size={16} />
                <span>Segarkan</span>
              </button>
            </div>
          </div>

          {loadingHistory ? (
            <div style={{ padding: "3rem", textAlign: "center" }}>
              <Spinner />
              <p style={{ marginTop: "0.5rem", color: "var(--muted)" }}>
                Memuat riwayat transaksi kasir...
              </p>
            </div>
          ) : salesHistory.length === 0 ? (
            <EmptyState
              icon={<WalletIcon size={36} />}
              title="Belum Ada Transaksi POS"
              description="Belum ada transaksi kasir yang tercatat. Silakan lakukan transaksi baru di tab 'Kasir Aktif'."
            />
          ) : filteredHistory.length === 0 ? (
            <EmptyState
              icon={<SearchIcon size={36} />}
              title="Transaksi Tidak Ditemukan"
              description="Tidak ada transaksi yang cocok dengan nomor transaksi atau nama pelanggan tersebut."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table pos-history-table">
                <thead>
                  <tr>
                    <th>No. Transaksi</th>
                    <th>Waktu</th>
                    <th>Kasir</th>
                    <th>Pelanggan</th>
                    <th>Metode</th>
                    <th>Total</th>
                    <th style={{ textAlign: "right" }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.map((s) => {
                    const isVoid = s.status === "void";
                    return (
                      <tr key={s.id} className={isVoid ? "pos-row-void" : undefined}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{s.sale_number}</div>
                          {isVoid && (
                            <div className="pos-void-note">
                              VOID{s.void_reason ? ` · ${s.void_reason}` : ""}
                            </div>
                          )}
                        </td>
                        <td style={{ fontSize: "0.85rem", color: "var(--muted)" }}>
                          {formatSaleTime(s.created_at)}
                        </td>
                        <td>{s.cashier_name}</td>
                        <td>{s.customer_name || "Pelanggan Umum"}</td>
                        <td>
                          <span
                            className={cn(
                              "badge",
                              s.payment_method === "tunai"
                                ? "badge-aktif"
                                : s.payment_method === "qris"
                                ? "badge-order-menunggu"
                                : "badge-prospek",
                            )}
                            style={{ textTransform: "uppercase" }}
                          >
                            {s.payment_method}
                          </span>
                        </td>
                        <td
                          style={{
                            fontWeight: 700,
                            color: isVoid ? "var(--muted)" : "var(--primary)",
                            textDecoration: isVoid ? "line-through" : undefined,
                          }}
                        >
                          {formatIDR(s.total_amount)}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <div className="pos-row-actions">
                            <button
                              type="button"
                              className="btn btn-ghost pos-btn-sm"
                              onClick={() => {
                                setReceiptSale(s);
                                setShowReceiptModal(true);
                              }}
                            >
                              <PrinterIcon size={14} />
                              <span>Struk</span>
                            </button>
                            {!isVoid && (
                              <button
                                type="button"
                                className="btn btn-danger-ghost pos-btn-sm"
                                onClick={() => {
                                  setVoidTarget(s);
                                  setVoidReason("");
                                }}
                              >
                                <AlertIcon size={14} />
                                <span>Void</span>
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
        </div>
      ) : (
        /* TAB KASIR AKTIF (SPLIT SCREEN LAYOUT) */
        <div className="pos-layout">
          {/* KOLOM KIRI: PRODUK & KATALOG */}
          <section className="pos-catalog">
            {/* Search and Category filter */}
            <div className="panel pos-toolbar">
              <div className="pos-search">
                <SearchIcon size={16} />
                <input
                  type="text"
                  placeholder="Ketik nama produk atau kategori..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Cari produk"
                />
              </div>

              <select
                className="pos-select"
                value={selectedCat}
                onChange={(e) => setSelectedCat(e.target.value)}
                aria-label="Filter kategori produk"
              >
                <option value="semua">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Product Grid */}
            {loading ? (
              <div className="panel" style={{ padding: "3rem", textAlign: "center" }}>
                <Spinner />
                <p style={{ marginTop: "0.5rem", color: "var(--muted)" }}>
                  Memuat katalog produk kasir...
                </p>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="panel">
                <EmptyState
                  icon={<PackageIcon size={36} />}
                  title="Produk Tidak Ditemukan"
                  description="Coba cari kata kunci lain atau pilih kategori lain."
                />
              </div>
            ) : (
              <div className="pos-grid">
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
                      className={cn(
                        "pos-product-card",
                        isOutOfStock && "pos-product-card-out",
                        inCartQty > 0 && "pos-product-card-active",
                      )}
                    >
                      {inCartQty > 0 && (
                        <span className="pos-cart-count">{inCartQty} di keranjang</span>
                      )}

                      <div className="pos-product-image">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <PackageIcon size={24} />
                        )}
                      </div>

                      <div className="pos-product-name">{p.name}</div>

                      <div className="pos-product-meta">
                        <span>{p.unit}</span>
                        <span
                          className={cn(
                            "pos-stock-badge",
                            isOutOfStock ? "pos-stock-out" : "pos-stock-ok",
                          )}
                        >
                          {isOutOfStock ? "Habis" : `Stok: ${p.stock}`}
                        </span>
                      </div>

                      <div className="pos-product-price">{formatIDR(p.price)}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* KOLOM KANAN: KERANJANG KASIR & PEMBAYARAN */}
          <aside className="pos-cart-column">
            <div className="panel pos-cart-panel">
              {/* Header Keranjang */}
              <div className="pos-cart-head">
                <div>
                  <h3 className="panel-title">Keranjang Kasir</h3>
                  <small style={{ color: "var(--muted)" }}>
                    Kasir: <strong>{currentUser?.name || "Kasir"}</strong>
                  </small>
                </div>
                {cart.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost pos-btn-sm"
                    onClick={clearCart}
                  >
                    Kosongkan
                  </button>
                )}
              </div>

              {/* Customer Name Input */}
              <div className="pos-cart-customer">
                <input
                  type="text"
                  className="pos-input"
                  placeholder="Nama Pelanggan / Nomor Antrean (Opsional)"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>

              {/* Hold / Parked Carts */}
              {holds.length > 0 && (
                <div className="pos-holds">
                  <div className="pos-holds-title">
                    <ClockIcon size={14} />
                    <span>Keranjang Ditahan ({holds.length})</span>
                  </div>
                  {holds.map((hold) => {
                    const itemCount = hold.items.reduce((sum, item) => sum + item.quantity, 0);
                    return (
                      <div key={hold.id} className="pos-hold-item">
                        <div className="pos-hold-info">
                          <strong>{hold.customerName || "Pelanggan Umum"}</strong>
                          <small>
                            {itemCount} item ·{" "}
                            {new Date(hold.createdAt).toLocaleTimeString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </small>
                        </div>
                        <div className="pos-hold-actions">
                          <button
                            type="button"
                            className="btn btn-primary pos-btn-xs"
                            onClick={() => handleResumeHold(hold)}
                          >
                            Panggil
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost pos-btn-xs"
                            onClick={() => handleDeleteHold(hold.id)}
                            aria-label="Hapus keranjang tahan"
                          >
                            <TrashIcon size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Items List */}
              <div className="pos-cart-items">
                {cart.length === 0 ? (
                  <div className="pos-cart-empty">
                    <PackageIcon size={32} />
                    <p>Keranjang kosong. Pilih produk di panel kiri.</p>
                  </div>
                ) : (
                  cart.map(({ product, quantity }) => (
                    <div key={product.id} className="pos-cart-item">
                      <div className="pos-cart-item-info">
                        <div className="pos-cart-item-name">{product.name}</div>
                        <div className="pos-cart-item-price">
                          {formatIDR(product.price)} / {product.unit}
                        </div>
                      </div>

                      {/* Quantity Controls */}
                      <div className="pos-qty-controls">
                        <button
                          type="button"
                          className="btn btn-ghost pos-qty-btn"
                          onClick={() => updateQuantity(product.id, quantity - 1)}
                          aria-label={`Kurangi ${product.name}`}
                        >
                          -
                        </button>
                        <input
                          type="number"
                          className="pos-qty-input"
                          min={1}
                          max={product.stock}
                          value={quantity}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === "") return;
                            updateQuantity(product.id, Number(raw));
                          }}
                          aria-label={`Jumlah ${product.name}`}
                        />
                        <button
                          type="button"
                          className="btn btn-ghost pos-qty-btn"
                          onClick={() => updateQuantity(product.id, quantity + 1)}
                          aria-label={`Tambah ${product.name}`}
                        >
                          +
                        </button>
                      </div>

                      {/* Subtotal */}
                      <div className="pos-cart-item-subtotal">
                        {formatIDR(product.price * quantity)}
                      </div>

                      {/* Remove Button */}
                      <button
                        type="button"
                        className="pos-remove-btn"
                        onClick={() => removeFromCart(product.id)}
                        aria-label={`Hapus ${product.name}`}
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Total & Payment Section */}
              <div className="pos-cart-foot">
                {/* Diskon Transaksi */}
                <div className="pos-discount">
                  <label className="pos-label" htmlFor="pos-discount-value">
                    Diskon Transaksi
                  </label>
                  <div className="pos-discount-controls">
                    <select
                      className="pos-select pos-discount-type"
                      value={discountType}
                      onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                      aria-label="Jenis diskon"
                    >
                      <option value="nominal">Rp</option>
                      <option value="percent">%</option>
                    </select>
                    <input
                      id="pos-discount-value"
                      type="number"
                      className="pos-input"
                      min={0}
                      max={discountType === "percent" ? 100 : undefined}
                      value={discountValue || ""}
                      placeholder="0"
                      onChange={(e) =>
                        setDiscountValue(Math.max(0, Number(e.target.value) || 0))
                      }
                    />
                  </div>
                </div>

                {/* Rincian Total */}
                <div className="pos-summary">
                  <div className="pos-summary-row">
                    <span>Subtotal</span>
                    <span>{formatIDR(totals.subtotal)}</span>
                  </div>
                  <div className="pos-summary-row">
                    <span>Diskon</span>
                    <span>-{formatIDR(totals.discountAmount)}</span>
                  </div>
                  {settings.taxEnabled && (
                    <div className="pos-summary-row">
                      <span>PPN ({settings.taxPercent}%)</span>
                      <span>{formatIDR(totals.taxAmount)}</span>
                    </div>
                  )}
                  <div className="pos-summary-row pos-summary-total">
                    <span>Total Akhir</span>
                    <span>{formatIDR(totalAmount)}</span>
                  </div>
                </div>

                {/* Metode Pembayaran Selector */}
                <div style={{ marginBottom: "0.75rem" }}>
                  <label className="pos-label">Metode Pembayaran</label>
                  <div className="pos-payment-methods">
                    <button
                      type="button"
                      className={cn(
                        "btn pos-payment-btn",
                        paymentMethod === "tunai" ? "btn-primary" : "btn-ghost",
                      )}
                      onClick={() => setPaymentMethod("tunai")}
                    >
                      <WalletIcon size={14} />
                      <span>Tunai</span>
                    </button>
                    <button
                      type="button"
                      className={cn(
                        "btn pos-payment-btn",
                        paymentMethod === "transfer" ? "btn-primary" : "btn-ghost",
                      )}
                      onClick={() => setPaymentMethod("transfer")}
                    >
                      <CreditCardIcon size={14} />
                      <span>Transfer</span>
                    </button>
                    <button
                      type="button"
                      className={cn(
                        "btn pos-payment-btn",
                        paymentMethod === "qris" ? "btn-primary" : "btn-ghost",
                      )}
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
                    <label className="pos-label" htmlFor="pos-cash-given">
                      Uang Diterima (Rp)
                    </label>
                    <input
                      id="pos-cash-given"
                      type="number"
                      className="pos-input pos-cash-input"
                      value={cashGiven || ""}
                      placeholder="0"
                      onChange={(e) => setCashGiven(Number(e.target.value))}
                    />

                    {/* Quick cash options */}
                    <div className="pos-quick-cash">
                      <button
                        type="button"
                        className="btn btn-ghost pos-btn-xs"
                        onClick={() => setQuickCash(totalAmount)}
                      >
                        Uang Pas
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost pos-btn-xs"
                        onClick={() => setQuickCash(50000)}
                      >
                        50rb
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost pos-btn-xs"
                        onClick={() => setQuickCash(100000)}
                      >
                        100rb
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost pos-btn-xs"
                        onClick={() => setQuickCash(200000)}
                      >
                        200rb
                      </button>
                    </div>

                    {/* Kembalian */}
                    <div
                      className={cn(
                        "pos-change-box",
                        cashGiven >= totalAmount ? "pos-change-ok" : "pos-change-short",
                      )}
                    >
                      <span>Kembalian:</span>
                      <strong>
                        {cashGiven < totalAmount
                          ? `Kurang ${formatIDR(totalAmount - cashGiven)}`
                          : formatIDR(changeAmount)}
                      </strong>
                    </div>
                  </div>
                )}

                {/* TRANSFER INFO */}
                {paymentMethod === "transfer" && (
                  <div className="pos-info-box">
                    {settings.bankAccounts.length > 0 ? (
                      settings.bankAccounts.map((account) => (
                        <div key={`${account.bank}-${account.account}`}>
                          {account.bank}: <strong>{account.account}</strong> ({account.holder})
                        </div>
                      ))
                    ) : (
                      <div>Belum ada rekening transfer yang diatur.</div>
                    )}
                    <small>
                      Pastikan mutasi transfer telah masuk ke m-banking sebelum selesaikan transaksi.
                    </small>
                  </div>
                )}

                {/* QRIS INFO */}
                {paymentMethod === "qris" && (
                  <div className="pos-qris-box">
                    <div className="pos-qris-icon">
                      <QrCodeIcon size={80} />
                    </div>
                    <div className="pos-qris-title">
                      QRIS {settings.storeName.toUpperCase()}
                    </div>
                    <div className="pos-qris-sub">
                      Scan dengan aplikasi pembayaran yang mendukung QRIS
                    </div>
                  </div>
                )}

                {/* Hold Cart Button */}
                <button
                  type="button"
                  className="btn btn-ghost btn-block"
                  style={{ marginBottom: "0.5rem" }}
                  disabled={cart.length === 0 || submittingSale}
                  onClick={handleHoldCart}
                >
                  <ClockIcon size={16} />
                  <span>Tahan Transaksi (Hold Cart)</span>
                </button>

                {/* Action Button */}
                <button
                  type="button"
                  className="btn btn-primary btn-block pos-checkout-btn"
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
          </aside>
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
            <div ref={receiptRef} id="printable-receipt" className="pos-receipt">
              <div style={{ textAlign: "center", marginBottom: "0.5rem" }}>
                <div style={{ fontWeight: "bold", fontSize: "14px" }}>
                  {settings.storeName.toUpperCase()}
                </div>
                {settings.tagline && <div>{settings.tagline}</div>}
                {settings.address && <div>{settings.address}</div>}
                {settings.city &&
                  !settings.address.toLowerCase().includes(settings.city.toLowerCase()) && (
                    <div>{settings.city}</div>
                  )}
                {settings.whatsapp && <div>WA: {settings.whatsapp}</div>}
              </div>

              <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />

              <div style={{ fontSize: "11px" }}>
                <div>No. Trx : {receiptSale.sale_number}</div>
                <div>Waktu   : {formatSaleTime(receiptSale.created_at)}</div>
                <div>Kasir   : {receiptSale.cashier_name}</div>
                <div>Plg     : {receiptSale.customer_name || "Umum"}</div>
                {receiptSale.status === "void" && <div>Status  : VOID / DIBATALKAN</div>}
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
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Subtotal:</span>
                <span>Rp {receiptSubtotal.toLocaleString("id-ID")}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Diskon:</span>
                <span>-Rp {receiptDiscount.toLocaleString("id-ID")}</span>
              </div>
              {(settings.taxEnabled || receiptTax > 0) && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>PPN{settings.taxEnabled ? ` (${settings.taxPercent}%)` : ""}:</span>
                  <span>Rp {receiptTax.toLocaleString("id-ID")}</span>
                </div>
              )}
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

              {receiptSale.status === "void" && (
                <>
                  <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />
                  <div style={{ textAlign: "center", fontWeight: "bold" }}>
                    *** TRANSAKSI DIBATALKAN (VOID) ***
                  </div>
                  {receiptSale.void_reason && (
                    <div style={{ textAlign: "center", fontSize: "11px" }}>
                      Alasan: {receiptSale.void_reason}
                    </div>
                  )}
                </>
              )}

              {receiptSale.payment_method === "transfer" && settings.bankAccounts.length > 0 && (
                <>
                  <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />
                  <div style={{ fontSize: "11px" }}>
                    {settings.bankAccounts.map((account) => (
                      <div key={`${account.bank}-${account.account}`}>
                        {account.bank}: {account.account} a.n. {account.holder}
                      </div>
                    ))}
                  </div>
                </>
              )}

              <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />

              <div
                style={{
                  textAlign: "center",
                  fontSize: "11px",
                  marginTop: "0.5rem",
                  whiteSpace: "pre-line",
                }}
              >
                {settings.receiptFooter}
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
                className="btn btn-ghost"
                onClick={() => setShowReceiptModal(false)}
              >
                Tutup
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handlePrint}
              >
                <PrinterIcon size={16} />
                <span>Cetak Struk Sekarang</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL VOID TRANSAKSI */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => {
          if (voiding) return;
          setVoidTarget(null);
          setVoidReason("");
        }}
        title="Batalkan Transaksi (Void)"
        description="Stok produk pada transaksi ini akan dikembalikan otomatis ke inventaris."
        size="sm"
      >
        {voidTarget && (
          <div>
            <div className="pos-void-summary">
              <div>
                <strong>{voidTarget.sale_number}</strong>
                <small>
                  {voidTarget.customer_name || "Pelanggan Umum"} ·{" "}
                  {formatSaleTime(voidTarget.created_at)}
                </small>
              </div>
              <strong>{formatIDR(voidTarget.total_amount)}</strong>
            </div>

            <label className="pos-label" htmlFor="pos-void-reason">
              Alasan pembatalan (opsional)
            </label>
            <textarea
              id="pos-void-reason"
              className="pos-textarea"
              rows={3}
              placeholder="Contoh: salah input qty / pelanggan batal / transaksi ganda"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
            />

            <div className="pos-modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setVoidTarget(null);
                  setVoidReason("");
                }}
                disabled={voiding}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleVoidSale}
                disabled={voiding}
              >
                {voiding ? "Memproses..." : "Ya, Batalkan & Kembalikan Stok"}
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
