import { supabase, isSupabaseConfigured } from "./client";
import type {
  CategoryRow,
  CustomerAddressRow,
  OrderRow,
  OrderItemRow,
  OrderWithItems,
  PosCheckoutInput,
  PosSaleRow,
  PosSaleWithItems,
  PosShiftCashMovementRow,
  PosShiftRow,
  ProductWithInventory,
  ProfileRow,
  StockMovementRow,
  StockMovementType,
  UserRole,
} from "./database.types";
import { uid } from "../utils";

/**
 * ==============================================================
 * KATEGORI & PRODUK
 * ==============================================================
 */

export async function getCategories(): Promise<CategoryRow[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .order("name", { ascending: true });

  if (error) {
    console.error("Error fetching categories:", error);
    return [];
  }
  return data || [];
}

export async function createCategory(input: {
  name: string;
  slug: string;
  description?: string;
  icon?: string;
}): Promise<{ data: CategoryRow | null; error: string | null }> {
  if (!supabase) return { data: null, error: "Database belum terhubung" };

  const { data, error } = await supabase
    .from("categories")
    .insert([
      {
        name: input.name,
        slug: input.slug,
        description: input.description || null,
        icon: input.icon || "PackageIcon",
      },
    ])
    .select()
    .single();

  if (error) return { data: null, error: error.message };
  return { data, error: null };
}

export async function getProducts(includeInactive = false): Promise<ProductWithInventory[]> {
  if (!supabase) return [];

  let query = supabase.from("products").select(`
    *,
    category:categories(*),
    inventory:product_inventory(*)
  `);

  if (!includeInactive) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query.order("name", { ascending: true });

  if (error) {
    // If table product_inventory has permission issues for anon, fetch products directly
    const { data: simpleProds, error: pError } = await supabase
      .from("products")
      .select("*, category:categories(*)")
      .order("name", { ascending: true });

    if (pError || !simpleProds) return [];

    return simpleProds.map((p) => ({
      ...p,
      stock: 0,
    }));
  }

  return (data || []).map((p: any) => ({
    ...p,
    category: Array.isArray(p.category) ? p.category[0] : p.category,
    inventory: Array.isArray(p.inventory) ? p.inventory[0] : p.inventory,
    stock: p.inventory
      ? Array.isArray(p.inventory)
        ? p.inventory[0]?.quantity ?? 0
        : p.inventory.quantity ?? 0
      : 0,
  }));
}

export async function getProductById(id: string): Promise<ProductWithInventory | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("products")
    .select(`
      *,
      category:categories(*),
      inventory:product_inventory(*)
    `)
    .eq("id", id)
    .single();

  if (error || !data) return null;

  return {
    ...data,
    category: Array.isArray(data.category) ? data.category[0] : data.category,
    inventory: Array.isArray(data.inventory) ? data.inventory[0] : data.inventory,
    stock: data.inventory
      ? Array.isArray(data.inventory)
        ? data.inventory[0]?.quantity ?? 0
        : data.inventory.quantity ?? 0
      : 0,
  };
}

export async function createProduct(input: {
  categoryId?: string | null;
  name: string;
  slug: string;
  sku?: string;
  barcode?: string;
  description?: string;
  price: number;
  costPrice?: number | null;
  unit: string;
  storageTemp?: string;
  expiryDate?: string | null;
  batchNumber?: string | null;
  imageUrl: string;
  initialStock: number;
}): Promise<{ ok: boolean; error?: string; product?: any }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  // 1. Insert product
  const { data: product, error: pError } = await supabase
    .from("products")
    .insert([
      {
        category_id: input.categoryId || null,
        name: input.name,
        slug: input.slug,
        sku: input.sku || input.slug,
        barcode: input.barcode || null,
        description: input.description || "",
        price: input.price,
        cost_price: input.costPrice ?? null,
        unit: input.unit,
        storage_temp: input.storageTemp || "-18°C",
        expiry_date: input.expiryDate || null,
        batch_number: input.batchNumber || null,
        image_url: input.imageUrl,
        is_active: true,
      },
    ])
    .select()
    .single();

  if (pError || !product) {
    return { ok: false, error: pError?.message || "Gagal menyimpan produk" };
  }

  // 2. Insert initial stock into product_inventory
  const { error: invError } = await supabase.from("product_inventory").insert([
    {
      product_id: product.id,
      quantity: Math.max(0, input.initialStock),
      min_stock_alert: 5,
      last_restocked_at: new Date().toISOString(),
    },
  ]);

  if (invError) {
    console.warn("Inventory insert warning:", invError.message);
  } else if (input.initialStock > 0) {
    await insertStockMovements([
      {
        product_id: product.id,
        product_name: product.name,
        type: "initial",
        quantity_change: input.initialStock,
        stock_before: 0,
        stock_after: input.initialStock,
        reference_id: product.id,
        reference_number: "STOK-AWAL",
        notes: "Stok awal saat produk dibuat",
        created_by: null,
      },
    ]);
  }

  return { ok: true, product };
}

