import type { FrozenProduct } from "./types";
import type { CategoryRow, ProductWithInventory } from "./supabase/database.types";

export function frozenToProductWithInventory(
  product: FrozenProduct,
  categories: CategoryRow[],
): ProductWithInventory {
  const now = new Date().toISOString();
  const category =
    categories.find(
      (cat) => cat.id === product.categoryId || cat.slug === product.category,
    ) ?? null;

  return {
    id: product.id,
    category_id: category?.id ?? null,
    name: product.name,
    slug: product.sku.toLowerCase(),
    sku: product.sku,
    barcode: product.barcode ?? null,
    description: product.description,
    price: product.price,
    cost_price: product.costPrice ?? null,
    unit: product.unit,
    storage_temp: product.storageTemp,
    expiry_date: product.expiryDate ?? null,
    batch_number: product.batchNumber ?? null,
    image_url: "",
    is_active: product.isActive ?? true,
    created_at: now,
    updated_at: now,
    inventory: {
      id: `inv_${product.id}`,
      product_id: product.id,
      quantity: product.stock,
      min_stock_alert: product.minStockAlert ?? 5,
      last_restocked_at: null,
      updated_at: now,
    },
    category,
    stock: product.stock,
  };
}
