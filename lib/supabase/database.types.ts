export type UserRole = "admin" | "staff" | "customer";

export type OrderStatus =
  | "menunggu_ongkir"
  | "menunggu_pembayaran"
  | "menunggu_konfirmasi"
  | "diproses"
  | "dikirim"
  | "selesai"
  | "dibatalkan";

export type PaymentStatus = "unpaid" | "paid" | "refunded";

export type PosPaymentMethod = "tunai" | "transfer" | "qris";

export interface ProfileRow {
  id: string;
  email: string;
  role: UserRole;
  full_name: string;
  phone: string | null;
  title: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  created_at: string;
}

export interface ProductRow {
  id: string;
  category_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  unit: string;
  storage_temp: string;
  image_url: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductInventoryRow {
  id: string;
  product_id: string;
  quantity: number;
  min_stock_alert: number;
  last_restocked_at: string | null;
  updated_at: string;
}

export interface ProductWithInventory extends ProductRow {
  inventory?: ProductInventoryRow | null;
  category?: CategoryRow | null;
  stock: number;
}

export interface CustomerAddressRow {
  id: string;
  customer_id: string;
  label: string;
  recipient_name: string;
  recipient_phone: string;
  full_address: string;
  city: string;
  postal_code: string | null;
  notes: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface CartItemRow {
  id: string;
  customer_id: string;
  product_id: string;
  quantity: number;
  created_at: string;
  updated_at: string;
  product?: ProductRow;
}

export interface WishlistRow {
  id: string;
  user_id: string;
  product_id: string;
  created_at: string;
}

export interface WishlistItemWithProduct extends WishlistRow {
  product: ProductWithInventory | null;
}

export interface OrderRow {
  id: string;
  order_number: string;
  customer_id: string | null;
  address_id: string | null;
  recipient_name: string;
  recipient_phone: string;
  shipping_address: string;
  shipping_city: string;
  shipping_postal_code: string | null;
  status: OrderStatus;
  total_amount: number;
  shipping_cost: number;
  shipping_method: string;
  tracking_number: string | null;
  payment_method: string;
  payment_status: PaymentStatus;
  payment_proof_url: string | null;
  customer_notes: string | null;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItemRow {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  unit: string;
  price: number;
  quantity: number;
  subtotal: number;
  created_at: string;
}

export interface OrderWithItems extends OrderRow {
  items: OrderItemRow[];
}

export interface PosSaleRow {
  id: string;
  sale_number: string;
  cashier_id: string;
  cashier_name: string;
  total_amount: number;
  payment_method: PosPaymentMethod;
  amount_paid: number;
  change_amount: number;
  customer_name: string | null;
  notes: string | null;
  created_at: string;
  /* Kolom opsional untuk kompatibilitas data POS (diskon, PPN, void).
     Di Supabase nilai ini disimpan aman di dalam kolom `notes`. */
  subtotal?: number;
  discount_type?: "nominal" | "percent" | null;
  discount_value?: number | null;
  discount_amount?: number;
  tax_enabled?: boolean;
  tax_percent?: number;
  tax_amount?: number;
  status?: "paid" | "void";
  void_reason?: string | null;
  voided_at?: string | null;
  voided_by?: string | null;
}

export interface PosSaleItemRow {
  id: string;
  sale_id: string;
  product_id: string;
  product_name: string;
  unit: string;
  price: number;
  quantity: number;
  subtotal: number;
  created_at: string;
}

export interface PosSaleWithItems extends PosSaleRow {
  items: PosSaleItemRow[];
}

export interface CrmCustomerRow {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  city: string;
  address: string | null;
  segment: "distributor" | "retail" | "horeca" | "industri";
  status: "aktif" | "prospek" | "nonaktif";
  value: number;
  notes: string;
  created_at: string;
  updated_at: string;
}