export async function updateProductStock(
  productId: string,
  newQuantity: number,
  options?: {
    movementType?: StockMovementType;
    notes?: string;
    createdBy?: string | null;
  },
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  const [{ data: inv }, { data: prod }] = await Promise.all([
    supabase
      .from("product_inventory")
      .select("quantity")
      .eq("product_id", productId)
      .maybeSingle(),
    supabase.from("products").select("name").eq("id", productId).maybeSingle(),
  ]);

  const previousQty = inv?.quantity ?? 0;
  const nextQty = Math.max(0, newQuantity);

  const { error } = await supabase
    .from("product_inventory")
    .upsert(
      {
        product_id: productId,
        quantity: nextQty,
        last_restocked_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "product_id" },
    );

  if (error) return { ok: false, error: error.message };

  const delta = nextQty - previousQty;
  if (delta !== 0) {
    await insertStockMovements([
      {
        product_id: productId,
        product_name: prod?.name || "Produk",
        type: options?.movementType || (delta > 0 ? "restock" : "adjustment"),
        quantity_change: delta,
        stock_before: previousQty,
        stock_after: nextQty,
        reference_id: null,
        reference_number: options?.movementType === "restock" ? "RESTOCK-MANUAL" : "OPNAME",
        notes: options?.notes || (delta > 0 ? "Restok manual" : "Penyesuaian stok (opname)"),
        created_by: options?.createdBy ?? null,
      },
    ]);
  }

  return { ok: true };
}

