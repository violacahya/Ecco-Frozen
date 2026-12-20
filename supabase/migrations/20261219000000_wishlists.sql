-- ==============================================================
-- ECCO FROZEN FOOD — WISHLIST & FAVORITE PRODUCTS
-- Menyimpan daftar produk favorit per pelanggan terautentikasi.
-- Jalankan di Supabase SQL Editor (atau `supabase db push`).
--
-- Catatan verifikasi skema:
-- - auth.users.id       : uuid (supabase/migrations/20261217000000_customer_auth_accounts.sql)
-- - public.products.id  : uuid (diverifikasi dari 20261215000000_pos_frozen_complete.sql:
--                         v_product_id uuid, pos_sale_items.product_id uuid,
--                         product_inventory.product_id uuid)
-- ==============================================================

create extension if not exists pgcrypto;

-- --------------------------------------------------------------
-- 1. TABEL WISHLISTS
-- --------------------------------------------------------------
create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint wishlists_user_product_unique unique (user_id, product_id)
);

create index if not exists idx_wishlists_user_id
  on public.wishlists (user_id, created_at desc);

create index if not exists idx_wishlists_product_id
  on public.wishlists (product_id);

-- --------------------------------------------------------------
-- 2. HELPER: pastikan pengguna bertipe customer (jika profil ada)
-- --------------------------------------------------------------
-- Catatan: Menggunakan fungsi existing public.current_user_role()
-- dari migrasi 20261217000000_customer_auth_accounts.sql.

-- --------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS)
--    - Hanya pengguna authenticated dengan role customer yang dapat
--      membaca, menambahkan, dan menghapus wishlist miliknya sendiri.
--    - Customer A tidak pernah bisa melihat atau memodifikasi wishlist Customer B.
--    - Tidak ada akses untuk role anon.
-- --------------------------------------------------------------
alter table public.wishlists enable row level security;

drop policy if exists "wishlists_select_own" on public.wishlists;
create policy "wishlists_select_own"
  on public.wishlists for select
  to authenticated
  using (
    auth.uid() = user_id
    and coalesce(public.current_user_role(), 'customer') = 'customer'
  );

drop policy if exists "wishlists_insert_own" on public.wishlists;
create policy "wishlists_insert_own"
  on public.wishlists for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and coalesce(public.current_user_role(), 'customer') = 'customer'
  );

drop policy if exists "wishlists_delete_own" on public.wishlists;
create policy "wishlists_delete_own"
  on public.wishlists for delete
  to authenticated
  using (
    auth.uid() = user_id
    and coalesce(public.current_user_role(), 'customer') = 'customer'
  );

revoke all on public.wishlists from anon;
grant select, insert, delete on public.wishlists to authenticated;
