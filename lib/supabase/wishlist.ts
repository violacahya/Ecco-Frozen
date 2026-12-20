import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "./client";
import { getProductById } from "./service";
import type {
  ProductWithInventory,
  WishlistItemWithProduct,
  WishlistRow,
} from "./database.types";

/**
 * Layanan Wishlist & Favorite Products.
 *
 * - Saat Supabase aktif (NEXT_PUBLIC_ENABLE_SUPABASE=true + URL/key valid):
 *   data disimpan di tabel `public.wishlists` dan dilindungi Row Level Security.
 *   Identitas pengguna selalu diverifikasi melalui `client.auth.getUser()`
 *   (tidak pernah menerima `user_id` dari parameter input bebas).
 * - Saat Supabase belum dikonfigurasi, aplikasi berjalan dalam mode demo yang
 *   sama seperti fitur lain (localStorage). Data wishlist tetap dipisahkan per
 *   akun pelanggan yang sedang login dan tetap ada setelah logout/login.
 */

export const WISHLIST_LOGIN_REQUIRED_MSG =
  "Silakan masuk sebagai pelanggan terlebih dahulu untuk menggunakan fitur Wishlist.";

export const WISHLIST_SESSION_EXPIRED_MSG =
  "Sesi login Anda telah berakhir atau belum terhubung ke autentikasi Supabase. Silakan masuk kembali untuk mengakses wishlist.";

const DEMO_WISHLIST_KEY = "ecco_demo_wishlists_v1";

export interface WishlistResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
  requiresLogin?: boolean;
  sessionExpired?: boolean;
  alreadyExists?: boolean;
}

export function isWishlistBackendAvailable(): boolean {
  return isSupabaseConfigured() || typeof window !== "undefined";
}

/* ============================================================== */
/* Util error Supabase                                            */
/* ============================================================== */

function isAuthExpiredError(error: { code?: string; message?: string; status?: number } | null): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  const code = (error.code ?? "").toUpperCase();
  return (
    error.status === 401 ||
    code === "PGRST301" ||
    code === "PGRST302" ||
    msg.includes("jwt expired") ||
    msg.includes("invalid jwt") ||
    msg.includes("auth session missing") ||
    msg.includes("session expired") ||
    msg.includes("refresh_token_not_found")
  );
}

function translateWishlistError(
  error: { code?: string; message?: string; status?: number } | null,
  fallback: string,
): string {
  if (!error) return fallback;
  const code = (error.code ?? "").toUpperCase();
  const msg = (error.message ?? "").toLowerCase();

  if (code === "42P01" || msg.includes("does not exist")) {
    return "Tabel wishlist belum tersedia di database Supabase. Silakan jalankan migrasi SQL terlebih dahulu.";
  }
  if (code === "42501" || msg.includes("permission denied") || msg.includes("row-level security")) {
    return "Akses ditolak. Fitur Wishlist hanya tersedia untuk akun customer yang sedang login.";
  }
  if (code === "23503") {
    return "Produk tidak ditemukan di database sehingga tidak dapat ditambahkan ke wishlist.";
  }
  if (code === "22P02") {
    return "ID produk tidak valid untuk database Supabase.";
  }
  return error.message || fallback;
}

function normalizeProduct(raw: any): ProductWithInventory | null {
  if (!raw || typeof raw !== "object") return null;
  const category = Array.isArray(raw.category) ? raw.category[0] ?? null : raw.category ?? null;
  const inventory = Array.isArray(raw.inventory) ? raw.inventory[0] ?? null : raw.inventory ?? null;
  const stock = inventory && typeof inventory.quantity === "number" ? inventory.quantity : Number(inventory?.quantity ?? 0) || 0;
  return {
    ...raw,
    price: Number(raw.price ?? 0) || 0,
    is_active: Boolean(raw.is_active),
    category,
    inventory,
    stock,
  };
}

/* ============================================================== */
/* Mode demo (localStorage) — fallback saat Supabase belum aktif  */
/* ============================================================== */

function readDemoWishlistRows(): WishlistRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DEMO_WISHLIST_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (row): row is WishlistRow =>
        Boolean(row) &&
        typeof row === "object" &&
        typeof (row as WishlistRow).id === "string" &&
        typeof (row as WishlistRow).user_id === "string" &&
        typeof (row as WishlistRow).product_id === "string" &&
        typeof (row as WishlistRow).created_at === "string",
    );
  } catch {
    return [];
  }
}