export async function updateProduct(
  productId: string,
  input: {
    name?: string;
    categoryId?: string | null;
    sku?: string;
    barcode?: string;
    price?: number;
    costPrice?: number | null;
    unit?: string;
    storageTemp?: string;
    expiryDate?: string | null;
    batchNumber?: string | null;
    imageUrl?: string;
    description?: string;
    isActive?: boolean;
  },
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  const payload: any = { updated_at: new Date().toISOString() };
  if (input.name !== undefined) payload.name = input.name;
  if (input.categoryId !== undefined) payload.category_id = input.categoryId;
  if (input.sku !== undefined) payload.sku = input.sku || null;
  if (input.barcode !== undefined) payload.barcode = input.barcode || null;
  if (input.price !== undefined) payload.price = input.price;
  if (input.costPrice !== undefined) payload.cost_price = input.costPrice;
  if (input.unit !== undefined) payload.unit = input.unit;
  if (input.storageTemp !== undefined) payload.storage_temp = input.storageTemp;
  if (input.expiryDate !== undefined) payload.expiry_date = input.expiryDate || null;
  if (input.batchNumber !== undefined) payload.batch_number = input.batchNumber || null;
  if (input.imageUrl !== undefined) payload.image_url = input.imageUrl;
  if (input.description !== undefined) payload.description = input.description;
  if (input.isActive !== undefined) payload.is_active = input.isActive;

  const { error } = await supabase.from("products").update(payload).eq("id", productId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function deleteProduct(
  productId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };
  const { error } = await supabase
    .from("products")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("id", productId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/**
 * ==============================================================
 * KARTU STOK (STOCK MOVEMENT LOG)
 * ==============================================================
 */

export async function insertStockMovements(
  rows: Array<{
    product_id: string;
    product_name: string;
    type: StockMovementType;
    quantity_change: number;
    stock_before: number;
    stock_after: number;
    reference_id?: string | null;
    reference_number?: string | null;
    notes?: string | null;
    created_by?: string | null;
  }>,
): Promise<void> {
  if (!supabase || rows.length === 0) return;
  const { error } = await supabase.from("stock_movements").insert(
    rows.map((row) => ({
      product_id: row.product_id,
      product_name: row.product_name,
      type: row.type,
      quantity_change: row.quantity_change,
      stock_before: row.stock_before,
      stock_after: row.stock_after,
      reference_id: row.reference_id ?? null,
      reference_number: row.reference_number ?? null,
      notes: row.notes ?? null,
      created_by: row.created_by ?? null,
    })),
  );
  if (error) console.warn("Stock movement insert warning:", error.message);
}

export async function getStockMovements(options?: {
  productId?: string;
  limit?: number;
}): Promise<StockMovementRow[]> {
  if (!supabase) return [];
  let query = supabase
    .from("stock_movements")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(options?.limit ?? 100);
  if (options?.productId) {
    query = query.eq("product_id", options.productId);
  }
  const { data, error } = await query;
  if (error) {
    console.warn("Error fetching stock movements:", error.message);
    return [];
  }
  return data || [];
}

/**
 * ==============================================================
 * ALAMAT PENGIRIMAN
 * ==============================================================
 */

export async function getCustomerAddresses(
  customerId: string,
): Promise<CustomerAddressRow[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("customer_addresses")
    .select("*")
    .eq("customer_id", customerId)
    .order("is_default", { ascending: false });

  if (error) {
    console.error("Error fetching addresses:", error);
    return [];
  }
  return data || [];
}

export async function saveCustomerAddress(input: {
  id?: string;
  customerId: string;
  label: string;
  recipientName: string;
  recipientPhone: string;
  fullAddress: string;
  city: string;
  postalCode?: string;
  notes?: string;
  isDefault?: boolean;
}): Promise<{ ok: boolean; error?: string; address?: CustomerAddressRow }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  const payload = {
    customer_id: input.customerId,
    label: input.label,
    recipient_name: input.recipientName,
    recipient_phone: input.recipientPhone,
    full_address: input.fullAddress,
    city: input.city,
    postal_code: input.postalCode || null,
    notes: input.notes || null,
    is_default: input.isDefault ?? false,
    updated_at: new Date().toISOString(),
  };

  if (input.id) {
    const { data, error } = await supabase
      .from("customer_addresses")
      .update(payload)
      .eq("id", input.id)
      .select()
      .single();
    if (error) return { ok: false, error: error.message };
    return { ok: true, address: data };
  } else {
    const { data, error } = await supabase
      .from("customer_addresses")
      .insert([payload])
      .select()
      .single();
    if (error) return { ok: false, error: error.message };
    return { ok: true, address: data };
  }
}

/**
 * ==============================================================
 * PESANAN ONLINE (CUSTOMER PORTAL)
 * Aturan Bisnis:
 * 1. Hanya Kota Semarang
 * 2. Kurir GoSend
 * 3. Pembayaran Transfer Bank
 * 4. Status awal: menunggu_ongkir
 * ==============================================================
 */

export async function createOnlineOrder(input: {
  customerId?: string | null;
  recipientName: string;
  recipientPhone: string;
  shippingAddress: string;
  shippingCity: string; // Harus Semarang
  shippingPostalCode?: string;
  customerNotes?: string;
  items: Array<{
    productId: string;
    productName: string;
    unit: string;
    price: number;
    quantity: number;
  }>;
}): Promise<{ ok: boolean; error?: string; orderNumber?: string; orderId?: string }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  if (!input.shippingCity.toLowerCase().includes("semarang")) {
    return {
      ok: false,
      error: "Saat ini pengiriman online Ecco Frozen Food hanya melayani area Kota Semarang.",
    };
  }

  if (!input.items || input.items.length === 0) {
    return { ok: false, error: "Keranjang belanja kosong." };
  }

  // Hitung total harga barang
  const totalItemsAmount = input.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const orderNumber = `ECCO-${stamp}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

  // 1. Insert order
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .insert([
      {
        order_number: orderNumber,
        customer_id: input.customerId || null,
        recipient_name: input.recipientName,
        recipient_phone: input.recipientPhone,
        shipping_address: input.shippingAddress,
        shipping_city: "Kota Semarang",
        shipping_postal_code: input.shippingPostalCode || null,
        shipping_method: "GoSend Instant Cold-Pack",
        shipping_cost: 0,
        total_amount: totalItemsAmount,
        status: "menunggu_ongkir", // Status awal wajib
        payment_method: "transfer_bank",
        payment_status: "unpaid",
        customer_notes: input.customerNotes || null,
      },
    ])
    .select()
    .single();

  if (orderError || !order) {
    return { ok: false, error: orderError?.message || "Gagal membuat pesanan." };
  }

  // 2. Insert order items
  const orderItemsData = input.items.map((item) => ({
    order_id: order.id,
    product_id: item.productId,
    product_name: item.productName,
    unit: item.unit,
    price: item.price,
    quantity: item.quantity,
    subtotal: item.price * item.quantity,
  }));

  const { error: itemsError } = await supabase
    .from("order_items")
    .insert(orderItemsData);

  if (itemsError) {
    console.error("Order items insert error:", itemsError);
  }

  return { ok: true, orderNumber: order.order_number, orderId: order.id };
}

export async function getOrders(options?: {
  customerId?: string;
  status?: string;
}): Promise<OrderWithItems[]> {
  if (!supabase) return [];

  let query = supabase
    .from("orders")
    .select(`
      *,
      items:order_items(*)
    `)
    .order("created_at", { ascending: false });

  if (options?.customerId) {
    query = query.eq("customer_id", options.customerId);
  }
  if (options?.status && options.status !== "semua") {
    query = query.eq("status", options.status);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Error fetching orders:", error);
    return [];
  }
  return data || [];
}

export async function getOrderById(id: string): Promise<OrderWithItems | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("orders")
    .select(`
      *,
      items:order_items(*)
    `)
    .eq("id", id)
    .single();

  if (error || !data) return null;
  return data;
}

/**
 * Admin menentukan ongkos kirim GoSend
 */
export async function adminSetShippingCost(
  orderId: string,
  shippingCost: number,
  adminNotes?: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  const { data: currentOrder, error: fetchErr } = await supabase
    .from("orders")
    .select("total_amount, shipping_cost")
    .eq("id", orderId)
    .single();

  if (fetchErr || !currentOrder) {
    return { ok: false, error: "Pesanan tidak ditemukan" };
  }

  // Hitung total baru (harga barang + ongkir)
  const itemsSubtotal = currentOrder.total_amount - (currentOrder.shipping_cost || 0);
  const newTotal = itemsSubtotal + Math.max(0, shippingCost);

  const { error } = await supabase
    .from("orders")
    .update({
      shipping_cost: Math.max(0, shippingCost),
      total_amount: newTotal,
      status: "menunggu_pembayaran",
      admin_notes: adminNotes || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/**
 * Customer mengunggah bukti pembayaran transfer bank
 */
export async function customerSubmitPaymentProof(
  orderId: string,
  proofUrl: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  const { error } = await supabase
    .from("orders")
    .update({
      payment_proof_url: proofUrl,
      status: "menunggu_konfirmasi",
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/**
 * Admin mengonfirmasi pembayaran pesanan (Atomic Stock Decrement)
 * Stok BARU dikurangi pada tahap ini sesuai aturan bisnis.
 * Jika stok tidak cukup, konfirmasi dibatalkan tanpa mengurangi sebagian.
 */
export async function adminConfirmOrderPayment(
  orderId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  // 1. Ambil detail pesanan dan itemnya
  const { data: order, error: orderErr } = await supabase
    .from("orders")
    .select("*, items:order_items(*)")
    .eq("id", orderId)
    .single();

  if (orderErr || !order) return { ok: false, error: "Pesanan tidak ditemukan" };

  if (order.status !== "menunggu_konfirmasi" && order.status !== "menunggu_pembayaran") {
    return {
      ok: false,
      error: `Pesanan dalam status '${order.status}' tidak dapat dikonfirmasi pembayarannya.`,
    };
  }

  // 2. Periksa ketersediaan stok untuk seluruh item
  const itemStockChecks = await Promise.all(
    (order.items || []).map(async (item: OrderItemRow) => {
      if (!item.product_id) return { ok: true, itemId: item.id };
      const { data: inv } = await supabase!
        .from("product_inventory")
        .select("quantity")
        .eq("product_id", item.product_id)
        .single();
      const currentQty = inv?.quantity ?? 0;
      return {
        ok: currentQty >= item.quantity,
        productName: item.product_name,
        available: currentQty,
        requested: item.quantity,
        productId: item.product_id,
      };
    }),
  );

  const insufficient = itemStockChecks.find((check) => !check.ok);
  if (insufficient) {
    return {
      ok: false,
      error: `Konfirmasi gagal: Stok produk '${insufficient.productName}' tidak mencukupi (Tersedia: ${insufficient.available}, Diminta: ${insufficient.requested}). Stok tidak dikurangi.`,
    };
  }

  // 3. Kurangi stok untuk semua item
  const stockOutRows: Array<{
    product_id: string;
    product_name: string;
    type: StockMovementType;
    quantity_change: number;
    stock_before: number;
    stock_after: number;
    reference_id: string | null;
    reference_number: string | null;
    notes: string;
    created_by: string | null;
  }> = [];
  for (const check of itemStockChecks) {
    if (check.productId && check.available !== undefined && check.requested !== undefined) {
      const newQty = Math.max(0, check.available - check.requested);
      await supabase
        .from("product_inventory")
        .update({
          quantity: newQty,
          updated_at: new Date().toISOString(),
        })
        .eq("product_id", check.productId);
      stockOutRows.push({
        product_id: check.productId,
        product_name: check.productName || "Produk",
        type: "online_order",
        quantity_change: -check.requested,
        stock_before: check.available,
        stock_after: newQty,
        reference_id: order.id,
        reference_number: order.order_number || null,
        notes: `Pesanan online ${order.order_number || orderId}`,
        created_by: "online-order",
      });
    }
  }
  await insertStockMovements(stockOutRows);

  // 4. Ubah status pesanan menjadi 'diproses' dan payment_status 'paid'
  const { error: updateErr } = await supabase
    .from("orders")
    .update({
      status: "diproses",
      payment_status: "paid",
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId);

  if (updateErr) return { ok: false, error: updateErr.message };

  return { ok: true };
}

/**
 * Admin mengubah status pengiriman (dikirim, selesai, atau dibatalkan)
 */
export async function adminUpdateOrderStatus(
  orderId: string,
  newStatus: "dikirim" | "selesai" | "dibatalkan",
  options?: { trackingNumber?: string; adminNotes?: string },
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  // Jika dibatalkan dan status sebelumnya sudah 'diproses' atau 'dikirim', kembalikan stok!
  if (newStatus === "dibatalkan") {
    const { data: order } = await supabase
      .from("orders")
      .select("status, order_number, items:order_items(*)")
      .eq("id", orderId)
      .single();

    if (order && (order.status === "diproses" || order.status === "dikirim")) {
      // Kembalikan stok
      const restoreRows: Array<{
        product_id: string;
        product_name: string;
        type: StockMovementType;
        quantity_change: number;
        stock_before: number;
        stock_after: number;
        reference_id: string | null;
        reference_number: string | null;
        notes: string;
        created_by: string | null;
      }> = [];
      for (const item of order.items || []) {
        if (item.product_id) {
          const { data: inv } = await supabase
            .from("product_inventory")
            .select("quantity")
            .eq("product_id", item.product_id)
            .single();

          if (inv) {
            const nextQty = inv.quantity + item.quantity;
            await supabase
              .from("product_inventory")
              .update({
                quantity: nextQty,
                updated_at: new Date().toISOString(),
              })
              .eq("product_id", item.product_id);
            restoreRows.push({
              product_id: item.product_id,
              product_name: item.product_name,
              type: "online_cancel",
              quantity_change: item.quantity,
              stock_before: inv.quantity,
              stock_after: nextQty,
              reference_id: orderId,
              reference_number: order.order_number || null,
              notes: `Pembatalan pesanan online ${order.order_number || orderId}`,
              created_by: "online-order",
            });
          }
        }
      }
      await insertStockMovements(restoreRows);
    }
  }

  const payload: any = {
    status: newStatus,
    updated_at: new Date().toISOString(),
  };

  if (options?.trackingNumber) payload.tracking_number = options.trackingNumber;
  if (options?.adminNotes) payload.admin_notes = options.adminNotes;

  const { error } = await supabase.from("orders").update(payload).eq("id", orderId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/**
 * ==============================================================
 * POINT OF SALE (APLIKASI KASIR)
 * Aturan:
 * 1. Harga diambil dari database
 * 2. Stok dikurangi saat transaksi sukses
 * 3. Tidak boleh stok negatif
 * 4. Pembayaran: tunai, transfer, qris
 * ==============================================================
 */

export async function checkoutPos(
  input: PosCheckoutInput,
): Promise<{ ok: boolean; error?: string; sale?: PosSaleWithItems }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  if (!input.items || input.items.length === 0) {
    return { ok: false, error: "Keranjang kasir kosong." };
  }

  const { data, error } = await supabase.rpc("checkout_pos", {
    p_cashier_id: input.cashierId,
    p_cashier_name: input.cashierName,
    p_payment_method: input.paymentMethod,
    p_amount_paid: input.amountPaid,
    p_customer_name: input.customerName?.trim() || null,
    p_customer_phone: input.customerPhone?.trim() || null,
    p_notes: input.notes?.trim() || null,
    p_shift_id: input.shiftId || null,
    p_discount_type: input.discountType || "nominal",
    p_discount_value: input.discountValue || 0,
    p_tax_enabled: input.taxEnabled ?? false,
    p_tax_percent: input.taxPercent ?? 0,
    p_items: input.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      discount_type: item.discountType || "nominal",
      discount_value: item.discountValue || 0,
    })),
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const result = data as
    | { ok?: boolean; error?: string; sale?: PosSaleWithItems }
    | null;

  if (!result || result.ok === false) {
    return {
      ok: false,
      error: result?.error || "Gagal memproses transaksi kasir.",
    };
  }
  if (!result.sale) {
    return { ok: false, error: "Respons transaksi kasir tidak valid." };
  }

  return { ok: true, sale: result.sale };
}

export async function voidPosSale(
  saleId: string,
  reason: string,
  voidedBy: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  const { data, error } = await supabase.rpc("void_pos_sale", {
    p_sale_id: saleId,
    p_reason: reason || "Dibatalkan oleh kasir",
    p_voided_by: voidedBy,
  });

  if (error) return { ok: false, error: error.message };

  const result = data as { ok?: boolean; error?: string } | null;
  if (!result || result.ok === false) {
    return { ok: false, error: result?.error || "Gagal membatalkan transaksi." };
  }
  return { ok: true };
}

export async function getPosSales(limit = 100): Promise<PosSaleWithItems[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("pos_sales")
    .select(`
      *,
      items:pos_sale_items(*)
    `)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Error fetching POS sales:", error);
    return [];
  }
  return (data || []) as PosSaleWithItems[];
}

/**
 * ==============================================================
 * SHIFT KASIR & PETTY CASH
 * ==============================================================
 */

export async function getOpenPosShift(
  cashierId: string,
): Promise<PosShiftRow | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("pos_shifts")
    .select("*")
    .eq("cashier_id", cashierId)
    .eq("status", "open")
    .order("opened_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.warn("Error fetching open shift:", error.message);
    return null;
  }
  return (data as PosShiftRow | null) ?? null;
}

export async function openPosShift(input: {
  cashierId: string;
  cashierName: string;
  openingCash: number;
}): Promise<{ ok: boolean; error?: string; shift?: PosShiftRow }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  const existing = await getOpenPosShift(input.cashierId);
  if (existing) {
    return { ok: false, error: "Masih ada shift terbuka untuk kasir ini." };
  }

  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const shiftNumber = `SHIFT-${stamp}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

  const { data, error } = await supabase
    .from("pos_shifts")
    .insert([
      {
        shift_number: shiftNumber,
        cashier_id: input.cashierId,
        cashier_name: input.cashierName,
        opening_cash: Math.max(0, input.openingCash),
        status: "open",
      },
    ])
    .select()
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message || "Gagal membuka shift kasir." };
  }
  return { ok: true, shift: data as PosShiftRow };
}

