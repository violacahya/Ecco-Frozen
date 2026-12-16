"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Modal } from "./ui";
import { useApp } from "@/lib/app-context";
import { formatIDR } from "@/lib/utils";
import { AlertIcon, CheckCircleIcon } from "./icons";

const EMPTY = {
  productId: "",
  quantity: "",
  notes: "",
};

type FormState = typeof EMPTY;
type Errors = Partial<Record<keyof FormState | "form", string>>;

export function OrderFormModal({
  open,
  customerId,
  initialProductId,
  onClose,
  onSaved,
}: {
  open: boolean;
  customerId: string;
  initialProductId?: string | null;
  onClose: () => void;
  onSaved: (product: string) => void;
}) {
  const { addOrder, products, resolvePrice } = useApp();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});

  /**
   * Pilihan produk ditarik langsung dari katalog Inventaris, sehingga produk
   * baru yang ditambahkan admin langsung bisa dipesan mitra tanpa ubah kode.
   * Produk yang stoknya habis tetap tampil (ditandai) agar mitra tahu.
   */
  const productOptions = useMemo(
    () => products.map((product) => ({ id: product.id, name: product.name })),
    [products],
  );

  /**
   * Reset form setiap kali modal dibuka. Sengaja hanya bergantung pada `open`
   * agar perubahan stok dari transaksi lain tidak menghapus isian yang sedang
   * diketik pelanggan.
   */
  useEffect(() => {
    if (!open) return;
    const preferred = initialProductId
      ? productOptions.find((product) => product.id === initialProductId)?.id
      : undefined;
    const firstAvailable = products.find((product) => product.stock > 0)?.id;
    setForm({
      ...EMPTY,
      productId: preferred ?? firstAvailable ?? productOptions[0]?.id ?? "",
    });
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialProductId]);

  const selected = useMemo(
    () => products.find((product) => product.id === form.productId) ?? null,
    [products, form.productId],
  );

  const availableStock = selected?.stock ?? 0;
  const unit = selected?.unit ?? "unit";
  const price = selected ? resolvePrice(selected, customerId) : 0;
  const quantity = Number(form.quantity || 0);
  const belowMin = selected !== null && quantity > 0 && quantity < selected.minOrder;
  const overStock = quantity > availableStock;
  const outOfStock = Boolean(selected) && availableStock <= 0;
  const emptyCatalog = productOptions.length === 0;

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next: Errors = {};

    if (!form.productId || !selected) {
      next.productId = "Pilih produk yang ingin dipesan.";
    }
    if (!form.quantity.trim() || Number.isNaN(quantity)) {
      next.quantity = "Jumlah pesanan wajib diisi.";
    } else if (quantity <= 0) {
      next.quantity = "Jumlah pesanan harus lebih dari 0.";
    } else if (selected && quantity < selected.minOrder) {
      next.quantity = `Minimal order ${selected.minOrder} ${unit}.`;
    } else if (selected && quantity > availableStock) {
      next.quantity = `Stok tidak cukup. Sisa stok ${availableStock} ${unit}.`;
    }

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    if (!selected) return;
    const result = addOrder(customerId, {
      product: selected.name,
      quantity,
      notes: form.notes.trim(),
      items: [
        {
          productId: selected.id,
          productName: selected.name,
          unit: selected.unit,
          qty: quantity,
          price,
        },
      ],
      totalAmount: price * quantity,
    });

    if (!result.ok) {
      setErrors({ form: result.error ?? "Pesanan tidak dapat disimpan." });
      return;
    }

    onSaved(selected.name);
  };

  return (
    <Modal
      open={open}
      title="Ajukan Pesanan Baru"
      description="Pesanan akan diteruskan ke tim penjualan Ecco Frozen Food dan langsung mengurangi stok tersedia."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Batal
          </button>
          <button
            type="submit"
            form="order-form"
            className="btn btn-primary"
            disabled={
              emptyCatalog ||
              !selected ||
              outOfStock ||
              quantity <= 0 ||
              belowMin ||
              overStock
            }
          >
            Kirim Pesanan
          </button>
        </>
      }
    >
      <form id="order-form" className="form-grid" onSubmit={handleSubmit} noValidate>
        <div className="field field-full">
          <label htmlFor="of-product">Produk *</label>
          <select
            id="of-product"
            value={form.productId}
            onChange={(event) => {
              setField("productId", event.target.value);
            }}
            className={errors.productId ? "input-error" : ""}
            disabled={emptyCatalog}
          >
            {emptyCatalog ? (
              <option value="">Belum ada produk di katalog</option>
            ) : (
              productOptions.map((product) => {
                const item = products.find((p) => p.id === product.id);
                const stock = item?.stock ?? 0;
                return (
                  <option key={product.id} value={product.id}>
                    {product.name} — {stock > 0 ? `stok ${stock} ${item?.unit ?? ""}` : "habis"}
                  </option>
                );
              })
            )}
          </select>
          {errors.productId ? (
            <span className="field-error">{errors.productId}</span>
          ) : emptyCatalog ? (
            <span className="field-hint">
              Tambahkan produk lebih dulu di menu Inventaris &amp; Stok.
            </span>
          ) : (
            <span className="field-hint">
              Pilihan produk mengikuti katalog Inventaris &amp; Stok.
            </span>
          )}
        </div>

        {selected && (
          <div className="field field-full">
            <div
              className={`stock-note ${outOfStock ? "stock-note-out" : ""}`}
              role="status"
            >
              <span className="stock-note-icon" aria-hidden="true">
                {outOfStock ? <AlertIcon size={16} /> : <CheckCircleIcon size={16} />}
              </span>
              <div>
                <strong>
                  {outOfStock
                    ? "Stok habis"
                    : `Sisa stok: ${availableStock} ${unit}`}
                </strong>
                <small>
                  {outOfStock
                    ? "Produk ini sedang tidak tersedia. Pilih produk lain atau tunggu restock."
                    : `Harga ${formatIDR(price)} / ${unit} · minimal order ${selected.minOrder} ${unit}`}
                </small>
              </div>
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="of-quantity">Jumlah ({unit}) *</label>
          <input
            id="of-quantity"
            type="text"
            inputMode="numeric"
            placeholder={selected ? `Maksimal ${availableStock}` : "Contoh: 10"}
            value={form.quantity}
            onChange={(event) => setField("quantity", event.target.value.replace(/[^\d]/g, ""))}
            className={errors.quantity || overStock ? "input-error" : ""}
            disabled={!selected || outOfStock}
          />
          {errors.quantity ? (
            <span className="field-error">{errors.quantity}</span>
          ) : overStock ? (
            <span className="field-error">
              Melebihi stok tersedia ({availableStock} {unit}).
            </span>
          ) : (
            <span className="field-hint">
              {selected
                ? `Masukkan jumlah dalam ${unit}, tidak boleh melebihi sisa stok.`
                : "Pilih produk terlebih dahulu."}
            </span>
          )}
        </div>

        <div className="field">
          <label>Perkiraan Total</label>
          <div className="order-total-preview">
            {quantity > 0 && selected ? formatIDR(price * quantity) : "—"}
          </div>
          <span className="field-hint">
            {selected ? `Harga efektif ${formatIDR(price)} / ${unit}` : "Harga mengikuti katalog."}
          </span>
        </div>

        <div className="field field-full">
          <label htmlFor="of-notes">Catatan</label>
          <textarea
            id="of-notes"
            rows={3}
            placeholder="Alamat pengiriman, jadwal, atau kebutuhan khusus…"
            value={form.notes}
            onChange={(event) => setField("notes", event.target.value)}
          />
        </div>

        {errors.form && (
          <p className="field-error field-full" role="alert">
            {errors.form}
          </p>
        )}
      </form>
    </Modal>
  );
}
