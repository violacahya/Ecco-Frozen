"use client";

import type { ProductWithInventory } from "@/lib/supabase/database.types";
import { BUSINESS } from "@/lib/business";
import { formatIDR } from "@/lib/utils";
import {
  CartIcon,
  HeartIcon,
  SnowflakeIcon,
  ThermometerIcon,
} from "./icons";

interface ProductCardProps {
  product: ProductWithInventory;
  onViewDetail: (product: ProductWithInventory) => void;
  onAddToCart: (product: ProductWithInventory, qty: number) => void;
  /** Hanya true untuk role customer. Admin/Staff tidak menampilkan tombol Favorite. */
  showFavorite?: boolean;
  isFavorite?: boolean;
  favoritePending?: boolean;
  onToggleFavorite?: (product: ProductWithInventory) => void;
}

export function ProductCard({
  product,
  onViewDetail,
  onAddToCart,
  showFavorite = false,
  isFavorite = false,
  favoritePending = false,
  onToggleFavorite,
}: ProductCardProps) {
  const isUnavailable = product.is_active === false;
  const isOutOfStock = product.stock <= 0;
  const isBuyDisabled = isUnavailable || isOutOfStock;

  return (
    <div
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
              opacity: isUnavailable ? 0.55 : 1,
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
            background: isUnavailable
              ? "#e2e8f0"
              : isOutOfStock
                ? "#fee2e2"
                : "#ecfdf5",
            color: isUnavailable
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
          {isUnavailable
            ? "Tidak Tersedia"
            : isOutOfStock
              ? "Stok Habis"
              : `Stok: ${product.stock}`}
        </span>

        {/* Favorite Heart Button (Khusus Customer) */}
        {showFavorite && onToggleFavorite && (
          <button
            type="button"
            disabled={favoritePending}
            aria-label={
              isFavorite
                ? `Hapus ${product.name} dari wishlist`
                : `Tambahkan ${product.name} ke wishlist`
            }
            aria-pressed={isFavorite}
            title={isFavorite ? "Hapus dari Wishlist" : "Simpan ke Wishlist"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(product);
            }}
            style={{
              position: "absolute",
              bottom: "10px",
              right: "10px",
              width: "36px",
              height: "36px",
              borderRadius: "999px",
              border: isFavorite ? "1px solid #fecdd3" : "1px solid #e2e8f0",
              background: isFavorite
                ? "rgba(255, 241, 242, 0.96)"
                : "rgba(255, 255, 255, 0.94)",
              color: isFavorite ? "#e11d48" : "#64748b",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 4px 12px rgba(15, 23, 42, 0.12)",
              cursor: favoritePending ? "wait" : "pointer",
              opacity: favoritePending ? 0.65 : 1,
              transition: "transform 0.15s ease, background 0.15s ease, color 0.15s ease",
            }}
          >
            <HeartIcon size={18} filled={isFavorite} />
          </button>
        )}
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
            onClick={() => onViewDetail(product)}
          >
            Detail
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ flex: 1 }}
            disabled={isBuyDisabled}
            onClick={() => onAddToCart(product, 1)}
          >
            <CartIcon size={14} />
            {isUnavailable ? "Nonaktif" : isOutOfStock ? "Habis" : "Beli"}
          </button>
        </div>
      </div>
    </div>
  );
}
