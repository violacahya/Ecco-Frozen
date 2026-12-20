"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ProductCard } from "@/components/product-card";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { formatIDR } from "@/lib/utils";
import { BUSINESS } from "@/lib/business";
import type { ProductWithInventory } from "@/lib/supabase/database.types";
import {
  CartIcon,
  HeartIcon,
  PackageIcon,
  PlusIcon,
  SearchIcon,
  SnowflakeIcon,
} from "@/components/icons";
import { EmptyState, Modal, Spinner } from "@/components/ui";

export default function CatalogPage() {
  const {
    dbProducts,
    dbCategories,
    refreshDbProducts,
    cart,
    addToCart,
    currentUser,
    isAdmin,
    isStaff,
    isCustomer,
    wishlistItems,
    wishlistPendingIds,
    isWishlisted,
    toggleWishlist,
  } = useApp();
  const { toast } = useToast();
  const router = useRouter();

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("semua");
  const [selectedProduct, setSelectedProduct] = useState<ProductWithInventory | null>(null);
  const [orderQty, setOrderQty] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    refreshDbProducts().finally(() => setLoading(false));
  }, [refreshDbProducts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dbProducts.filter((product) => {
      const matchCat =
        selectedCategory === "semua" ||
        product.category_id === selectedCategory ||
        product.category?.slug === selectedCategory;
      const matchQuery =
        !q ||
        product.name.toLowerCase().includes(q) ||
        (product.description && product.description.toLowerCase().includes(q));
      return matchCat && matchQuery;
    });
  }, [dbProducts, search, selectedCategory]);

  const handleOpenDetail = (p: ProductWithInventory) => {
    setSelectedProduct(p);
    setOrderQty(1);
  };

  const handleAddToCart = (p: ProductWithInventory, qty: number) => {
    if (p.is_active === false) {
      toast(`Produk "${p.name}" saat ini tidak tersedia.`, "error");
      return;
    }
    if (p.stock <= 0) {
      toast(`Stok "${p.name}" saat ini habis.`, "error");
      return;
    }
    const existingQty = cart.find((item) => item.productId === p.id)?.quantity ?? 0;
    const remaining = p.stock - existingQty;
    if (remaining <= 0) {
      toast(
        `Jumlah "${p.name}" di keranjang sudah mencapai batas stok (${p.stock} ${p.unit}).`,
        "warning",
      );
      return;
    }
    const safeQty = Math.min(qty, remaining);
    addToCart({
      productId: p.id,
      name: p.name,
      unit: p.unit,
      price: p.price,
      imageUrl: p.image_url,
      quantity: safeQty,
    });
    if (safeQty < qty) {
      toast(
        `Ditambahkan ${safeQty} ${p.unit} (menyesuaikan sisa stok yang tersedia).`,
        "warning",
      );
    } else {
      toast(`Berhasil menambahkan ${safeQty} ${p.unit} ke keranjang.`, "success");
    }
    setSelectedProduct(null);
  };

  const handleToggleFavorite = async (p: ProductWithInventory) => {
    if (!currentUser) {
      toast("Silakan masuk terlebih dahulu untuk menambahkan produk ke wishlist.", "info");
      router.push("/login");
      return;
    }
    if (!isCustomer) {
      toast("Fitur Wishlist hanya tersedia untuk akun pelanggan.", "error");
      return;
    }
    const res = await toggleWishlist(p.id);
    if (!res.ok) {
      toast(res.error || "Gagal memperbarui wishlist.", "error");
      if (res.requiresLogin || res.sessionExpired) {
        router.push("/login");
      }
      return;
    }
    if (res.alreadyExists) {
      toast(`"${p.name}" sudah ada di wishlist Anda.`, "info");
    } else if (res.data?.action === "added") {
      toast(`"${p.name}" ditambahkan ke Wishlist.`, "success");
    } else {
      toast(`"${p.name}" dihapus dari Wishlist.`, "info");
    }
  };

  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart],
  );

  return (
    <AppShell
      title="Katalog Produk"
      subtitle="Pilihan produk makanan beku berkualitas dengan jaminan rantai dingin (-18°C)."
      actions={
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          {(isAdmin || isStaff) && (
            <Link href="/admin/products" className="btn btn-outline">
              <PlusIcon size={16} />
              Kelola Produk & Stok
            </Link>
          )}
          {isCustomer && (
            <Link href="/wishlist" className="btn btn-outline" style={{ position: "relative" }}>
              <HeartIcon
                size={17}
                filled={wishlistItems.length > 0}
                style={{ color: wishlistItems.length > 0 ? "#e11d48" : undefined }}
              />
              <span>Wishlist Saya</span>
              {wishlistItems.length > 0 && (
                <span
                  style={{
                    background: "#ffe4e6",
                    color: "#e11d48",
                    borderRadius: "999px",
                    padding: "2px 7px",
                    fontSize: "11px",
                    fontWeight: 700,
                    marginLeft: "2px",
                  }}
                >
                  {wishlistItems.length}
                </span>
              )}
            </Link>
          )}
          <Link href="/cart" className="btn btn-primary" style={{ position: "relative" }}>
            <CartIcon size={18} />
            <span>Keranjang</span>
            {totalCartItems > 0 && (
              <span
                style={{
                  background: "#e11d48",
                  color: "#fff",
                  borderRadius: "999px",
                  padding: "2px 7px",
                  fontSize: "11px",
                  fontWeight: 700,
                  marginLeft: "4px",
                }}
              >
                {totalCartItems}
              </span>
            )}
          </Link>
        </div>
      }
    >
      {/* Notice Pengiriman GoSend Semarang */}
      <div
        style={{
          background: "linear-gradient(135deg, #e0f2fe 0%, #f0fdf4 100%)",
          border: "1px solid #bae6fd",
          borderRadius: "12px",
          padding: "14px 18px",
          marginBottom: "20px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
        }}
      >
        <span style={{ color: "#0284c7" }}>
          <SnowflakeIcon size={24} />
        </span>
        <div style={{ flex: 1, fontSize: "13px", color: "#0369a1" }}>
          <strong>Metode Pengiriman Resmi:</strong> {BUSINESS.shippingArea} menggunakan{" "}
          <strong>{BUSINESS.shippingMethod}</strong> dengan pengemasan thermal agar suhu produk
          tetap terjaga beku (-18°C) sampai di tangan Anda.
        </div>
      </div>

      {/* Filter & Search Bar */}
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
        <div className="input-icon-wrap" style={{ flex: 1, minWidth: "240px" }}>
          <SearchIcon size={17} />
          <input
            type="text"
            placeholder="Cari nama produk makanan beku…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: "flex", gap: "6px", overflowX: "auto", maxWidth: "100%" }}>
          <button
            type="button"
            className={selectedCategory === "semua" ? "btn btn-sm btn-primary" : "btn btn-sm btn-ghost"}
            onClick={() => setSelectedCategory("semua")}
          >
            Semua
          </button>
          {dbCategories.map((c) => (
            <button
              key={c.id}
              type="button"
              className={selectedCategory === c.id ? "btn btn-sm btn-primary" : "btn btn-sm btn-ghost"}
              onClick={() => setSelectedCategory(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Grid Produk */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "40px" }}>
          <Spinner label="Memuat katalog dari database…" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel" style={{ padding: "40px 20px" }}>
          <EmptyState
            icon={<PackageIcon size={36} />}
            title={dbProducts.length === 0 ? "Katalog Produk Belum Diisi" : "Produk Tidak Ditemukan"}
            description={
              dbProducts.length === 0
                ? `Daftar produk ${BUSINESS.brandName} belum dimasukkan ke database Supabase. Pengelola dapat menambahkan produk melalui menu Kelola Produk.`
                : `Tidak ada produk yang cocok dengan pencarian "${search}". Silakan coba kata kunci lain.`
            }
          />
          {dbProducts.length === 0 && (isAdmin || isStaff) && (
            <div style={{ textAlign: "center", marginTop: "16px" }}>
              <Link href="/admin/products" className="btn btn-primary">
                <PlusIcon size={16} />
                Tambah Produk Pertama
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
            gap: "20px",
            marginBottom: "40px",
          }}
        >
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onViewDetail={handleOpenDetail}
              onAddToCart={handleAddToCart}
              showFavorite={isCustomer}
              isFavorite={isCustomer && isWishlisted(product.id)}
              favoritePending={wishlistPendingIds.includes(product.id)}
              onToggleFavorite={handleToggleFavorite}
            />
          ))}
        </div>
      )}

      {/* Floating Bottom Cart Bar */}
      {totalCartItems > 0 && (
        <div
          style={{
            position: "sticky",
            bottom: "20px",
            background: "#0f172a",
            color: "#fff",
            padding: "14px 20px",
            borderRadius: "14px",
            boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.3)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            zIndex: 40,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span
              style={{
                background: "#0284c7",
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <CartIcon size={20} />
            </span>
            <div>
              <p style={{ margin: 0, fontSize: "12px", color: "#94a3b8" }}>
                {totalCartItems} item dalam keranjang
              </p>
              <p style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#38bdf8" }}>
                {formatIDR(cartSubtotal)}
              </p>
            </div>
          </div>
          <Link href="/cart" className="btn btn-primary" style={{ fontWeight: 600 }}>
            Lihat Keranjang & Checkout
          </Link>
        </div>
      )}

      {/* Detail Modal */}
      {selectedProduct && (
        <Modal
          open={Boolean(selectedProduct)}
          title={selectedProduct.name}
          onClose={() => setSelectedProduct(null)}
          size="md"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {selectedProduct.image_url && (
              <div
                style={{
                  maxHeight: "220px",
                  overflow: "hidden",
                  borderRadius: "8px",
                  background: "#f8fafc",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedProduct.image_url}
                  alt={selectedProduct.name}
                  style={{ width: "100%", height: "220px", objectFit: "cover" }}
                />
              </div>
            )}
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  marginBottom: "8px",
                }}
              >
                <span style={{ fontSize: "20px", fontWeight: 700, color: "#0284c7" }}>
                  {formatIDR(selectedProduct.price)}
                </span>
                <span style={{ color: "#64748b" }}>Kemasan: {selectedProduct.unit}</span>
              </div>
              <p style={{ fontSize: "14px", color: "#475569", lineHeight: 1.5 }}>
                {selectedProduct.description || `Produk makanan beku pilihan ${BUSINESS.brandName}.`}
              </p>
            </div>

            <div
              style={{
                background: "#f1f5f9",
                padding: "12px",
                borderRadius: "8px",
                fontSize: "13px",
                display: "flex",
                flexDirection: "column",
                gap: "6px",
              }}
            >
              <div>
                <strong>Suhu Penyimpanan:</strong> {selectedProduct.storage_temp || "-18°C"} (Wajib
                Freezer)
              </div>
              <div>
                <strong>Stok Tersedia:</strong>{" "}
                {selectedProduct.stock > 0 ? (
                  <span style={{ color: "#16a34a", fontWeight: 600 }}>
                    {selectedProduct.stock} {selectedProduct.unit}
                  </span>
                ) : (
                  <span style={{ color: "#dc2626", fontWeight: 600 }}>Stok Habis</span>
                )}
              </div>
              <div>
                <strong>Metode Pengiriman:</strong> {BUSINESS.shippingMethod} ({BUSINESS.shippingArea})
              </div>
            </div>

            {selectedProduct.stock > 0 && (
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <span style={{ fontSize: "14px", fontWeight: 600 }}>Jumlah:</span>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setOrderQty(Math.max(1, orderQty - 1))}
                  >
                    -
                  </button>
                  <span
                    style={{
                      padding: "4px 12px",
                      fontWeight: 700,
                      minWidth: "30px",
                      textAlign: "center",
                    }}
                  >
                    {orderQty}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setOrderQty(Math.min(selectedProduct.stock, orderQty + 1))}
                  >
                    +
                  </button>
                </div>
                <span style={{ marginLeft: "auto", fontSize: "15px", fontWeight: 700 }}>
                  Total: {formatIDR(selectedProduct.price * orderQty)}
                </span>
              </div>
            )}

            <div style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={() => setSelectedProduct(null)}
              >
                Batal
              </button>
              {isCustomer && (
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={wishlistPendingIds.includes(selectedProduct.id)}
                  onClick={() => void handleToggleFavorite(selectedProduct)}
                  style={{
                    color: isWishlisted(selectedProduct.id) ? "#e11d48" : undefined,
                    borderColor: isWishlisted(selectedProduct.id) ? "#fecdd3" : undefined,
                    background: isWishlisted(selectedProduct.id) ? "#fff1f2" : undefined,
                  }}
                >
                  <HeartIcon size={16} filled={isWishlisted(selectedProduct.id)} />
                  {isWishlisted(selectedProduct.id) ? "Tersimpan di Wishlist" : "Simpan ke Wishlist"}
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 2 }}
                disabled={selectedProduct.is_active === false || selectedProduct.stock <= 0}
                onClick={() => handleAddToCart(selectedProduct, orderQty)}
              >
                <CartIcon size={16} />
                {selectedProduct.is_active === false
                  ? "Tidak Tersedia"
                  : selectedProduct.stock <= 0
                    ? "Stok Habis"
                    : "Tambah ke Keranjang"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
