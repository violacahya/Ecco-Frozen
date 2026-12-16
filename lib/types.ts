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
  /** @deprecated Hanya untuk migrasi data lama. Kata sandi disimpan sebagai hash. */
  password?: string;
  passwordHash?: string;
  passwordSalt?: string;
  passwordUpdatedAt?: string;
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
  lastActiveAt?: string;
  expiresAt?: string;
  idleDeadline?: string;
  remember?: boolean;
}

export interface AppSettings {
  companyName: string;
  address: string;
  city: string;
  phone: string;
  whatsapp: string;
  website: string;
  taxEnabled: boolean;
  taxPercent: number;
  receiptFooter: string;
  bankName: string;
  bankAccount: string;
  bankHolder: string;
  updatedAt: string;
}

export type AuditAction =
  | "login"
  | "logout"
  | "profile_update"
  | "password_change"
  | "password_reset"
  | "user_create"
  | "user_delete"
  | "settings_update"
  | "backup_export"
  | "backup_import"
  | "data_reset"
  | "order_status";

export interface AuditLogEntry {
  id: string;
  action: AuditAction;
  actorId: string;
  actorName: string;
  detail: string;
  createdAt: string;
}

export type CustomerInput = Omit<Customer, "id" | "createdAt" | "updatedAt">;
export type UserInput = Omit<
  User,
  "id" | "createdAt" | "password" | "passwordHash" | "passwordSalt" | "passwordUpdatedAt"
> & { password: string };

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
