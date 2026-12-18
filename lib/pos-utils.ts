import type { DiscountType } from "./types";

/**
 * Menghitung nominal diskon dari subtotal.
 * - "percent": dibatasi 0–100%
 * - "nominal": dibatasi 0–subtotal agar total tidak pernah negatif
 */
export function calcDiscountAmount(
  base: number,
  type: DiscountType | undefined,
  value: number | undefined,
): number {
  const safeBase = Math.max(0, Number(base) || 0);
  const safeValue = Number(value) || 0;
  if (safeValue <= 0) return 0;
  if (type === "percent") {
    const pct = Math.min(100, Math.max(0, safeValue));
    return Math.round((safeBase * pct) / 100);
  }
  return Math.min(safeBase, Math.round(safeValue));
}

export interface PosTotals {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  totalAmount: number;
}

/** Rincian subtotal → diskon → PPN → total akhir untuk transaksi POS. */
export function calcPosTotals(
  subtotal: number,
  discountType: DiscountType | undefined,
  discountValue: number | undefined,
  taxEnabled: boolean | undefined,
  taxPercent: number | undefined,
): PosTotals {
  const safeSubtotal = Math.max(0, Math.round(Number(subtotal) || 0));
  const discountAmount = calcDiscountAmount(safeSubtotal, discountType, discountValue);
  const taxableAmount = Math.max(0, safeSubtotal - discountAmount);
  const taxRate = Math.max(0, Number(taxPercent) || 0);
  const taxAmount = taxEnabled ? Math.round((taxableAmount * taxRate) / 100) : 0;
  const totalAmount = taxableAmount + taxAmount;

  return {
    subtotal: safeSubtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    totalAmount,
  };
}

export type PosSaleStatus = "paid" | "void";

export interface PosSaleMeta {
  subtotal?: number;
  discount_type?: DiscountType | null;
  discount_value?: number | null;
  discount_amount?: number;
  tax_enabled?: boolean;
  tax_percent?: number;
  tax_amount?: number;
  status?: PosSaleStatus;
  void_reason?: string | null;
  voided_at?: string | null;
  voided_by?: string | null;
  user_notes?: string | null;
}

const POS_NOTE_MARKER = "__ecco_pos";

/**
 * Metadata tambahan (diskon, PPN, void) disimpan di kolom `notes` yang sudah
 * ada pada tabel `pos_sales` agar tidak membutuhkan perubahan skema Supabase.
 * Data lama yang notes-nya teks biasa tetap dibaca sebagai catatan biasa.
 */
export function encodeSaleNotes(meta: PosSaleMeta): string {
  return JSON.stringify({ [POS_NOTE_MARKER]: true, ...meta });
}

export function parseSaleNotes(notes: string | null | undefined): {
  meta: PosSaleMeta;
  userNotes: string | null;
} {
  if (!notes) return { meta: {}, userNotes: null };
  try {
    const parsed = JSON.parse(notes);
    if (parsed && typeof parsed === "object" && parsed[POS_NOTE_MARKER] === true) {
      const { [POS_NOTE_MARKER]: _marker, ...meta } = parsed as Record<string, unknown>;
      const safeMeta = meta as PosSaleMeta;
      return {
        meta: safeMeta,
        userNotes: safeMeta.user_notes ?? null,
      };
    }
  } catch {
    // Bukan JSON metadata POS: perlakukan sebagai catatan biasa.
  }
  return { meta: {}, userNotes: notes };
}

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** Mengunduh data sebagai file CSV (aman untuk Excel dengan BOM UTF-8). */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): void {
  if (typeof window === "undefined") return;
  const lines = [
    headers.map(csvCell).join(","),
    ...rows.map((row) => row.map(csvCell).join(",")),
  ];
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
