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
  sku: string | null;
  barcode: string | null;
  description: string | null;
  price: number;
  cost_price: number | null;
  unit: string;
  storage_temp: string;
  expiry_date: string | null;
  batch_number: string | null;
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

export type PosSaleStatus = "selesai" | "void";
export type DiscountType = "nominal" | "percent";
export type PosShiftStatus = "open" | "closed";
export type StockMovementType =
  | "initial"
  | "restock"
  | "adjustment"
  | "pos_sale"
  | "pos_void"
  | "online_order"
  | "online_cancel";

export interface PosSaleRow {
  id: string;
  sale_number: string;
  cashier_id: string;
  cashier_name: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  payment_method: PosPaymentMethod;
  amount_paid: number;
  change_amount: number;
  customer_name: string | null;
  customer_phone: string | null;
  shift_id: string | null;
  status: PosSaleStatus;
  void_reason: string | null;
  voided_at: string | null;
  voided_by: string | null;
  notes: string | null;
  created_at: string;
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
  discount_amount: number;
  created_at: string;
}

export interface PosCheckoutItemInput {
  productId: string;
  quantity: number;
  discountType?: DiscountType;
  discountValue?: number;
}

export interface PosCheckoutInput {
  cashierId: string;
  cashierName: string;
  paymentMethod: PosPaymentMethod;
  amountPaid: number;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  shiftId?: string | null;
  discountType?: DiscountType;
  discountValue?: number;
  taxEnabled?: boolean;
  taxPercent?: number;
  items: PosCheckoutItemInput[];
}

export interface PosShiftRow {
  id: string;
  shift_number: string;
  cashier_id: string;
  cashier_name: string;
  opening_cash: number;
  closing_cash: number | null;
  expected_cash: number | null;
  difference: number | null;
  cash_sales: number;
  transfer_sales: number;
  qris_sales: number;
  petty_cash_in: number;
  petty_cash_out: number;
  status: PosShiftStatus;
  notes: string | null;
  opened_at: string;
  closed_at: string | null;
}

export interface PosShiftCashMovementRow {
  id: string;
  shift_id: string;
  cashier_id: string;
  type: "in" | "out";
  amount: number;
  notes: string | null;
  created_at: string;
}

export interface StockMovementRow {
  id: string;
  product_id: string;
  product_name: string;
  type: StockMovementType;
  quantity_change: number;
  stock_before: number;
  stock_after: number;
  reference_id: string | null;
  reference_number: string | null;
  notes: string | null;
  created_by: string | null;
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
