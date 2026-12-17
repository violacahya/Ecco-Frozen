export type Role = "admin" | "staff" | "customer";
export type CustomerStatus = "aktif" | "prospek" | "nonaktif";
export type CustomerSegment = "distributor" | "retail" | "horeca" | "industri";
export type OrderStatus = "baru" | "diproses" | "dikirim" | "selesai";

/* ---------- Katalog produk & kasir (POS) ---------- */

export type ProductCategory = "Seafood" | "Daging" | "Olahan" | "Sayur";
/** Satuan jual bebas, mis. "pack", "kg", "Pack 500g", atau "Karton 10 kg". */
export type ProductUnit = string;
export type PaymentMethod = "tunai" | "qris" | "transfer";

export interface FrozenProduct {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  unit: ProductUnit;
  price: number;
  minOrder: number;
  storageTemp: string;
  stock: number;
  badge: string;
  description: string;
}

/**
 * Pergerakan stok freezer: barang masuk dari supplier maupun barang keluar
 * karena penjualan/pesanan mitra. Dipakai untuk audit stok.
 */
export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  /** Jumlah selalu positif; arah ditentukan oleh `type`. */
  quantity: number;
  /** "masuk" = restock, "keluar" = penjualan/pesanan. Default lama dianggap masuk. */
  type?: "masuk" | "keluar";
  note: string;
  createdAt: string;
  createdBy: string;
  /**
   * Harga beli per unit saat restock (opsional). Hanya untuk catatan HPP,
   * tidak pernah mengubah harga jual katalog maupun harga khusus pelanggan.
   */
  unitCost?: number;
}

/**
 * Harga khusus (harga borong) satu produk untuk satu pelanggan.
 * Tidak ada baris = pelanggan memakai harga normal katalog.
 * Angka disimpan tetap, tanpa diskon/persen, sehingga perubahan harga
 * katalog tidak menggeser harga pelanggan ini.
 */
export interface CustomerPrice {
  id: string;
  customerId: string;
  productId: string;
  price: number;
  updatedAt: string;
}

/* ---------- Manajemen pemasok (SCM) ---------- */

/** Mitra pemasok frozen food beserta PIC dan kategori produk yang disuplai. */
export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  /** Nomor WhatsApp, boleh diawali 0, 62, atau +62. */
  phone: string;
  email?: string;
  address: string;
  suppliedCategories: ProductCategory[];
  notes?: string;
  createdAt: string;
}

/* ---------- Keuangan & arus kas ---------- */

export type ExpenseCategory =
  | "listrik_air"
  | "operasional"
  | "perlengkapan"
  | "gaji"
  | "lainnya";

/** Catatan pengeluaran operasional toko untuk laporan laba bersih. */
export interface ExpenseRecord {
  id: string;
  category: ExpenseCategory;
  amount: number;
  description: string;
  date: string;
  createdBy: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  unit: string;
  qty: number;
  price: number;
}

/**
 * Rincian produk dalam permintaan pasokan mitra (portal). `product` dan
 * `quantity` lama tetap disimpan agar data/pesanan lawas tidak rusak.
 */
export interface OrderLine {
  productId: string;
  productName: string;
  unit: string;
  qty: number;
  /** Harga efektif saat pesanan diajukan (harga khusus ?? harga normal). */
  price: number;
}

/**
 * Transaksi penjualan langsung (kasir). Terpisah dari `Order` yang dipakai
 * untuk permintaan pasokan B2B agar alur pesanan mitra tidak berubah.
 */
export interface CustomerOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  company: string;
  items: OrderItem[];
  totalAmount: number;
  status: OrderStatus;
  deliveryDate: string;
  deliveryAddress: string;
  notes: string;
  coldChainTemp: string;
  createdAt: string;
  updatedAt: string;
  paymentMethod?: PaymentMethod;
  cashPaid?: number;
  change?: number;
  cashierName?: string;
}

export interface PosCartLine {
  product: FrozenProduct;
  qty: number;
  /** Harga hasil resolve (harga khusus pelanggan ?? harga normal) saat masuk keranjang. */
  price: number;
}

export interface PosTransactionInput {
  customerId?: string;
  customerName?: string;
  items: OrderItem[];
  paymentMethod: PaymentMethod;
  cashPaid?: number;
  change?: number;
}

/** Kekurangan stok untuk satu produk yang diminta melebihi stok tersedia. */
export interface StockIssue {
  productId: string;
  productName: string;
  unit: string;
  requested: number;
  available: number;
}

/** Hasil operasi yang bisa gagal karena stok tidak cukup. */
export interface StockActionResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  issues?: StockIssue[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  title: string;
  /** Untuk peran customer: id data pelanggan yang terhubung dengan akun. */
  customerId?: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  city: string;
  segment: CustomerSegment;
  status: CustomerStatus;
  value: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Session {
  userId: string;
  loginAt: string;
}

export interface Order {
  id: string;
  customerId: string;
  product: string;
  quantity: number;
  notes: string;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  /**
   * Rincian multi-produk untuk pesanan baru. Pesanan lama yang belum punya
   * `items` tetap ditampilkan lewat `product` + `quantity`.
   */
  items?: OrderLine[];
  /** Perkiraan total harga efektif saat pesanan diajukan. */
  totalAmount?: number;
  /**
   * `dipotong` = stok produk sudah dikurangi saat pesanan dibuat. Pesanan lama
   * yang belum punya nilai ini tidak pernah memotong stok katalog.
   */
  stockStatus?: "dipotong";
}

export type CustomerInput = Omit<Customer, "id" | "createdAt" | "updatedAt">;
export type SupplierInput = Omit<Supplier, "id" | "createdAt">;
export type UserInput = Omit<User, "id" | "createdAt">;
export interface RegisterCustomerInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}
export type OrderInput = {
  product: string;
  quantity: number;
  notes: string;
  items?: OrderLine[];
  totalAmount?: number;
};
export type ProductInput = Omit<FrozenProduct, "id">;

export const STATUS_LABEL: Record<CustomerStatus, string> = {
  aktif: "Aktif",
  prospek: "Prospek",
  nonaktif: "Nonaktif",
};

export const SEGMENT_LABEL: Record<CustomerSegment, string> = {
  distributor: "Distributor",
  retail: "Retail",
  horeca: "HoReCa",
  industri: "Industri",
};

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  staff: "Staff",
  customer: "Pelanggan",
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  baru: "Pesanan Baru",
  diproses: "Diproses",
  dikirim: "Dikirim",
  selesai: "Selesai",
};

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  "Seafood",
  "Daging",
  "Olahan",
  "Sayur",
];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  tunai: "Tunai",
  qris: "QRIS",
  transfer: "Transfer Bank",
};

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  listrik_air: "Listrik & Air Freezer",
  operasional: "Operasional Toko",
  perlengkapan: "Perlengkapan & Kemasan",
  gaji: "Gaji Karyawan",
  lainnya: "Lain-lain",
};

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "listrik_air",
  "operasional",
  "perlengkapan",
  "gaji",
  "lainnya",
];
