import type { DiscountType, StoreSettings } from "./types";

export function calcDiscountAmount(
  base: number,
  type: DiscountType | undefined,
  value: number | undefined,
): number {
  const safeBase = Math.max(0, base);
  const safeValue = Number(value) || 0;
  if (safeValue <= 0) return 0;
  if (type === "percent") {
    const pct = Math.min(100, Math.max(0, safeValue));
    return Math.round((safeBase * pct) / 100);
  }
  return Math.min(safeBase, Math.round(safeValue));
}

export interface PosTotalsLine {
  price: number;
  quantity: number;
  discountType?: DiscountType;
  discountValue?: number;
}

export interface PosTotals {
  subtotal: number;
  itemDiscountTotal: number;
  transactionDiscount: number;
  discountTotal: number;
  taxableAmount: number;
  taxAmount: number;
  totalAmount: number;
}

export function calcPosTotals(
  lines: PosTotalsLine[],
  transactionDiscountType?: DiscountType,
  transactionDiscountValue?: number,
  taxEnabled?: boolean,
  taxPercent?: number,
): PosTotals {
  let subtotal = 0;
  let itemDiscountTotal = 0;

  for (const line of lines) {
    const lineSubtotal = Math.max(0, line.price) * Math.max(0, line.quantity);
    subtotal += lineSubtotal;
    itemDiscountTotal += calcDiscountAmount(
      lineSubtotal,
      line.discountType,
      line.discountValue,
    );
  }

  const afterItemDiscount = Math.max(0, subtotal - itemDiscountTotal);
  const transactionDiscount = calcDiscountAmount(
    afterItemDiscount,
    transactionDiscountType,
    transactionDiscountValue,
  );
  const discountTotal = itemDiscountTotal + transactionDiscount;
  const taxableAmount = Math.max(0, subtotal - discountTotal);
  const taxAmount = taxEnabled
    ? Math.round((taxableAmount * Math.max(0, Number(taxPercent) || 0)) / 100)
    : 0;
  const totalAmount = taxableAmount + taxAmount;

  return {
    subtotal,
    itemDiscountTotal,
    transactionDiscount,
    discountTotal,
    taxableAmount,
    taxAmount,
    totalAmount,
  };
}

export type ExpiryStatus = "none" | "safe" | "warning" | "expired";

export function getExpiryInfo(
  expiryDate: string | null | undefined,
  warningDays = 30,
): { status: ExpiryStatus; daysLeft: number | null; label: string } {
  if (!expiryDate) return { status: "none", daysLeft: null, label: "-" };
  const target = new Date(`${expiryDate}T23:59:59`);
  if (Number.isNaN(target.getTime())) {
    return { status: "none", daysLeft: null, label: "-" };
  }
  const today = new Date();
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();
  const daysLeft = Math.ceil((target.getTime() - startOfToday) / 86_400_000);
  if (daysLeft < 0) {
    return {
      status: "expired",
      daysLeft,
      label: `Kedaluwarsa ${Math.abs(daysLeft)} hari lalu`,
    };
  }
  if (daysLeft <= warningDays) {
    return {
      status: "warning",
      daysLeft,
      label: daysLeft === 0 ? "Kedaluwarsa hari ini" : `Sisa ${daysLeft} hari`,
    };
  }
  return { status: "safe", daysLeft, label: `Sisa ${daysLeft} hari` };
}

export function toWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): void {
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

export function formatReceiptText(
  sale: {
    sale_number: string;
    created_at: string;
    cashier_name: string;
    customer_name: string | null;
    payment_method: string;
    subtotal?: number;
    discount_amount?: number;
    tax_amount?: number;
    total_amount: number;
    amount_paid: number;
    change_amount: number;
    status?: string;
    items: Array<{
      product_name: string;
      quantity: number;
      price: number;
      subtotal: number;
      discount_amount?: number;
    }>;
  },
  settings: StoreSettings,
): string {
  const lines: string[] = [];
  lines.push(`*${settings.companyName}*`);
  if (settings.address) lines.push(settings.address);
  if (settings.city) lines.push(settings.city);
  if (settings.whatsapp) lines.push(`WA: ${settings.whatsapp}`);
  lines.push("");
  lines.push(`No. Trx : ${sale.sale_number}`);
  lines.push(`Waktu   : ${new Date(sale.created_at).toLocaleString("id-ID")}`);
  lines.push(`Kasir   : ${sale.cashier_name}`);
  lines.push(`Pelanggan: ${sale.customer_name || "Umum"}`);
  if (sale.status === "void") lines.push("STATUS  : DIBATALKAN / VOID");
  lines.push("");
  for (const item of sale.items) {
    const gross = item.price * item.quantity;
    const disc = item.discount_amount || 0;
    lines.push(`- ${item.product_name}`);
    lines.push(
      `  ${item.quantity} x Rp ${item.price.toLocaleString("id-ID")} = Rp ${gross.toLocaleString("id-ID")}`,
    );
    if (disc > 0) {
      lines.push(`  Diskon: -Rp ${disc.toLocaleString("id-ID")}`);
    }
  }
  lines.push("");
  lines.push(`Subtotal: Rp ${(sale.subtotal ?? sale.total_amount).toLocaleString("id-ID")}`);
  if ((sale.discount_amount || 0) > 0) {
    lines.push(`Diskon  : -Rp ${(sale.discount_amount || 0).toLocaleString("id-ID")}`);
  }
  if ((sale.tax_amount || 0) > 0) {
    lines.push(`PPN     : Rp ${(sale.tax_amount || 0).toLocaleString("id-ID")}`);
  }
  lines.push(`TOTAL   : Rp ${sale.total_amount.toLocaleString("id-ID")}`);
  lines.push(`Bayar (${sale.payment_method.toUpperCase()}): Rp ${sale.amount_paid.toLocaleString("id-ID")}`);
  if (sale.payment_method === "tunai") {
    lines.push(`Kembali : Rp ${sale.change_amount.toLocaleString("id-ID")}`);
  }
  if (settings.bankName && settings.bankAccount) {
    lines.push("");
    lines.push(`Transfer: ${settings.bankName} ${settings.bankAccount} a.n. ${settings.bankHolder}`);
  }
  lines.push("");
  lines.push(settings.receiptFooter);
  return lines.join("\n");
}