function writeDemoWishlistRows(rows: WishlistRow[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(DEMO_WISHLIST_KEY, JSON.stringify(rows));
    return true;
  } catch {
    return false;
  }
}

function demoWishlistId(): string {
  return `wsh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Hapus seluruh data wishlist mode demo (dipakai oleh "Reset Data Demo"). */
export function clearDemoWishlistStorage(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEMO_WISHLIST_KEY);
  } catch {
    // Abaikan bila penyimpanan browser tidak tersedia.
  }
}

async function getWishlistItemsDemo(
  demoUserId: string,
): Promise<WishlistResult<WishlistItemWithProduct[]>> {
  const rows = readDemoWishlistRows()
    .filter((row) => row.user_id === demoUserId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const items = await Promise.all(
    rows.map(async (row): Promise<WishlistItemWithProduct> => ({
      ...row,
      product: await getProductById(row.product_id),
    })),
  );
  return { ok: true, data: items };
}

async function addToWishlistDemo(
  productId: string,
  demoUserId?: string,
): Promise<WishlistResult<WishlistRow>> {
  if (!demoUserId) {
    return { ok: false, requiresLogin: true, error: WISHLIST_LOGIN_REQUIRED_MSG };
  }

  // Pastikan produk benar-benar ada di katalog (bukan ID asal-asalan).
  const product = await getProductById(productId);
  if (!product) {
    return { ok: false, error: "Produk tidak ditemukan di katalog." };
  }

  const rows = readDemoWishlistRows();
  const existing = rows.find(
    (row) => row.user_id === demoUserId && row.product_id === productId,
  );
  // Cegah produk yang sama tersimpan berulang kali untuk akun yang sama.
  if (existing) return { ok: true, alreadyExists: true, data: existing };

  const row: WishlistRow = {
    id: demoWishlistId(),
    user_id: demoUserId,
    product_id: productId,
    created_at: new Date().toISOString(),
  };
  if (!writeDemoWishlistRows([row, ...rows])) {
    return { ok: false, error: "Gagal menyimpan wishlist ke penyimpanan browser." };
  }
  return { ok: true, data: row };
}

function removeFromWishlistDemo(
  productId: string,
  demoUserId?: string,
): WishlistResult {
  if (!demoUserId) {
    return { ok: false, requiresLogin: true, error: WISHLIST_LOGIN_REQUIRED_MSG };
  }
  const rows = readDemoWishlistRows();
  const next = rows.filter(
    (row) => !(row.user_id === demoUserId && row.product_id === productId),
  );
  if (next.length !== rows.length && !writeDemoWishlistRows(next)) {
    return { ok: false, error: "Gagal menghapus produk dari penyimpanan browser." };
  }
  return { ok: true };
}

/* ============================================================== */
/* Mode Supabase (database utama)                                 */
/* ============================================================== */

async function requireAuthenticatedClient(): Promise<
  | { ok: true; client: SupabaseClient; userId: string }
  | { ok: false; error: string; requiresLogin?: boolean; sessionExpired?: boolean }
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      requiresLogin: true,
      error: WISHLIST_LOGIN_REQUIRED_MSG,
    };
  }

  const client = getSupabaseBrowserClient();
  if (!client) {
    return {
      ok: false,
      error: "Layanan database Supabase tidak tersedia. Silakan coba lagi.",
    };
  }

  try {
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) {
      return {
        ok: false,
        sessionExpired: true,
        error: WISHLIST_SESSION_EXPIRED_MSG,
      };
    }
    return { ok: true, client, userId: data.user.id };
  } catch {
    return {
      ok: false,
      sessionExpired: true,
      error: WISHLIST_SESSION_EXPIRED_MSG,
    };
  }
}

async function getWishlistItemsSupabase(): Promise<WishlistResult<WishlistItemWithProduct[]>> {
  const auth = await requireAuthenticatedClient();
  if (!auth.ok) {
    return {
      ok: false,
      error: auth.error,
      requiresLogin: auth.requiresLogin,
      sessionExpired: auth.sessionExpired,
    };
  }

  const { client, userId } = auth;

  const { data, error } = await client
    .from("wishlists")
    .select(`
      id,
      user_id,
      product_id,
      created_at,
      product:products(
        *,
        category:categories(*),
        inventory:product_inventory(*)
      )
    `)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (!error && data) {
    const items: WishlistItemWithProduct[] = (data as any[]).map((row) => ({
      id: row.id,
      user_id: row.user_id,
      product_id: row.product_id,
      created_at: row.created_at,
      product: normalizeProduct(Array.isArray(row.product) ? row.product[0] : row.product),
    }));
    return { ok: true, data: items };
  }

  if (isAuthExpiredError(error)) {
    return { ok: false, sessionExpired: true, error: WISHLIST_SESSION_EXPIRED_MSG };
  }

  // Fallback jika relasi product_inventory dibatasi RLS, tetap gunakan data real dari Supabase.
  const fallbackRes = await client
    .from("wishlists")
    .select(`
      id,
      user_id,
      product_id,
      created_at,
      product:products(*, category:categories(*))
    `)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (!fallbackRes.error && fallbackRes.data) {
    const items: WishlistItemWithProduct[] = (fallbackRes.data as any[]).map((row) => ({
      id: row.id,
      user_id: row.user_id,
      product_id: row.product_id,
      created_at: row.created_at,
      product: normalizeProduct(Array.isArray(row.product) ? row.product[0] : row.product),
    }));
    return { ok: true, data: items };
  }

  const finalError = fallbackRes.error ?? error;
  if (isAuthExpiredError(finalError)) {
    return { ok: false, sessionExpired: true, error: WISHLIST_SESSION_EXPIRED_MSG };
  }

  return {
    ok: false,
    error: translateWishlistError(finalError, "Gagal memuat daftar wishlist dari database."),
  };
}

async function addToWishlistSupabase(
  productId: string,
): Promise<WishlistResult<WishlistRow>> {
  const auth = await requireAuthenticatedClient();
  if (!auth.ok) {
    return {
      ok: false,
      error: auth.error,
      requiresLogin: auth.requiresLogin,
      sessionExpired: auth.sessionExpired,
    };
  }

  const { client, userId } = auth;

  const { data, error } = await client
    .from("wishlists")
    .insert({
      user_id: userId,
      product_id: productId,
    })
    .select("id, user_id, product_id, created_at")
    .single();

  if (error) {
    // Unique constraint (user_id, product_id): produk sudah ada di wishlist.
    if (error.code === "23505") {
      return { ok: true, alreadyExists: true };
    }
    if (isAuthExpiredError(error)) {
      return { ok: false, sessionExpired: true, error: WISHLIST_SESSION_EXPIRED_MSG };
    }
    return {
      ok: false,
      error: translateWishlistError(error, "Gagal menambahkan produk ke wishlist."),
    };
  }

  return { ok: true, data: data as WishlistRow };
}

async function removeFromWishlistSupabase(
  productId: string,
): Promise<WishlistResult> {
  const auth = await requireAuthenticatedClient();
  if (!auth.ok) {
    return {
      ok: false,
      error: auth.error,
      requiresLogin: auth.requiresLogin,
      sessionExpired: auth.sessionExpired,
    };
  }

  const { client, userId } = auth;

  const { error } = await client
    .from("wishlists")
    .delete()
    .eq("user_id", userId)
    .eq("product_id", productId);

  if (error) {
    if (isAuthExpiredError(error)) {
      return { ok: false, sessionExpired: true, error: WISHLIST_SESSION_EXPIRED_MSG };
    }
    return {
      ok: false,
      error: translateWishlistError(error, "Gagal menghapus produk dari wishlist."),
    };
  }

  return { ok: true };
}

/* ============================================================== */
/* API publik                                                     */
/* ============================================================== */

export async function getWishlistItems(
  demoUserId?: string,
): Promise<WishlistResult<WishlistItemWithProduct[]>> {
  if (!isSupabaseConfigured()) {
    if (!demoUserId) {
      return { ok: false, requiresLogin: true, error: WISHLIST_LOGIN_REQUIRED_MSG };
    }
    return getWishlistItemsDemo(demoUserId);
  }
  return getWishlistItemsSupabase();
}

export async function addToWishlist(
  productId: string,
  demoUserId?: string,
): Promise<WishlistResult<WishlistRow>> {
  const cleanProductId = productId.trim();
  if (!cleanProductId) {
    return { ok: false, error: "ID produk tidak valid." };
  }

  if (!isSupabaseConfigured()) {
    return addToWishlistDemo(cleanProductId, demoUserId);
  }
  return addToWishlistSupabase(cleanProductId);
}

export async function removeFromWishlist(
  productId: string,
  demoUserId?: string,
): Promise<WishlistResult> {
  const cleanProductId = productId.trim();
  if (!cleanProductId) {
    return { ok: false, error: "ID produk tidak valid." };
  }

  if (!isSupabaseConfigured()) {
    return removeFromWishlistDemo(cleanProductId, demoUserId);
  }
  return removeFromWishlistSupabase(cleanProductId);
}