export async function getShiftCashMovements(
  shiftId: string,
): Promise<PosShiftCashMovementRow[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("pos_shift_cash_movements")
    .select("*")
    .eq("shift_id", shiftId)
    .order("created_at", { ascending: true });
  if (error) {
    console.warn("Error fetching shift cash movements:", error.message);
    return [];
  }
  return (data || []) as PosShiftCashMovementRow[];
}

export async function addShiftCashMovement(input: {
  shiftId: string;
  cashierId: string;
  type: "in" | "out";
  amount: number;
  notes?: string;
}): Promise<{ ok: boolean; error?: string; movement?: PosShiftCashMovementRow }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };
  const { data, error } = await supabase
    .from("pos_shift_cash_movements")
    .insert([
      {
        shift_id: input.shiftId,
        cashier_id: input.cashierId,
        type: input.type,
        amount: Math.max(0, input.amount),
        notes: input.notes?.trim() || null,
      },
    ])
    .select()
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message || "Gagal mencatat kas kecil." };
  }
  return { ok: true, movement: data as PosShiftCashMovementRow };
}

export async function closePosShift(input: {
  shiftId: string;
  closingCash: number;
  notes?: string;
}): Promise<{ ok: boolean; error?: string; shift?: PosShiftRow }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  const { data: shiftData, error: shiftErr } = await supabase
    .from("pos_shifts")
    .select("*")
    .eq("id", input.shiftId)
    .single();

  if (shiftErr || !shiftData) {
    return { ok: false, error: "Shift kasir tidak ditemukan." };
  }
  const shift = shiftData as PosShiftRow;
  if (shift.status !== "open") {
    return { ok: false, error: "Shift kasir sudah ditutup." };
  }

  const [{ data: salesData }, movements] = await Promise.all([
    supabase
      .from("pos_sales")
      .select("total_amount, payment_method, status")
      .eq("shift_id", input.shiftId),
    getShiftCashMovements(input.shiftId),
  ]);

  let cashSales = 0;
  let transferSales = 0;
  let qrisSales = 0;
  for (const sale of (salesData || []) as Array<{
    total_amount: number;
    payment_method: string;
    status: string;
  }>) {
    if (sale.status === "void") continue;
    if (sale.payment_method === "tunai") cashSales += Number(sale.total_amount || 0);
    else if (sale.payment_method === "transfer") transferSales += Number(sale.total_amount || 0);
    else if (sale.payment_method === "qris") qrisSales += Number(sale.total_amount || 0);
  }

  const pettyCashIn = movements
    .filter((m) => m.type === "in")
    .reduce((sum, m) => sum + Number(m.amount || 0), 0);
  const pettyCashOut = movements
    .filter((m) => m.type === "out")
    .reduce((sum, m) => sum + Number(m.amount || 0), 0);

  const expectedCash =
    Number(shift.opening_cash || 0) + cashSales + pettyCashIn - pettyCashOut;
  const closingCash = Math.max(0, input.closingCash);
  const difference = closingCash - expectedCash;

  const { data: updated, error: updateErr } = await supabase
    .from("pos_shifts")
    .update({
      closing_cash: closingCash,
      expected_cash: expectedCash,
      difference,
      cash_sales: cashSales,
      transfer_sales: transferSales,
      qris_sales: qrisSales,
      petty_cash_in: pettyCashIn,
      petty_cash_out: pettyCashOut,
      status: "closed",
      notes: input.notes?.trim() || null,
      closed_at: new Date().toISOString(),
    })
    .eq("id", input.shiftId)
    .select()
    .single();

  if (updateErr || !updated) {
    return { ok: false, error: updateErr?.message || "Gagal menutup shift kasir." };
  }
  return { ok: true, shift: updated as PosShiftRow };
}
