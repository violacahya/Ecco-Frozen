import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Memeriksa apakah konfigurasi environment variables Supabase sudah terisi.
 */
export function isSupabaseConfigured(): boolean {
  // Mode demo (localStorage) adalah default. Supabase hanya diaktifkan
  // secara eksplisit lewat NEXT_PUBLIC_ENABLE_SUPABASE=true.
  const enabled = process.env.NEXT_PUBLIC_ENABLE_SUPABASE === "true";
  if (!enabled) return false;
  return Boolean(
    supabaseUrl &&
      supabaseKey &&
      !supabaseKey.includes("masukkan_") &&
      supabaseUrl.startsWith("http"),
  );
}

let browserClient: SupabaseClient | null = null;

/**
 * Mengembalikan Supabase Client singleton untuk digunakan di browser (Client Component).
 * Jika environment variable belum diisi, fungsi ini mengembalikan null dan memberikan peringatan di konsol
 * agar aplikasi tidak crash seketika.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    if (typeof window !== "undefined") {
      console.warn(
        "[Ecco Supabase] Environment variables belum dikonfigurasi. Silakan isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY di .env.local.",
      );
    }
    return null;
  }

  if (!browserClient) {
    browserClient = createSupabaseClient(supabaseUrl!, supabaseKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }

  return browserClient;
}

/**
 * Shortcut client untuk kemudahan impor langsung.
 */
export const supabase = isSupabaseConfigured()
  ? createSupabaseClient(supabaseUrl!, supabaseKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
