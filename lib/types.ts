export type Role = "admin" | "staff" | "customer";
export type CustomerStatus = "aktif" | "prospek" | "nonaktif";
export type CustomerSegment = "distributor" | "retail" | "horeca" | "industri";

export type ProductCategory = "seafood" | "daging" | "olahan" | "sayur";
export type OrderStatus = "menunggu" | "diproses" | "dikirim" | "selesai" | "dibatalkan";
export type ActivityType = "follow_up" | "penawaran" | "pengiriman" | "catatan" | "dukungan";
export type TicketStatus = "terbuka" | "diproses" | "selesai";
export type TicketCategory = "pengiriman" | "sampel" | "tagihan" | "produk";

export interface User {
  id: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  title: string;
  phone?: string;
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
  address?: string;
  segment: CustomerSegment;
  status: CustomerStatus;
  value: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface FrozenProduct {
  id: string;
  sku: string;
  barcode?: string;
  name: string;
  category: ProductCategory;
  categoryId?: string;
  unit: string;
  price: number;
  costPrice?: number;
  minOrder: number;
  storageTemp: string;
  stock: number;
  minStockAlert?: number;
  badge?: string;
  description: string;
  expiryDate?: string;
  batchNumber?: string;
  isActive?: boolean;
}

export interface OrderItem {
  productId: string;
  productName: string;
  unit: string;
  qty: number;
  price: number;
}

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
  /** Kompatibilitas portal pesanan lama */
  product?: string;
  quantity: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerActivity {
  id: string;
  customerId: string;
  type: ActivityType;
  title: string;
  description: string;
  authorName: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  customerId: string;
  customerName: string;
  company: string;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  message: string;
  reply?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Session {
  userId: string;
  loginAt: string;
}

export type CustomerInput = Omit<Customer, "id" | "createdAt" | "updatedAt">;
export type UserInput = Omit<User, "id" | "createdAt">;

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

export const CATEGORY_LABEL: Record<ProductCategory, string> = {
  seafood: "Seafood Beku",
  daging: "Ayam & Daging",
  olahan: "Makanan Olahan",
  sayur: "Sayur & Kentang",
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  menunggu: "Menunggu Konfirmasi",
  diproses: "Dikemas (-18°C)",
  dikirim: "Dalam Pengiriman",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  follow_up: "Follow-up",
  penawaran: "Penawaran Harga",
  pengiriman: "Pengiriman",
  catatan: "Catatan Internal",
  dukungan: "Layanan Pelanggan",
};

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  terbuka: "Menunggu",
  diproses: "Ditangani",
  selesai: "Selesai",
};

export const TICKET_CATEGORY_LABEL: Record<TicketCategory, string> = {
  pengiriman: "Jadwal Pengiriman",
  sampel: "Permintaan Sampel",
  tagihan: "Faktur & Termin",
  produk: "Kualitas & Produk",
};


export type DiscountType = "nominal" | "percent";

export interface StoreSettings {
  companyName: string;
  address: string;
  city: string;
  whatsapp: string;
  bankName: string;
  bankAccount: string;
  bankHolder: string;
  receiptFooter: string;
  taxEnabled: boolean;
  taxPercent: number;
  qrisImageUrl: string;
  minStockAlert: number;
  expiryWarningDays: number;
}

export const DEFAULT_SETTINGS: StoreSettings = {
  companyName: "Ecco Frozen Food",
  address: "Pusat Frozen Food & Cold Chain",
  city: "Kota Semarang - Jawa Tengah",
  whatsapp: "0812-3456-7890",
  bankName: "BCA",
  bankAccount: "012-345-6789",
  bankHolder: "Ecco Frozen",
  receiptFooter:
    "* SIMPAN DALAM FREEZER (-18°C) *\nTerima kasih atas kunjungan Anda!\nBarang yang dibeli tidak dapat ditukar",
  taxEnabled: false,
  taxPercent: 11,
  qrisImageUrl: "",
  minStockAlert: 5,
  expiryWarningDays: 30,
};

export const PRODUCT_OPTIONS = [
  "Frozen Seafood",
  "Ayam & Daging Beku",
  "Makanan Olahan Beku",
  "Sayur & Kentang Beku",
];
