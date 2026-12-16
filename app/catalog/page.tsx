"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { formatIDR } from "@/lib/utils";
import { BUSINESS } from "@/lib/business";
import type { ProductWithInventory } from "@/lib/supabase/database.types";
import {
  CartIcon,
  CheckIcon,
  FilterIcon,
  PackageIcon,
  PlusIcon,
  SearchIcon,
  SnowflakeIcon,
  ThermometerIcon,
} from "@/components/icons";
import { EmptyState, Modal, Spinner } from "@/components/ui";

export default function CatalogPage() {
  const { dbProducts, dbCategories, refreshDbProducts, cart, addToCart, isAdmin, isStaff } =
    useApp();
  const { toast } = useToast();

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
    if (p.stock <= 0) {
      toast(`Stok "${p.name}" saat ini habis.`, "error");
      return;
    }
    const safeQty = Math.min(qty, p.stock);
    addToCart({
      productId: p.id,
      name: p.name,
      unit: p.unit,
      price: p.price,
      imageUrl: p.image_url,
      quantity: safeQty,
    });
    toast(`Berhasil menambahkan ${safeQty} ${p.unit} ke keranjang.`, "success");
    setSelectedProduct(null);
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
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          {(isAdmin || isStaff) && (
            <Link href="/admin/products" className="btn btn-outline">
              <PlusIcon size={16} />
              Kelola Produk & Stok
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
          {filtered.map((product) => {
            const isOutOfStock = product.stock <= 0;
            return (
              <div
                key={product.id}
                className="panel"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: "0",
                  overflow: "hidden",
                  border: "1px solid #e2e8f0",
                  transition: "transform 0.15s ease, box-shadow 0.15s ease",
                }}
              >
                {/* Product Image Frame */}
                <div
                  style={{
                    position: "relative",
                    background: "#f8fafc",
                    height: "170px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    borderBottom: "1px solid #f1f5f9",
                  }}
                >
                  {product.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.image_url}
                      alt={product.name}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                      }}
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = "none";
                      }}
                    />
                  ) : (
                    <SnowflakeIcon size={48} style={{ color: "#94a3b8" }} />
                  )}

                  {/* Temperature Badge */}
                  <span
                    style={{
                      position: "absolute",
                      top: "10px",
                      left: "10px",
                      background: "rgba(15, 23, 42, 0.8)",
                      color: "#38bdf8",
                      fontSize: "11px",
                      padding: "3px 8px",
                      borderRadius: "6px",
                      fontWeight: 600,
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <ThermometerIcon size={12} />
                    {product.storage_temp || "-18°C"}
                  </span>

                  {/* Stock Status Badge */}
                  <span
                    style={{
                      position: "absolute",
                      top: "10px",
                      right: "10px",
                      background: isOutOfStock ? "#fee2e2" : "#ecfdf5",
                      color: isOutOfStock ? "#ef4444" : "#10b981",
                      fontSize: "11px",
                      padding: "3px 8px",
                      borderRadius: "6px",
                      fontWeight: 600,
                    }}
                  >
                    {isOutOfStock ? "Stok Habis" : `Stok: ${product.stock}`}
                  </span>
                </div>

                {/* Content */}
                <div
                  style={{
                    padding: "16px",
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                  }}
                >
                  {product.category?.name && (
                    <span
                      style={{
                        fontSize: "11px",
                        color: "#64748b",
                        textTransform: "uppercase",
                        fontWeight: 600,
                        letterSpacing: "0.5px",
                        marginBottom: "4px",
                      }}
                    >
                      {product.category.name}
                    </span>
                  )}
                  <h3
                    style={{
                      fontSize: "16px",
                      fontWeight: 600,
                      color: "#0f172a",
                      marginBottom: "6px",
                      lineHeight: 1.3,
                    }}
                  >
                    {product.name}
                  </h3>
                  <p
                    style={{
                      fontSize: "12px",
                      color: "#64748b",
                      marginBottom: "12px",
                      lineHeight: 1.4,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {product.description || `Produk makanan beku pilihan ${BUSINESS.brandName}.`}
                  </p>

                  <div
                    style={{
                      marginTop: "auto",
                      display: "flex",
                      alignItems: "baseline",
                      justifyContent: "space-between",
                      marginBottom: "14px",
                    }}
                  >
                    <span style={{ fontSize: "17px", fontWeight: 700, color: "#0284c7" }}>
                      {formatIDR(product.price)}
                    </span>
                    <span style={{ fontSize: "12px", color: "#64748b" }}>/ {product.unit}</span>
                  </div>

                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => handleOpenDetail(product)}
                    >
                      Detail
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      disabled={isOutOfStock}
                      onClick={() => handleAddToCart(product, 1)}
                    >
                      <CartIcon size={14} />
                      {isOutOfStock ? "Habis" : "Beli"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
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

            <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={() => setSelectedProduct(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 2 }}
                disabled={selectedProduct.stock <= 0}
                onClick={() => handleAddToCart(selectedProduct, orderQty)}
              >
                <CartIcon size={16} />
                Tambah ke Keranjang
              </button>
            </div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
