"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { BUSINESS } from "@/lib/business";
import { formatIDR } from "@/lib/utils";
import type { ProductWithInventory } from "@/lib/supabase/database.types";
import {
  AlertIcon,
  CartIcon,
  EyeIcon,
  HeartIcon,
  PackageIcon,
  RefreshIcon,
  SnowflakeIcon,
  ThermometerIcon,
  TrashIcon,
} from "@/components/icons";
import { EmptyState, Modal, Spinner } from "@/components/ui";

export default function WishlistPage() {
  const {
    ready,
    currentUser,
    isCustomer,
    cart,
    addToCart,
    wishlistItems,
    wishlistLoading,
    wishlistError,
    wishlistSessionExpired,
    wishlistPendingIds,
    refreshWishlist,
    removeWishlistItem,
  } = useApp();
  const { toast } = useToast();
  const router = useRouter();

  const [selectedProduct, setSelectedProduct] = useState<ProductWithInventory | null>(null);
  const [orderQty, setOrderQty] = useState(1);

  // Guard tambahan: hanya customer yang sudah login yang boleh mengakses /wishlist.
  useEffect(() => {
    if (!ready) return;
    if (!currentUser) {
      router.replace("/login");
      return;
    }
    if (currentUser.role !== "customer") {
      router.replace("/dashboard");
    }
  }, [ready, currentUser, router]);

  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const handleOpenDetail = (product: ProductWithInventory) => {
    setSelectedProduct(product);
    setOrderQty(1);
  };

  const handleAddToCart = (product: ProductWithInventory, qty: number) => {
    if (product.is_active === false) {
      toast(`Produk "${product.name}" saat ini tidak tersedia.`, "error");
      return;
    }
    if (product.stock <= 0) {
      toast(`Stok "${product.name}" saat ini habis.`, "error");
      return;
    }

    const existingQty = cart.find((item) => item.productId === product.id)?.quantity ?? 0;
    const remaining = product.stock - existingQty;
    if (remaining <= 0) {
      toast(
        `Jumlah "${product.name}" di keranjang sudah mencapai batas stok (${product.stock} ${product.unit}).`,
        "warning",
      );
      return;
    }

    const safeQty = Math.min(qty, remaining);
    addToCart({
      productId: product.id,
      name: product.name,
      unit: product.unit,
      price: product.price,
      imageUrl: product.image_url,
      quantity: safeQty,
    });

    if (safeQty < qty) {
      toast(
        `Ditambahkan ${safeQty} ${product.unit} (menyesuaikan sisa stok yang tersedia).`,
        "warning",
      );
    } else {
      toast(`"${product.name}" (${safeQty} ${product.unit}) ditambahkan ke keranjang.`, "success");
    }
    setSelectedProduct(null);
  };

  const handleRemove = async (productId: string, productName?: string) => {
    const res = await removeWishlistItem(productId);
    if (!res.ok) {
      toast(res.error || "Gagal menghapus produk dari wishlist.", "error");
      return;
    }
    toast(
      productName
        ? `"${productName}" dihapus dari Wishlist.`
        : "Produk dihapus dari Wishlist.",
      "info",
    );
    if (selectedProduct?.id === productId) {
      setSelectedProduct(null);
    }
  };

  return (
    <AppShell
      title="Wishlist Saya"
      subtitle={
        isCustomer && !wishlistSessionExpired
          ? `${wishlistItems.length} produk favorit tersimpan di akun Anda.`
          : "Kelola daftar produk makanan beku favorit Anda."
      }
      actions={
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <Link href="/catalog" className="btn btn-outline">
            <PackageIcon size={16} />
            Jelajahi Katalog
          </Link>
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
      {!isCustomer ? (
        <div className="panel" style={{ padding: "40px 20px" }}>
          <Spinner label="Memeriksa hak akses…" />
        </div>
      ) : wishlistLoading ? (
        <div className="panel" style={{ textAlign: "center", padding: "60px 20px" }}>
          <Spinner label="Memuat daftar wishlist…" />
        </div>
      ) : wishlistSessionExpired ? (
        <div
          className="panel"
          style={{
            padding: "48px 24px",
            textAlign: "center",
            border: "1px solid #e2e8f0",
          }}
        >
          <EmptyState
            icon={<AlertIcon size={36} style={{ color: "#ef4444" }} />}
            title="Sesi Login Telah Berakhir"
            description={
              wishlistError ||
              "Sesi login Anda telah berakhir. Silakan masuk kembali untuk mengakses Wishlist Anda."
            }
            action={
              <Link href="/login" className="btn btn-primary">
                Masuk Kembali
              </Link>
            }
          />
        </div>
      ) : wishlistError ? (
        <div
          className="panel"
          style={{
            padding: "48px 24px",
            textAlign: "center",
            border: "1px solid #fee2e2",
          }}
        >
          <EmptyState
            icon={<AlertIcon size={36} style={{ color: "#ef4444" }} />}
            title="Gagal Memuat Wishlist"
            description={wishlistError}
            action={
              <button type="button" className="btn btn-primary" onClick={() => void refreshWishlist()}>
                <RefreshIcon size={16} />
                Coba Lagi
              </button>
            }
          />
        </div>
      ) : wishlistItems.length === 0 ? (
        <div
          className="panel"
          style={{
            padding: "64px 20px",
            textAlign: "center",
            border: "1px solid #e2e8f0",
          }}
        >
          <EmptyState
            icon={<HeartIcon size={40} style={{ color: "#e11d48" }} />}
            title="Wishlist Anda Masih Kosong"
            description="Simpan produk frozen food favorit Anda dari katalog agar lebih mudah ditemukan dan dipesan kembali kapan saja."
            action={
              <Link href="/catalog" className="btn btn-primary">
                <PackageIcon size={16} />
                Jelajahi Katalog
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <div
            className="panel"
            style={{
              padding: "14px 18px",
              marginBottom: "20px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              flexWrap: "wrap",
              border: "1px solid #e2e8f0",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  background: "#fff1f2",
                  border: "1px solid #fecdd3",
                  color: "#e11d48",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <HeartIcon size={18} filled />
              </span>
              <div>
                <strong style={{ fontSize: "14px", color: "#0f172a" }}>
                  Total Produk Favorit: {wishlistItems.length}
                </strong>
                <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
                  Data tersimpan aman di akun Anda dan selalu diperbarui dari katalog {BUSINESS.brandName}.
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => void refreshWishlist()}
            >
              <RefreshIcon size={15} />
              Segarkan
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
              gap: "20px",
              marginBottom: "40px",
            }}
          >
            {wishlistItems.map((item) => {
              const product = item.product;
              const pending = wishlistPendingIds.includes(item.product_id);
              const isMissingOrInactive = !product || product.is_active === false;
              const isOutOfStock = !product || product.stock <= 0;
              const isBuyDisabled = isMissingOrInactive || isOutOfStock || pending;

              return (
                <article
                  key={item.id}
                  className="panel"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    padding: 0,
                    overflow: "hidden",
                    border: "1px solid #e2e8f0",
                    transition: "transform 0.15s ease, box-shadow 0.15s ease",
                  }}
                >
                  {/* Image */}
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
                    {product?.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.image_url}
                        alt={product.name}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          opacity: isMissingOrInactive ? 0.55 : 1,
                        }}
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <SnowflakeIcon size={48} style={{ color: "#94a3b8" }} />
                    )}

                    {product?.storage_temp && (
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
                        {product.storage_temp}
                      </span>
                    )}

                    <span
                      style={{
                        position: "absolute",
                        top: "10px",
                        right: "10px",
                        background: isMissingOrInactive
                          ? "#e2e8f0"
                          : isOutOfStock
                            ? "#fee2e2"
                            : "#ecfdf5",
                        color: isMissingOrInactive
                          ? "#475569"
                          : isOutOfStock
                            ? "#ef4444"
                            : "#10b981",
                        fontSize: "11px",
                        padding: "3px 8px",
                        borderRadius: "6px",
                        fontWeight: 600,
                      }}
                    >
                      {isMissingOrInactive
                        ? "Tidak Tersedia"
                        : isOutOfStock
                          ? "Stok Habis"
                          : `Stok: ${product.stock}`}
                    </span>
                  </div>

                  {/* Body */}
                  <div
                    style={{
                      padding: "16px",
                      display: "flex",
                      flexDirection: "column",
                      flex: 1,
                    }}
                  >
                    {product?.category?.name && (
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
                      {product ? product.name : "Produk Tidak Tersedia"}
                    </h3>

                    {product && (
                      <p
                        style={{
                          margin: "0 0 12px",
                          fontSize: "12.5px",
                          lineHeight: 1.55,
                          color: "#64748b",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {product.description?.trim() ||
                          `Produk makanan beku pilihan ${BUSINESS.brandName}.`}
                      </p>
                    )}

                    {product ? (
                      <div
                        style={{
                          marginTop: "auto",
                          display: "flex",
                          alignItems: "baseline",
                          justifyContent: "space-between",
                          marginBottom: "14px",
                          paddingTop: "8px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "17px",
                            fontWeight: 700,
                            color: "#0284c7",
                          }}
                        >
                          {formatIDR(product.price)}
                        </span>
                        <span style={{ fontSize: "12px", color: "#64748b" }}>
                          / {product.unit}
                        </span>
                      </div>
                    ) : (
                      <p
                        style={{
                          fontSize: "12px",
                          color: "#64748b",
                          marginBottom: "14px",
                          marginTop: "auto",
                        }}
                      >
                        Produk ini sudah dihapus atau tidak lagi dijual di katalog.
                      </p>
                    )}

                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ flex: 1 }}
                          disabled={!product}
                          onClick={() => product && handleOpenDetail(product)}
                        >
                          <EyeIcon size={14} />
                          Lihat Detail
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ flex: 1 }}
                          disabled={isBuyDisabled}
                          onClick={() => product && handleAddToCart(product, 1)}
                        >
                          <CartIcon size={14} />
                          {isMissingOrInactive
                            ? "Tidak Tersedia"
                            : isOutOfStock
                              ? "Stok Habis"
                              : "Tambah ke Keranjang"}
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={pending}
                        onClick={() => void handleRemove(item.product_id, product?.name)}
                        style={{
                          width: "100%",
                          color: "#dc2626",
                          border: "1px solid #fee2e2",
                          background: "#fef2f2",
                        }}
                      >
                        <TrashIcon size={14} />
                        {pending ? "Menghapus…" : "Hapus dari Wishlist"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Modal Detail Produk */}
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
                {selectedProduct.description ||
                  `Produk makanan beku pilihan ${BUSINESS.brandName}.`}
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
                <strong>Status Ketersediaan:</strong>{" "}
                {selectedProduct.is_active === false ? (
                  <span style={{ color: "#475569", fontWeight: 600 }}>Tidak Tersedia</span>
                ) : selectedProduct.stock > 0 ? (
                  <span style={{ color: "#16a34a", fontWeight: 600 }}>
                    Tersedia ({selectedProduct.stock} {selectedProduct.unit})
                  </span>
                ) : (
                  <span style={{ color: "#dc2626", fontWeight: 600 }}>Stok Habis</span>
                )}
              </div>
              <div>
                <strong>Metode Pengiriman:</strong> {BUSINESS.shippingMethod} ({BUSINESS.shippingArea})
              </div>
            </div>

            {selectedProduct.is_active !== false && selectedProduct.stock > 0 && (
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

            <div style={{ display: "flex", gap: "8px", marginTop: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ color: "#dc2626" }}
                disabled={wishlistPendingIds.includes(selectedProduct.id)}
                onClick={() => void handleRemove(selectedProduct.id, selectedProduct.name)}
              >
                <TrashIcon size={15} />
                Hapus dari Wishlist
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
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
