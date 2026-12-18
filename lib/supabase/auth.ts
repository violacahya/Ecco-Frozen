import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "./client";
import type { Customer, Role, User } from "../types";
import { BUSINESS } from "../business";

/**
 * Autentikasi akun lintas perangkat berbasis Supabase Auth.
 *
 * Akun yang dibuat pelanggan TIDAK lagi hanya disimpan di localStorage browser
 * (yang bersifat per-perangkat). Dengan Supabase aktif:
 * - kredensial (email + kata sandi) disimpan & diverifikasi oleh Supabase Auth
 *   (kata sandi di-hash di server, bukan plaintext di browser),
 * - profil & data pelanggan disimpan di tabel `profiles` dan `crm_customers`,
 *   dengan salinan metadata di `user_metadata` sebagai cadangan,
 * - sesi dipulihkan dari Supabase saat aplikasi dibuka.
 *
 * Bila Supabase belum dikonfigurasi, aplikasi tetap berjalan dalam mode demo
 * lokal (localStorage) seperti sebelumnya.
 */

export interface RemoteAuthResult {
  ok: boolean;
  error?: string;
  user?: User;
  customer?: Customer;
  /** true bila pendaftaran berhasil tetapi pengguna harus verifikasi email dulu. */
  needsEmailVerification?: boolean;
}

export interface RemoteAccount {
  user: User;
  customer?: Customer;
}

export interface RemoteAccountSnapshot {
  users: User[];
  customers: Customer[];
  sessionAccount: RemoteAccount | null;
}

type AuthUserLike = {
  id: string;
  email?: string | null;
  created_at?: string;
  user_metadata?: Record<string, unknown>;
};

