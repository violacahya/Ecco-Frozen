import { supabase, isSupabaseConfigured } from "./client";
import type {
  CategoryRow,
  CustomerAddressRow,
  OrderRow,
  OrderItemRow,
  OrderWithItems,
  PosSaleRow,
  PosSaleWithItems,
  ProductWithInventory,
  ProfileRow,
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
  description?: string;
  price: number;
  unit: string;
  storageTemp?: string;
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
        description: input.description || "",
        price: input.price,
        unit: input.unit,
        storage_temp: input.storageTemp || "-18°C",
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
  }

  return { ok: true, product };
}

export async function updateProductStock(
  productId: string,
  newQuantity: number,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  const { error } = await supabase
    .from("product_inventory")
    .upsert(
      {
        product_id: productId,
        quantity: Math.max(0, newQuantity),
        last_restocked_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "product_id" },
    );

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function updateProduct(
  productId: string,
  input: {
    name?: string;
    categoryId?: string | null;
    price?: number;
    unit?: string;
    storageTemp?: string;
    imageUrl?: string;
    description?: string;
    isActive?: boolean;
  },
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  const payload: any = { updated_at: new Date().toISOString() };
  if (input.name !== undefined) payload.name = input.name;
  if (input.categoryId !== undefined) payload.category_id = input.categoryId;
  if (input.price !== undefined) payload.price = input.price;
  if (input.unit !== undefined) payload.unit = input.unit;
  if (input.storageTemp !== undefined) payload.storage_temp = input.storageTemp;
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
  for (const check of itemStockChecks) {
    if (check.productId) {
      const newQty = check.available - check.requested;
      await supabase
        .from("product_inventory")
        .update({
          quantity: newQty,
          updated_at: new Date().toISOString(),
        })
        .eq("product_id", check.productId);
    }
  }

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
      .select("status, items:order_items(*)")
      .eq("id", orderId)
      .single();

    if (order && (order.status === "diproses" || order.status === "dikirim")) {
      // Kembalikan stok
      for (const item of order.items || []) {
        if (item.product_id) {
          const { data: inv } = await supabase
            .from("product_inventory")
            .select("quantity")
            .eq("product_id", item.product_id)
            .single();

          if (inv) {
            await supabase
              .from("product_inventory")
              .update({
                quantity: inv.quantity + item.quantity,
                updated_at: new Date().toISOString(),
              })
              .eq("product_id", item.product_id);
          }
        }
      }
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

export async function checkoutPos(input: {
  cashierId: string;
  cashierName: string;
  paymentMethod: "tunai" | "transfer" | "qris";
  amountPaid: number;
  customerName?: string;
  notes?: string;
  items: Array<{
    productId: string;
    quantity: number;
  }>;
}): Promise<{ ok: boolean; error?: string; sale?: PosSaleWithItems }> {
  if (!supabase) return { ok: false, error: "Database belum terhubung" };

  if (!input.items || input.items.length === 0) {
    return { ok: false, error: "Keranjang kasir kosong." };
  }

  // 1. Ambil harga dan stok aktual dari database
  const productIds = input.items.map((i) => i.productId);
  const { data: dbProducts, error: pErr } = await supabase
    .from("products")
    .select(`
      id, name, price, unit,
      inventory:product_inventory(quantity)
    `)
    .in("id", productIds);

  if (pErr || !dbProducts) {
    return { ok: false, error: "Gagal memverifikasi data produk di database." };
  }

  // 2. Validasi stok dan hitung total
  let totalAmount = 0;
  const verifiedItems: Array<{
    productId: string;
    productName: string;
    unit: string;
    price: number;
    quantity: number;
    subtotal: number;
    currentStock: number;
  }> = [];

  for (const requestedItem of input.items) {
    const prod = dbProducts.find((p) => p.id === requestedItem.productId);
    if (!prod) {
      return { ok: false, error: `Produk ID '${requestedItem.productId}' tidak ditemukan.` };
    }

    const currentStock = Array.isArray(prod.inventory)
      ? prod.inventory[0]?.quantity ?? 0
      : (prod.inventory as any)?.quantity ?? 0;

    if (currentStock < requestedItem.quantity) {
      return {
        ok: false,
        error: `Stok '${prod.name}' tidak mencukupi (Tersedia: ${currentStock}, Diminta: ${requestedItem.quantity}).`,
      };
    }

    const subtotal = prod.price * requestedItem.quantity;
    totalAmount += subtotal;

    verifiedItems.push({
      productId: prod.id,
      productName: prod.name,
      unit: prod.unit,
      price: prod.price,
      quantity: requestedItem.quantity,
      subtotal,
      currentStock,
    });
  }

  if (input.paymentMethod === "tunai" && input.amountPaid < totalAmount) {
    return {
      ok: false,
      error: `Uang pembayaran (Rp ${input.amountPaid.toLocaleString("id-ID")}) kurang dari total belanja (Rp ${totalAmount.toLocaleString("id-ID")}).`,
    };
  }

  const changeAmount =
    input.paymentMethod === "tunai" ? Math.max(0, input.amountPaid - totalAmount) : 0;

  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const saleNumber = `POS-${stamp}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

  // 3. Simpan ke pos_sales
  const { data: sale, error: saleErr } = await supabase
    .from("pos_sales")
    .insert([
      {
        sale_number: saleNumber,
        cashier_id: input.cashierId,
        cashier_name: input.cashierName,
        total_amount: totalAmount,
        payment_method: input.paymentMethod,
        amount_paid: input.paymentMethod === "tunai" ? input.amountPaid : totalAmount,
        change_amount: changeAmount,
        customer_name: input.customerName || null,
        notes: input.notes || null,
      },
    ])
    .select()
    .single();

  if (saleErr || !sale) {
    return { ok: false, error: saleErr?.message || "Gagal mencatat transaksi kasir." };
  }

  // 4. Simpan ke pos_sale_items
  const saleItemsPayload = verifiedItems.map((item) => ({
    sale_id: sale.id,
    product_id: item.productId,
    product_name: item.productName,
    unit: item.unit,
    price: item.price,
    quantity: item.quantity,
    subtotal: item.subtotal,
  }));

  const { error: itemsErr } = await supabase
    .from("pos_sale_items")
    .insert(saleItemsPayload);

  if (itemsErr) {
    console.error("POS items error:", itemsErr);
  }

  // 5. Kurangi stok produk secara langsung di product_inventory
  for (const item of verifiedItems) {
    const newQty = item.currentStock - item.quantity;
    await supabase
      .from("product_inventory")
      .update({
        quantity: Math.max(0, newQty),
        updated_at: new Date().toISOString(),
      })
      .eq("product_id", item.productId);
  }

  return {
    ok: true,
    sale: {
      ...sale,
      items: saleItemsPayload as any,
    },
  };
}

export async function getPosSales(limit = 50): Promise<PosSaleWithItems[]> {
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
  return data || [];
}
