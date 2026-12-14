"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { formatIDR } from "@/lib/utils";
import {
  createCategory,
  createProduct,
  deleteProduct,
  getCategories,
  getProducts,
  updateProduct,
  updateProductStock,
} from "@/lib/supabase/service";
import type { CategoryRow, ProductWithInventory } from "@/lib/supabase/database.types";
import {
  AlertIcon,
  CheckIcon,
  EditIcon,
  FilterIcon,
  PackageIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  ShieldIcon,
  ThermometerIcon,
  TrashIcon,
} from "@/components/icons";
import { EmptyState, Modal, Spinner } from "@/components/ui";

export default function AdminProductsPage() {
  const { isAdmin, isStaff, refreshDbProducts } = useApp();
  const { toast } = useToast();

  const [products, setProducts] = useState<ProductWithInventory[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("semua");
  const [stockFilter, setStockFilter] = useState<"semua" | "tersedia" | "kritis" | "habis">("semua");

  // Modal: Tambah Produk
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [newProductName, setNewProductName] = useState("");
  const [newProductSlug, setNewProductSlug] = useState("");
  const [newProductCategory, setNewProductCategory] = useState("");
  const [newProductPrice, setNewProductPrice] = useState<number>(35000);
  const [newProductUnit, setNewProductUnit] = useState("pack");
  const [newProductTemp, setNewProductTemp] = useState("-18°C");
  const [newProductImage, setNewProductImage] = useState("");
  const [newProductStock, setNewProductStock] = useState<number>(20);
  const [newProductDesc, setNewProductDesc] = useState("");
  const [savingProduct, setSavingProduct] = useState(false);

  // Modal: Edit Produk
  const [editingProduct, setEditingProduct] = useState<ProductWithInventory | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editPrice, setEditPrice] = useState<number>(0);
  const [editUnit, setEditUnit] = useState("");
  const [editTemp, setEditTemp] = useState("-18°C");
  const [editImage, setEditImage] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal: Sesuaikan Stok
  const [stockModalProduct, setStockModalProduct] = useState<ProductWithInventory | null>(null);
  const [stockMode, setStockMode] = useState<"add" | "set">("add");
  const [stockAmount, setStockAmount] = useState<number>(10);
  const [savingStock, setSavingStock] = useState(false);

  // Modal: Tambah Kategori
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [savingCat, setSavingCat] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [prods, cats] = await Promise.all([
        getProducts(true),
        getCategories(),
      ]);
      setProducts(prods);
      setCategories(cats);
    } catch (err) {
      console.error(err);
      toast("Gagal memuat data produk & kategori", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Auto slug helper
  const slugify = (text: string) => {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  };

  const handleNameChange = (val: string) => {
    setNewProductName(val);
    setNewProductSlug(slugify(val));
  };

  const handleCatNameChange = (val: string) => {
    setCatName(val);
    setCatSlug(slugify(val));
  };

  // Submit Tambah Produk
  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProductName.trim()) {
      toast("Nama produk wajib diisi", "error");
      return;
    }
    if (newProductPrice <= 0) {
      toast("Harga produk harus lebih dari 0", "error");
      return;
    }

    setSavingProduct(true);
    try {
      const res = await createProduct({
        name: newProductName.trim(),
        slug: newProductSlug || slugify(newProductName),
        categoryId: newProductCategory || null,
        price: Number(newProductPrice),
        unit: newProductUnit.trim() || "pack",
        storageTemp: newProductTemp.trim() || "-18°C",
        imageUrl:
          newProductImage.trim() ||
          "https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?auto=format&fit=crop&w=600&q=80",
        initialStock: Math.max(0, Number(newProductStock)),
        description: newProductDesc.trim(),
      });

      if (!res.ok) {
        toast(res.error || "Gagal menambah produk", "error");
      } else {
        toast(`Produk '${newProductName}' berhasil ditambahkan ke inventaris.`, "success");
        setShowAddProductModal(false);
        // Reset form
        setNewProductName("");
        setNewProductSlug("");
        setNewProductCategory("");
        setNewProductPrice(35000);
        setNewProductUnit("pack");
        setNewProductTemp("-18°C");
        setNewProductImage("");
        setNewProductStock(20);
        setNewProductDesc("");
        // Reload
        await loadData();
        await refreshDbProducts();
      }
    } catch (err: any) {
      toast(err.message || "Terjadi kesalahan", "error");
    } finally {
      setSavingProduct(false);
    }
  };

  // Submit Edit Produk
  const openEditModal = (p: ProductWithInventory) => {
    setEditingProduct(p);
    setEditName(p.name);
    setEditCategory(p.category_id || "");
    setEditPrice(p.price);
    setEditUnit(p.unit);
    setEditTemp(p.storage_temp || "-18°C");
    setEditImage(p.image_url || "");
    setEditDesc(p.description || "");
  };

  const handleUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    setSavingEdit(true);
    try {
      const res = await updateProduct(editingProduct.id, {
        name: editName.trim(),
        categoryId: editCategory || null,
        price: Number(editPrice),
        unit: editUnit.trim() || "pack",
        storageTemp: editTemp.trim() || "-18°C",
        imageUrl: editImage.trim(),
        description: editDesc.trim(),
      });

      if (!res.ok) {
        toast(res.error || "Gagal memperbarui produk", "error");
      } else {
        toast("Data produk berhasil diperbarui", "success");
        setEditingProduct(null);
        await loadData();
        await refreshDbProducts();
      }
    } catch (err: any) {
      toast(err.message || "Terjadi kesalahan", "error");
    } finally {
      setSavingEdit(false);
    }
  };

  // Submit Sesuaikan Stok
  const openStockModal = (p: ProductWithInventory) => {
    setStockModalProduct(p);
    setStockMode("add");
    setStockAmount(10);
  };

  const handleSaveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockModalProduct) return;

    const currentQty = stockModalProduct.stock;
    const newQty =
      stockMode === "add" ? currentQty + Number(stockAmount) : Math.max(0, Number(stockAmount));

    if (newQty < 0) {
      toast("Stok tidak boleh bernilai negatif", "error");
      return;
    }

    setSavingStock(true);
    try {
      const res = await updateProductStock(stockModalProduct.id, newQty);
      if (!res.ok) {
        toast(res.error || "Gagal memperbarui stok", "error");
      } else {
        toast(
          `Stok '${stockModalProduct.name}' berhasil diperbarui menjadi ${newQty} ${stockModalProduct.unit}.`,
          "success",
        );
        setStockModalProduct(null);
        await loadData();
        await refreshDbProducts();
      }
    } catch (err: any) {
      toast(err.message || "Terjadi kesalahan", "error");
    } finally {
      setSavingStock(false);
    }
  };

  // Toggle Aktif / Hapus Produk
  const handleToggleActive = async (p: ProductWithInventory) => {
    const nextState = !p.is_active;
    const confirmMsg = nextState
      ? `Aktifkan kembali produk '${p.name}' di katalog?`
      : `Nonaktifkan produk '${p.name}' dari katalog pembeli?`;

    if (!confirm(confirmMsg)) return;

    try {
      const res = await updateProduct(p.id, { isActive: nextState });
      if (res.ok) {
        toast(`Status produk berhasil diubah menjadi ${nextState ? "Aktif" : "Nonaktif"}.`, "success");
        await loadData();
        await refreshDbProducts();
      } else {
        toast(res.error || "Gagal mengubah status produk", "error");
      }
    } catch (err: any) {
      toast(err.message || "Terjadi kesalahan", "error");
    }
  };

  // Submit Tambah Kategori
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      toast("Nama kategori wajib diisi", "error");
      return;
    }

    setSavingCat(true);
    try {
      const res = await createCategory({
        name: catName.trim(),
        slug: catSlug || slugify(catName),
        description: catDesc.trim(),
      });

      if (res.error) {
        toast(res.error, "error");
      } else {
        toast(`Kategori '${catName}' berhasil ditambahkan.`, "success");
        setShowCategoryModal(false);
        setCatName("");
        setCatSlug("");
        setCatDesc("");
        const updatedCats = await getCategories();
        setCategories(updatedCats);
      }
    } catch (err: any) {
      toast(err.message || "Terjadi kesalahan", "error");
    } finally {
      setSavingCat(false);
    }
  };

  // Filtering
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      // Search
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchDesc = p.description?.toLowerCase().includes(q);
        const matchCat = p.category?.name.toLowerCase().includes(q);
        if (!matchName && !matchDesc && !matchCat) return false;
      }
      // Category
      if (selectedCategory !== "semua") {
        if (p.category_id !== selectedCategory) return false;
      }
      // Stock
      if (stockFilter === "tersedia") {
        if (p.stock <= 0) return false;
      } else if (stockFilter === "kritis") {
        if (p.stock > 5 || p.stock <= 0) return false;
      } else if (stockFilter === "habis") {
        if (p.stock > 0) return false;
      }
      return true;
    });
  }, [products, search, selectedCategory, stockFilter]);

  // Statistics
  const totalProducts = products.length;
  const activeProducts = products.filter((p) => p.is_active).length;
  const totalStock = products.reduce((acc, p) => acc + (p.stock || 0), 0);
  const lowStockCount = products.filter((p) => p.stock > 0 && p.stock <= 5).length;
  const outOfStockCount = products.filter((p) => p.stock <= 0).length;

  if (!isAdmin && !isStaff) {
    return (
      <AppShell title="Akses Terbatas" subtitle="Hanya staf atau admin yang dapat mengelola produk & inventaris.">
        <EmptyState
          icon={<ShieldIcon size={36} />}
          title="Akses Ditolak"
          description="Anda tidak memiliki wewenang untuk membuka modul pengelolaan produk admin."
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Manajemen Produk & Stok Cold Storage"
      subtitle="Kelola katalog produk frozen food, rantai pendingin (-18°C), dan inventaris stok online/POS."
      actions={
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button
            type="button"
            className="button button-outline"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshIcon size={16} />
            <span>Segarkan</span>
          </button>
          <button
            type="button"
            className="button button-outline"
            onClick={() => setShowCategoryModal(true)}
          >
            <PackageIcon size={16} />
            <span>+ Kategori Baru</span>
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => setShowAddProductModal(true)}
          >
            <PlusIcon size={16} />
            <span>+ Tambah Produk</span>
          </button>
        </div>
      }
    >
      {/* Metric Cards */}
      <div className="stats-grid" style={{ marginBottom: "1.5rem" }}>
        <div className="stat-card">
          <div className="stat-label">Total Varian Produk</div>
          <div className="stat-value">{totalProducts}</div>
          <div className="stat-meta">{activeProducts} aktif di katalog</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Unit Stok Cold Storage</div>
          <div className="stat-value" style={{ color: "var(--accent)" }}>
            {totalStock.toLocaleString("id-ID")}
          </div>
          <div className="stat-meta">Tersimpan suhu standar (-18°C)</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Stok Kritis (≤ 5 unit)</div>
          <div
            className="stat-value"
            style={{ color: lowStockCount > 0 ? "var(--warning)" : "var(--text-muted)" }}
          >
            {lowStockCount}
          </div>
          <div className="stat-meta">Perlu restock segera</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Stok Habis (0 unit)</div>
          <div
            className="stat-value"
            style={{ color: outOfStockCount > 0 ? "var(--danger)" : "var(--text-muted)" }}
          >
            {outOfStockCount}
          </div>
          <div className="stat-meta">Otomatis tidak bisa dipesan</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="card" style={{ marginBottom: "1.5rem", padding: "1rem" }}>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ flex: "1 1 240px", position: "relative" }}>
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
              placeholder="Cari nama produk, SKU, atau kategori..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ minWidth: "180px" }}>
            <select
              className="select"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={{ width: "100%" }}
            >
              <option value="semua">Semua Kategori ({categories.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div style={{ minWidth: "160px" }}>
            <select
              className="select"
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as any)}
              style={{ width: "100%" }}
            >
              <option value="semua">Semua Stok</option>
              <option value="tersedia">Stok Tersedia (&gt; 0)</option>
              <option value="kritis">Stok Kritis (≤ 5)</option>
              <option value="habis">Stok Habis (0)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Products Table */}
      <div className="card" style={{ overflow: "hidden" }}>
        {loading ? (
          <div style={{ padding: "3rem", textAlign: "center" }}>
            <Spinner />
            <p style={{ marginTop: "0.75rem", color: "var(--text-muted)" }}>
              Memuat katalog produk dan inventaris...
            </p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <EmptyState
            icon={<PackageIcon size={40} />}
            title="Tidak Ada Produk"
            description={
              search || selectedCategory !== "semua" || stockFilter !== "semua"
                ? "Tidak ada produk yang cocok dengan kriteria filter Anda."
                : "Belum ada produk yang tersimpan di database. Silakan klik '+ Tambah Produk' untuk menambahkan produk frozen food pertama Anda."
            }
            action={
              <button
                type="button"
                className="button button-primary"
                onClick={() => setShowAddProductModal(true)}
              >
                <PlusIcon size={16} />
                <span>Tambah Produk Sekarang</span>
              </button>
            }
          />
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="table" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={{ width: "64px", textAlign: "center" }}>Foto</th>
                  <th>Produk & Kategori</th>
                  <th>Suhu Simpan</th>
                  <th>Harga Satuan</th>
                  <th>Stok Tersedia</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((p) => {
                  const isOutOfStock = p.stock <= 0;
                  const isLowStock = p.stock > 0 && p.stock <= 5;

                  return (
                    <tr key={p.id} style={{ opacity: p.is_active ? 1 : 0.6 }}>
                      {/* Image Thumbnail */}
                      <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                        <div
                          style={{
                            width: "48px",
                            height: "48px",
                            borderRadius: "8px",
                            overflow: "hidden",
                            backgroundColor: "var(--bg-subtle)",
                            position: "relative",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            border: "1px solid var(--border)",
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
                            <PackageIcon size={20} style={{ color: "var(--text-muted)" }} />
                          )}
                        </div>
                      </td>

                      {/* Product Name & Category */}
                      <td>
                        <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                          {p.name}
                        </div>
                        <div
                          style={{
                            fontSize: "0.8rem",
                            color: "var(--text-muted)",
                            display: "flex",
                            gap: "0.5rem",
                            alignItems: "center",
                            marginTop: "0.2rem",
                          }}
                        >
                          <span
                            style={{
                              background: "var(--bg-subtle)",
                              padding: "0.15rem 0.5rem",
                              borderRadius: "4px",
                            }}
                          >
                            {p.category?.name || "Tanpa Kategori"}
                          </span>
                          <span>•</span>
                          <span>SKU: {p.slug}</span>
                        </div>
                      </td>

                      {/* Storage Temp */}
                      <td>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.3rem",
                            fontSize: "0.8rem",
                            padding: "0.2rem 0.5rem",
                            borderRadius: "6px",
                            backgroundColor: "rgba(14, 165, 233, 0.1)",
                            color: "#0284c7",
                            fontWeight: 500,
                          }}
                        >
                          <ThermometerIcon size={14} />
                          {p.storage_temp || "-18°C"}
                        </span>
                      </td>

                      {/* Price */}
                      <td>
                        <div style={{ fontWeight: 600, color: "var(--accent)" }}>
                          {formatIDR(p.price)}
                        </div>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                          per {p.unit}
                        </div>
                      </td>

                      {/* Stock Quantity & Badge */}
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                          <span
                            style={{
                              fontWeight: 700,
                              fontSize: "1.05rem",
                              color: isOutOfStock
                                ? "var(--danger)"
                                : isLowStock
                                ? "var(--warning)"
                                : "var(--text-primary)",
                            }}
                          >
                            {p.stock}
                          </span>
                          <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                            {p.unit}
                          </span>
                        </div>
                        {isOutOfStock ? (
                          <span className="badge badge-danger" style={{ marginTop: "0.25rem" }}>
                            Habis
                          </span>
                        ) : isLowStock ? (
                          <span className="badge badge-warning" style={{ marginTop: "0.25rem" }}>
                            Stok Kritis
                          </span>
                        ) : (
                          <span className="badge badge-aktif" style={{ marginTop: "0.25rem" }}>
                            Aman
                          </span>
                        )}
                      </td>

                      {/* Active Status */}
                      <td>
                        <button
                          type="button"
                          className={`badge ${p.is_active ? "badge-aktif" : "badge-inaktif"}`}
                          onClick={() => handleToggleActive(p)}
                          title="Klik untuk ubah status aktif/nonaktif"
                          style={{ cursor: "pointer", border: "none" }}
                        >
                          {p.is_active ? "Aktif" : "Nonaktif"}
                        </button>
                      </td>

                      {/* Action buttons */}
                      <td style={{ textAlign: "right" }}>
                        <div
                          style={{
                            display: "inline-flex",
                            gap: "0.4rem",
                            alignItems: "center",
                          }}
                        >
                          <button
                            type="button"
                            className="button button-outline"
                            style={{ padding: "0.35rem 0.65rem", fontSize: "0.8rem" }}
                            onClick={() => openStockModal(p)}
                            title="Sesuaikan atau tambah stok"
                          >
                            Stok
                          </button>
                          <button
                            type="button"
                            className="button button-outline"
                            style={{ padding: "0.35rem 0.65rem", fontSize: "0.8rem" }}
                            onClick={() => openEditModal(p)}
                            title="Edit data produk"
                          >
                            <EditIcon size={14} />
                          </button>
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

      {/* MODAL: TAMBAH PRODUK BARU */}
      <Modal
        open={showAddProductModal}
        onClose={() => !savingProduct && setShowAddProductModal(false)}
        title="Tambah Produk Frozen Food Baru"
        description="Masukkan informasi detail produk, suhu penyimpanan cold chain, dan stok awal."
        size="lg"
      >
        <form onSubmit={handleCreateProduct}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
            <div className="form-group" style={{ gridColumn: "span 2" }}>
              <label className="form-label">
                Nama Produk <span style={{ color: "var(--danger)" }}>*</span>
              </label>
              <input
                type="text"
                className="input"
                required
                placeholder="Contoh: Daging Sapi Slice Sukiyaki 500gr"
                value={newProductName}
                onChange={(e) => handleNameChange(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">SKU / Slug Identifier</label>
              <input
                type="text"
                className="input"
                placeholder="daging-sapi-slice-500g"
                value={newProductSlug}
                onChange={(e) => setNewProductSlug(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Kategori</label>
              <select
                className="select"
                value={newProductCategory}
                onChange={(e) => setNewProductCategory(e.target.value)}
              >
                <option value="">Pilih Kategori Produk...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">
                Harga Jual (Rp) <span style={{ color: "var(--danger)" }}>*</span>
              </label>
              <input
                type="number"
                className="input"
                required
                min={100}
                step={500}
                value={newProductPrice}
                onChange={(e) => setNewProductPrice(Number(e.target.value))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                Satuan Kemasan <span style={{ color: "var(--danger)" }}>*</span>
              </label>
              <input
                type="text"
                className="input"
                required
                placeholder="pack, 500gr, 1kg, box, pcs, ekor"
                value={newProductUnit}
                onChange={(e) => setNewProductUnit(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Suhu Penyimpanan Cold Chain</label>
              <input
                type="text"
                className="input"
                placeholder="-18°C s/d -20°C"
                value={newProductTemp}
                onChange={(e) => setNewProductTemp(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                Stok Awal Inventaris <span style={{ color: "var(--danger)" }}>*</span>
              </label>
              <input
                type="number"
                className="input"
                required
                min={0}
                value={newProductStock}
                onChange={(e) => setNewProductStock(Number(e.target.value))}
              />
            </div>

            <div className="form-group" style={{ gridColumn: "span 2" }}>
              <label className="form-label">URL Foto Produk</label>
              <input
                type="url"
                className="input"
                placeholder="https://images.unsplash.com/... atau URL gambar produk"
                value={newProductImage}
                onChange={(e) => setNewProductImage(e.target.value)}
              />
              <small style={{ color: "var(--text-muted)", fontSize: "0.75rem", marginTop: "0.25rem" }}>
                Jika dikosongkan, akan otomatis menggunakan foto placeholder standar frozen food.
              </small>
            </div>

            <div className="form-group" style={{ gridColumn: "span 2" }}>
              <label className="form-label">Deskripsi & Catatan Penyimpanan</label>
              <textarea
                className="input"
                rows={3}
                placeholder="Deskripsi produk, saran penyajian, spesifikasi pembekuan..."
                value={newProductDesc}
                onChange={(e) => setNewProductDesc(e.target.value)}
              />
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "0.75rem",
              marginTop: "1.5rem",
            }}
          >
            <button
              type="button"
              className="button button-outline"
              disabled={savingProduct}
              onClick={() => setShowAddProductModal(false)}
            >
              Batal
            </button>
            <button
              type="submit"
              className="button button-primary"
              disabled={savingProduct}
            >
              {savingProduct ? (
                <>
                  <Spinner /> Menyimpan...
                </>
              ) : (
                <>
                  <CheckIcon size={16} /> Simpan Produk
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: EDIT PRODUK */}
      <Modal
        open={!!editingProduct}
        onClose={() => !savingEdit && setEditingProduct(null)}
        title="Edit Data Produk"
        description="Perbarui informasi katalog produk frozen food."
        size="lg"
      >
        <form onSubmit={handleUpdateProduct}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
            <div className="form-group" style={{ gridColumn: "span 2" }}>
              <label className="form-label">Nama Produk</label>
              <input
                type="text"
                className="input"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Kategori</label>
              <select
                className="select"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
              >
                <option value="">Pilih Kategori...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Harga Satuan (Rp)</label>
              <input
                type="number"
                className="input"
                required
                min={100}
                value={editPrice}
                onChange={(e) => setEditPrice(Number(e.target.value))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Satuan</label>
              <input
                type="text"
                className="input"
                required
                value={editUnit}
                onChange={(e) => setEditUnit(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Suhu Penyimpanan</label>
              <input
                type="text"
                className="input"
                value={editTemp}
                onChange={(e) => setEditTemp(e.target.value)}
              />
            </div>

            <div className="form-group" style={{ gridColumn: "span 2" }}>
              <label className="form-label">URL Foto Produk</label>
              <input
                type="url"
                className="input"
                value={editImage}
                onChange={(e) => setEditImage(e.target.value)}
              />
            </div>

            <div className="form-group" style={{ gridColumn: "span 2" }}>
              <label className="form-label">Deskripsi</label>
              <textarea
                className="input"
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
              />
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "0.75rem",
              marginTop: "1.5rem",
            }}
          >
            <button
              type="button"
              className="button button-outline"
              disabled={savingEdit}
              onClick={() => setEditingProduct(null)}
            >
              Batal
            </button>
            <button
              type="submit"
              className="button button-primary"
              disabled={savingEdit}
            >
              {savingEdit ? (
                <>
                  <Spinner /> Menyimpan...
                </>
              ) : (
                <>
                  <CheckIcon size={16} /> Simpan Perubahan
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: SESUAIKAN STOK */}
      <Modal
        open={!!stockModalProduct}
        onClose={() => !savingStock && setStockModalProduct(null)}
        title="Sesuaikan Stok Inventaris"
        description={`Produk: ${stockModalProduct?.name}`}
      >
        {stockModalProduct && (
          <form onSubmit={handleSaveStock}>
            <div
              style={{
                backgroundColor: "var(--bg-subtle)",
                padding: "1rem",
                borderRadius: "8px",
                marginBottom: "1rem",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.5rem" }}>
                <span style={{ color: "var(--text-muted)" }}>Stok Saat Ini:</span>
                <span style={{ fontWeight: 700 }}>
                  {stockModalProduct.stock} {stockModalProduct.unit}
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--text-muted)" }}>Kondisi Suhu:</span>
                <span style={{ color: "#0284c7", fontWeight: 500 }}>
                  {stockModalProduct.storage_temp || "-18°C Cold Storage"}
                </span>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Metode Penyesuaian</label>
              <div style={{ display: "flex", gap: "1rem", marginTop: "0.25rem" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="stockMode"
                    checked={stockMode === "add"}
                    onChange={() => setStockMode("add")}
                  />
                  <span>Tambah Stok Masuk (+)</span>
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="stockMode"
                    checked={stockMode === "set"}
                    onChange={() => setStockMode("set")}
                  />
                  <span>Opname / Set Total Baru (=)</span>
                </label>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">
                {stockMode === "add" ? "Jumlah Unit yang Ditambahkan" : "Total Stok Baru"}
              </label>
              <input
                type="number"
                className="input"
                required
                min={stockMode === "add" ? 1 : 0}
                value={stockAmount}
                onChange={(e) => setStockAmount(Number(e.target.value))}
              />
            </div>

            {/* Preview kalkulasi */}
            <div
              style={{
                borderLeft: "3px solid var(--accent)",
                padding: "0.5rem 0.75rem",
                backgroundColor: "rgba(37, 99, 235, 0.05)",
                fontSize: "0.85rem",
                marginBottom: "1.25rem",
              }}
            >
              Stok setelah penyesuaian:{" "}
              <strong>
                {stockMode === "add"
                  ? stockModalProduct.stock + Number(stockAmount)
                  : Number(stockAmount)}{" "}
                {stockModalProduct.unit}
              </strong>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
              <button
                type="button"
                className="button button-outline"
                disabled={savingStock}
                onClick={() => setStockModalProduct(null)}
              >
                Batal
              </button>
              <button
                type="submit"
                className="button button-primary"
                disabled={savingStock}
              >
                {savingStock ? (
                  <>
                    <Spinner /> Memperbarui...
                  </>
                ) : (
                  <>
                    <CheckIcon size={16} /> Simpan Stok
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL: TAMBAH KATEGORI */}
      <Modal
        open={showCategoryModal}
        onClose={() => !savingCat && setShowCategoryModal(false)}
        title="Tambah Kategori Produk"
        description="Kelompokkan produk frozen food (contoh: Daging Sapi, Unggas, Olahan, Seafood)."
      >
        <form onSubmit={handleCreateCategory}>
          <div className="form-group">
            <label className="form-label">
              Nama Kategori <span style={{ color: "var(--danger)" }}>*</span>
            </label>
            <input
              type="text"
              className="input"
              required
              placeholder="Contoh: Daging Sapi & Olahan"
              value={catName}
              onChange={(e) => handleCatNameChange(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Slug Identifier</label>
            <input
              type="text"
              className="input"
              placeholder="daging-sapi-olahan"
              value={catSlug}
              onChange={(e) => setCatSlug(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Deskripsi Singkat</label>
            <textarea
              className="input"
              rows={2}
              placeholder="Kategori aneka potongan daging sapi beku higienis..."
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginTop: "1rem" }}>
            <button
              type="button"
              className="button button-outline"
              disabled={savingCat}
              onClick={() => setShowCategoryModal(false)}
            >
              Batal
            </button>
            <button
              type="submit"
              className="button button-primary"
              disabled={savingCat}
            >
              {savingCat ? (
                <>
                  <Spinner /> Menyimpan...
                </>
              ) : (
                <>
                  <CheckIcon size={16} /> Buat Kategori
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