type ProfileRecord = {
  id?: string;
  email?: string | null;
  role?: string | null;
  full_name?: string | null;
  phone?: string | null;
  title?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

type CustomerRecord = {
  id?: string;
  name?: string | null;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  address?: string | null;
  segment?: string | null;
  status?: string | null;
  value?: number | null;
  notes?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

/** true bila Supabase aktif dan siap dipakai untuk autentikasi. */
export function isRemoteAuthAvailable(): boolean {
  return isSupabaseConfigured();
}

function asRole(value: unknown): Role {
  return value === "admin" || value === "staff" || value === "customer" ? value : "customer";
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function translateAuthError(message?: string): string {
  const raw = (message ?? "").trim();
  const lower = raw.toLowerCase();
  if (
    lower.includes("already registered") ||
    lower.includes("already been registered") ||
    lower.includes("user already exists") ||
    lower.includes("email exists")
  ) {
    return "Email sudah terdaftar. Silakan gunakan email lain atau masuk.";
  }
  if (lower.includes("invalid login credentials") || lower.includes("invalid credentials")) {
    return "Email atau kata sandi tidak sesuai.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email belum diverifikasi. Silakan cek inbox email Anda lalu coba masuk lagi.";
  }
  if (lower.includes("password should be at least") || lower.includes("password is too short")) {
    return "Kata sandi minimal 6 karakter.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Terlalu banyak percobaan. Silakan coba lagi beberapa saat lagi.";
  }
  if (lower.includes("unable to validate email") || lower.includes("invalid email")) {
    return "Format email tidak valid.";
  }
  return raw || "Terjadi kesalahan autentikasi.";
}

function buildCustomer(
  authUser: AuthUserLike,
  meta: Record<string, unknown>,
  profile?: ProfileRecord | null,
  customerRow?: CustomerRecord | null,
): Customer {
  const stamp = authUser.created_at || new Date().toISOString();
  const fallbackName =
    asString(meta.full_name) ||
    asString(authUser.email ? authUser.email.split("@")[0] : "") ||
    "Pelanggan";
  const name = asString(customerRow?.name) || asString(profile?.full_name) || fallbackName;
  const email = (
    asString(customerRow?.email) ||
    asString(profile?.email) ||
    asString(authUser.email)
  ).toLowerCase();
  return {
    id: asString(customerRow?.id, authUser.id),
    name,
    company:
      asString(customerRow?.company) ||
      asString(meta.company) ||
      `Pelanggan ${BUSINESS.brandName}`,
    email,
    phone:
      asString(customerRow?.phone) || asString(profile?.phone) || asString(meta.phone),
    city: asString(customerRow?.city) || asString(meta.city) || "Kota Semarang",
    address:
      asString(customerRow?.address) || asString(meta.address) || undefined,
    segment: (customerRow?.segment as Customer["segment"]) ?? "retail",
    status: (customerRow?.status as Customer["status"]) ?? "aktif",
    value: Number(customerRow?.value ?? 0) || 0,
    notes:
      asString(customerRow?.notes) ||
      "Terdaftar melalui form pendaftaran pelanggan.",
    createdAt: asString(customerRow?.created_at) || stamp,
    updatedAt: asString(customerRow?.updated_at) || stamp,
  };
}

function buildUser(
  authUser: AuthUserLike,
  meta: Record<string, unknown>,
  profile?: ProfileRecord | null,
  customer?: Customer | null,
): User {
  const role = asRole(profile?.role ?? meta.role);
  const stamp = authUser.created_at || new Date().toISOString();
  const name =
    asString(profile?.full_name) ||
    asString(meta.full_name) ||
    asString(customer?.name) ||
    asString(authUser.email ? authUser.email.split("@")[0] : "") ||
    "Pengguna";
  return {
    id: authUser.id,
    name,
    email: (
      asString(profile?.email) || asString(authUser.email) || asString(customer?.email)
    ).toLowerCase(),
    // Kata sandi tidak disimpan di sisi klien untuk akun Supabase Auth.
    password: "",
    role,
    title:
      asString(profile?.title) ||
      (role === "customer"
        ? `Pelanggan ${BUSINESS.brandName}`
        : `Tim ${BUSINESS.brandName}`),
    phone:
      asString(profile?.phone) ||
      asString(meta.phone) ||
      (customer?.phone ? customer.phone : undefined),
    customerId: role === "customer" ? customer?.id ?? authUser.id : undefined,
    createdAt: asString(profile?.created_at) || stamp,
  };
}

async function fetchProfileRow(
  client: SupabaseClient,
  authUser: AuthUserLike,
): Promise<ProfileRecord | null> {
  try {
    const { data, error } = await client
      .from("profiles")
      .select("*")
      .eq("id", authUser.id)
      .maybeSingle();
    if (error) {
      console.warn("[Ecco Auth] Gagal membaca tabel profiles:", error.message);
      return null;
    }
    return (data as ProfileRecord | null) ?? null;
  } catch (error) {
    console.warn("[Ecco Auth] Gagal membaca tabel profiles:", error);
    return null;
  }
}

async function fetchCustomerRow(
  client: SupabaseClient,
  authUser: AuthUserLike,
): Promise<CustomerRecord | null> {
  try {
    const byId = await client
      .from("crm_customers")
      .select("*")
      .eq("id", authUser.id)
      .maybeSingle();
    if (byId.error) {
      console.warn("[Ecco Auth] Gagal membaca tabel crm_customers:", byId.error.message);
      return null;
    }
    if (byId.data) return byId.data as CustomerRecord;

    const email = (authUser.email ?? "").trim().toLowerCase();
    if (!email) return null;
    const byEmail = await client
      .from("crm_customers")
      .select("*")
      .ilike("email", email)
      .maybeSingle();
    if (byEmail.error) {
      console.warn("[Ecco Auth] Gagal mencari crm_customers by email:", byEmail.error.message);
      return null;
    }
    return (byEmail.data as CustomerRecord | null) ?? null;
  } catch (error) {
    console.warn("[Ecco Auth] Gagal membaca tabel crm_customers:", error);
    return null;
  }
}

async function hydrateRemoteAccount(
  client: SupabaseClient,
  authUser: AuthUserLike,
): Promise<RemoteAccount> {
  const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const [profile, customerRow] = await Promise.all([
    fetchProfileRow(client, authUser),
    fetchCustomerRow(client, authUser),
  ]);
  const role = asRole(profile?.role ?? meta.role);
  const customer = role === "customer" ? buildCustomer(authUser, meta, profile, customerRow) : undefined;
  const user = buildUser(authUser, meta, profile, customer);
  return { user, customer };
}

async function persistRemoteRecords(
  client: SupabaseClient,
  authUser: AuthUserLike,
  input: { name: string; email: string; phone: string; address?: string },
): Promise<void> {
  const stamp = authUser.created_at || new Date().toISOString();
  try {
    const { error } = await client.from("profiles").upsert(
      {
        id: authUser.id,
        email: input.email,
        role: "customer",
        full_name: input.name,
        phone: input.phone,
        title: `Pelanggan ${BUSINESS.brandName}`,
      },
      { onConflict: "id" },
    );
    if (error) {
      console.warn("[Ecco Auth] Gagal menyimpan profil ke Supabase:", error.message);
    }
  } catch (error) {
    console.warn("[Ecco Auth] Gagal menyimpan profil ke Supabase:", error);
  }

  try {
    const { error } = await client.from("crm_customers").upsert(
      {
        id: authUser.id,
        name: input.name,
        company: `Pelanggan ${BUSINESS.brandName}`,
        email: input.email,
        phone: input.phone,
        city: "Kota Semarang",
        address: input.address?.trim() || null,
        segment: "retail",
        status: "aktif",
        value: 0,
        notes: "Terdaftar melalui form pendaftaran pelanggan.",
        created_at: stamp,
        updated_at: stamp,
      },
      { onConflict: "id" },
    );
    if (error) {
      console.warn("[Ecco Auth] Gagal menyimpan pelanggan ke Supabase:", error.message);
    }
  } catch (error) {
    console.warn("[Ecco Auth] Gagal menyimpan pelanggan ke Supabase:", error);
  }
}

/** Daftarkan akun pelanggan baru melalui Supabase Auth (tersimpan lintas perangkat). */
export async function signUpRemoteCustomer(input: {
  name: string;
  email: string;
  password: string;
  phone: string;
  address?: string;
}): Promise<RemoteAuthResult> {
  const client = getSupabaseBrowserClient();
  if (!client) {
    return { ok: false, error: "Supabase belum dikonfigurasi." };
  }

  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const phone = input.phone.trim();
  const address = input.address?.trim() || "";

  const { data, error } = await client.auth.signUp({
    email,
    password: input.password,
    options: {
      data: {
        full_name: name,
        phone,
        role: "customer",
        company: `Pelanggan ${BUSINESS.brandName}`,
        city: "Kota Semarang",
        address,
      },
    },
  });

  if (error) {
    return { ok: false, error: translateAuthError(error.message) };
  }

  const authUser = data.user as AuthUserLike | null;
  if (!authUser) {
    return { ok: false, error: "Pendaftaran gagal: data pengguna tidak diterima dari server." };
  }

  const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;

  // Bila konfirmasi email diaktifkan di Supabase, session belum tersedia sampai
  // email diverifikasi. Akun tetap tersimpan di server.
  if (!data.session) {
    return {
      ok: false,
      needsEmailVerification: true,
      error:
        "Pendaftaran berhasil. Silakan cek email Anda untuk verifikasi akun, lalu masuk kembali.",
    };
  }

  await persistRemoteRecords(client, authUser, { name, email, phone, address });

  const profile: ProfileRecord = {
    id: authUser.id,
    email,
    role: "customer",
    full_name: name,
    phone,
    title: `Pelanggan ${BUSINESS.brandName}`,
    created_at: authUser.created_at ?? new Date().toISOString(),
  };
  const customer = buildCustomer(authUser, meta, profile, {
    id: authUser.id,
    name,
    company: `Pelanggan ${BUSINESS.brandName}`,
    email,
    phone,
    city: "Kota Semarang",
    address: address || null,
    segment: "retail",
    status: "aktif",
    value: 0,
    notes: "Terdaftar melalui form pendaftaran pelanggan.",
  });
  const user = buildUser(authUser, meta, profile, customer);
  return { ok: true, user, customer };
}

async function ensureRemoteRecords(
  client: SupabaseClient,
  authUser: AuthUserLike,
): Promise<void> {
  const profile = await fetchProfileRow(client, authUser);
  const customerRow = await fetchCustomerRow(client, authUser);
  const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const email = asString(authUser.email).toLowerCase();
  if (!email) return;

  const name =
    asString(profile?.full_name) ||
    asString(meta.full_name) ||
    asString(customerRow?.name) ||
    email.split("@")[0];
  const phone =
    asString(profile?.phone) || asString(meta.phone) || asString(customerRow?.phone);
  const role = asRole(profile?.role ?? meta.role);

  // Akun pelanggan yang verifikasi emailnya sempat tertunda: lengkapi baris
  // profil & pelanggan saat login pertama agar datanya konsisten lintas perangkat.
  if (role === "customer" && (!profile || !customerRow)) {
    await persistRemoteRecords(client, authUser, {
      name,
      email,
      phone,
      address: asString(customerRow?.address) || asString(meta.address),
    });
  }
}

/**
 * Masuk melalui Supabase Auth. Mengembalikan data akun lengkap (user + customer)
 * yang siap digabungkan ke state aplikasi setelah berhasil.
 */
export async function signInRemoteAccount(
  email: string,
  password: string,
): Promise<RemoteAuthResult> {
  const client = getSupabaseBrowserClient();
  if (!client) {
    return { ok: false, error: "Supabase belum dikonfigurasi." };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error || !data.user) {
    return { ok: false, error: translateAuthError(error?.message) };
  }

  const authUser = data.user as AuthUserLike;
  await ensureRemoteRecords(client, authUser);
  const account = await hydrateRemoteAccount(client, authUser);
  return { ok: true, user: account.user, customer: account.customer };
}

/** Cari akun Supabase berdasarkan email (untuk validasi duplikat lintas perangkat). */
export async function remoteAccountExists(email: string): Promise<boolean> {
  const client = getSupabaseBrowserClient();
  if (!client) return false;
  try {
    const normalized = email.trim().toLowerCase();
    const { data, error } = await client
      .from("profiles")
      .select("id")
      .ilike("email", normalized)
      .maybeSingle();
    if (error) return false;
    return Boolean(data);
  } catch {
    return false;
  }
}

/**
 * Ambil seluruh akun & pelanggan dari Supabase serta pulihkan sesi login
 * Supabase (bila ada) agar akun yang dibuat di perangkat lain tetap dikenali.
 */
export async function fetchRemoteAccountSnapshot(): Promise<RemoteAccountSnapshot | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;

  // Muat sesi yang tersimpan lebih dulu supaya query daftar akun berjalan
  // dengan sesi Supabase yang aktif (bila pengguna sudah pernah masuk).
  let sessionAccount: RemoteAccount | null = null;
  try {
    const { data } = await client.auth.getSession();
    if (data.session?.user) {
      sessionAccount = await hydrateRemoteAccount(client, data.session.user as AuthUserLike);
    }
  } catch (error) {
    console.warn("[Ecco Auth] Gagal memulihkan sesi Supabase:", error);
  }

  const [usersResult, customersResult] = await Promise.all([
    (async () => {
      try {
        const { data, error } = await client
          .from("profiles")
          .select("*")
          .order("created_at", { ascending: true });
        if (error) {
          console.warn("[Ecco Auth] Gagal memuat daftar profiles:", error.message);
          return [];
        }
        return (data as ProfileRecord[] | null) ?? [];
      } catch (error) {
        console.warn("[Ecco Auth] Gagal memuat daftar profiles:", error);
        return [];
      }
    })(),
    (async () => {
      try {
        const { data, error } = await client
          .from("crm_customers")
          .select("*")
          .order("created_at", { ascending: true });
        if (error) {
          console.warn("[Ecco Auth] Gagal memuat daftar crm_customers:", error.message);
          return [];
        }
        return (data as CustomerRecord[] | null) ?? [];
      } catch (error) {
        console.warn("[Ecco Auth] Gagal memuat daftar crm_customers:", error);
        return [];
      }
    })(),
  ]);

  const customers: Customer[] = customersResult.map((row) => {
    const stamp = row.created_at || new Date().toISOString();
    return {
      id: asString(row.id, uidFallback()),
      name: asString(row.name, "Pelanggan"),
      company: asString(row.company, `Pelanggan ${BUSINESS.brandName}`),
      email: asString(row.email).toLowerCase(),
      phone: asString(row.phone),
      city: asString(row.city, "Kota Semarang"),
      address: asString(row.address) || undefined,
      segment: (row.segment as Customer["segment"]) ?? "retail",
      status: (row.status as Customer["status"]) ?? "aktif",
      value: Number(row.value ?? 0) || 0,
      notes: asString(row.notes),
      createdAt: stamp,
      updatedAt: row.updated_at || stamp,
    };
  });

  const users: User[] = usersResult.map((row) => {
    const role = asRole(row.role);
    const email = asString(row.email).toLowerCase();
    const linkedCustomer =
      customers.find((c) => c.id === row.id) ??
      customers.find((c) => c.email && c.email === email) ??
      null;
    return {
      id: asString(row.id, uidFallback()),
      name: asString(row.full_name, email.split("@")[0] || "Pengguna"),
      email,
      password: "",
      role,
      title: asString(row.title, `Tim ${BUSINESS.brandName}`),
      phone: asString(row.phone) || undefined,
      customerId: role === "customer" ? linkedCustomer?.id ?? asString(row.id) : undefined,
      createdAt: row.created_at || new Date().toISOString(),
    };
  });

  return { users, customers, sessionAccount };
}

/** Keluar dari sesi Supabase (selain menghapus sesi lokal). */
export async function signOutRemoteAccount(): Promise<void> {
  const client = getSupabaseBrowserClient();
  if (!client) return;
  try {
    await client.auth.signOut();
  } catch (error) {
    console.warn("[Ecco Auth] Gagal keluar dari sesi Supabase:", error);
  }
}

function uidFallback(): string {
  return `acc_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
