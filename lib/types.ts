export type Role = "admin" | "staff" | "customer";
export type CustomerStatus = "aktif" | "prospek" | "nonaktif";
export type CustomerSegment = "distributor" | "retail" | "horeca" | "industri";

export type ProductCategory = "seafood" | "daging" | "olahan" | "sayur";
export type OrderStatus = "menunggu" | "diproses" | "dikirim" | "selesai" | "dibatalkan";
export type ActivityType = "follow_up" | "penawaran" | "pengiriman" | "catatan" | "dukungan";
export type TicketStatus = "terbuka" | "diproses" | "selesai";
export type TicketCategory = "pengiriman" | "sampel" | "tagihan" | "produk";

export type DiscountType = "nominal" | "percent";

export interface BankAccount {
  bank: string;
  account: string;
  holder: string;
}

/** Pengaturan toko untuk kasir POS, rekening transfer, PPN, dan struk. */
export interface StoreSettings {
  storeName: string;
  tagline: string;
  address: string;
  city: string;
  whatsapp: string;
  bankAccounts: BankAccount[];
  taxEnabled: boolean;
  taxPercent: number;
  receiptFooter: string;
}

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
  name: string;
  category: ProductCategory;
  unit: string;
  price: number;
  minOrder: number;
  storageTemp: string;
  stock: number;
  badge?: string;
  description: string;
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
