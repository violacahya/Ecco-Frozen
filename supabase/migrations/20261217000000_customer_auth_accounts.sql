-- ==============================================================
-- ECCO FROZEN FOOD — AKUN PELANGGAN LINTAS PERANGKAT
-- Profil pengguna + data pelanggan CRM yang tersimpan di Supabase
-- (bukan localStorage) sehingga akun hasil pendaftaran dapat login
-- dari perangkat mana pun.
-- Jalankan di Supabase SQL Editor (atau `supabase db push`).
-- ==============================================================

create extension if not exists pgcrypto;

-- --------------------------------------------------------------
-- 1. TABEL PROFIL PENGGUNA (1 baris per akun auth.users)
-- --------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  role text not null default 'customer' check (role in ('admin', 'staff', 'customer')),
  full_name text not null default '',
  phone text,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_profiles_email_lower
  on public.profiles (lower(email));

-- --------------------------------------------------------------
-- 2. TABEL PELANGGAN CRM (pendaftar portal pelanggan)
-- --------------------------------------------------------------
create table if not exists public.crm_customers (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  company text not null default '',
  email text not null default '',
  phone text not null default '',
  city text not null default 'Kota Semarang',
  address text,
  segment text not null default 'retail'
    check (segment in ('distributor', 'retail', 'horeca', 'industri')),
  status text not null default 'aktif'
    check (status in ('aktif', 'prospek', 'nonaktif')),
  value numeric(14, 2) not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_customers_email_lower
  on public.crm_customers (lower(email));

-- --------------------------------------------------------------
-- 3. TRIGGER: buat profil + pelanggan otomatis saat pendaftaran
--    (pendaftaran tetap tersimpan meski verifikasi email aktif)
-- --------------------------------------------------------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_name text;
  v_phone text;
begin
  v_role := coalesce(nullif(new.raw_user_meta_data ->> 'role', ''), 'customer');
  if v_role not in ('admin', 'staff', 'customer') then
    v_role := 'customer';
  end if;

  v_name := coalesce(
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );
  v_phone := nullif(new.raw_user_meta_data ->> 'phone', '');

  insert into public.profiles (id, email, role, full_name, phone, title)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    v_role,
    v_name,
    v_phone,
    nullif(new.raw_user_meta_data ->> 'title', '')
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = case when excluded.full_name <> '' then excluded.full_name else public.profiles.full_name end,
    phone = coalesce(excluded.phone, public.profiles.phone),
    updated_at = now();

  if v_role = 'customer' then
    insert into public.crm_customers (
      id, name, company, email, phone, city, address, segment, status, value, notes
    )
    values (
      new.id,
      v_name,
      coalesce(nullif(new.raw_user_meta_data ->> 'company', ''), ''),
      lower(coalesce(new.email, '')),
      coalesce(v_phone, ''),
      coalesce(nullif(new.raw_user_meta_data ->> 'city', ''), 'Kota Semarang'),
      nullif(new.raw_user_meta_data ->> 'address', ''),
      'retail',
      'aktif',
      0,
      'Terdaftar melalui form pendaftaran pelanggan.'
    )
    on conflict (id) do update set
      name = excluded.name,
      email = excluded.email,
      phone = excluded.phone,
      city = excluded.city,
      address = excluded.address,
      updated_at = now();
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- --------------------------------------------------------------
-- 4. HELPER: peran pengguna yang sedang login
-- --------------------------------------------------------------
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

-- --------------------------------------------------------------
-- 5. ROW LEVEL SECURITY
--    - Pengguna hanya bisa membaca/mengubah data miliknya sendiri.
--    - Admin/Staff dapat membaca seluruh profil & pelanggan CRM.
-- --------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.crm_customers enable row level security;

drop policy if exists "profiles_select_own_or_staff" on public.profiles;
create policy "profiles_select_own_or_staff"
  on public.profiles for select
  using (auth.uid() = id or public.current_user_role() in ('admin', 'staff'));

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id or public.current_user_role() in ('admin', 'staff'));

drop policy if exists "profiles_update_own_or_staff" on public.profiles;
create policy "profiles_update_own_or_staff"
  on public.profiles for update
  using (auth.uid() = id or public.current_user_role() in ('admin', 'staff'));

drop policy if exists "crm_customers_select_own_or_staff" on public.crm_customers;
create policy "crm_customers_select_own_or_staff"
  on public.crm_customers for select
  using (
    auth.uid() = id
    or lower(auth.jwt() ->> 'email') = lower(email)
    or public.current_user_role() in ('admin', 'staff')
  );

drop policy if exists "crm_customers_insert_own_or_staff" on public.crm_customers;
create policy "crm_customers_insert_own_or_staff"
  on public.crm_customers for insert
  with check (auth.uid() = id or public.current_user_role() in ('admin', 'staff'));

drop policy if exists "crm_customers_update_own_or_staff" on public.crm_customers;
create policy "crm_customers_update_own_or_staff"
  on public.crm_customers for update
  using (
    auth.uid() = id
    or lower(auth.jwt() ->> 'email') = lower(email)
    or public.current_user_role() in ('admin', 'staff')
  );

grant select, insert, update on public.profiles to anon, authenticated;
grant select, insert, update on public.crm_customers to anon, authenticated;
