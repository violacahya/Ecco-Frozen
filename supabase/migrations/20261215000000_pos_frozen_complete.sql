-- ==============================================================
-- ECCO FROZEN FOOD — MIGRASI LENGKAP MODUL KASIR POS, SHIFT,
-- KARTU STOK, PAJAK, DISKON, BARCODE, MODAL & KEDALUWARSA
-- Jalankan di Supabase SQL Editor (atau supabase db push).
-- ==============================================================

create extension if not exists pgcrypto;

-- --------------------------------------------------------------
-- 1. PRODUK: SKU, BARCODE, HARGA MODAL, KEDALUWARSA, BATCH
-- --------------------------------------------------------------
alter table public.products
  add column if not exists sku text,
  add column if not exists barcode text,
  add column if not exists cost_price numeric(14, 2),
  add column if not exists expiry_date date,
  add column if not exists batch_number text;

create index if not exists idx_products_barcode on public.products (barcode);
create index if not exists idx_products_sku on public.products (sku);
create index if not exists idx_products_expiry_date on public.products (expiry_date);

-- --------------------------------------------------------------
-- 2. SHIFT KASIR & KAS KECIL (PETTY CASH)
-- --------------------------------------------------------------
create table if not exists public.pos_shifts (
  id uuid primary key default gen_random_uuid(),
  shift_number text not null unique,
  cashier_id text not null,
  cashier_name text not null,
  opening_cash numeric(14, 2) not null default 0,
  closing_cash numeric(14, 2),
  expected_cash numeric(14, 2),
  difference numeric(14, 2),
  cash_sales numeric(14, 2) not null default 0,
  transfer_sales numeric(14, 2) not null default 0,
  qris_sales numeric(14, 2) not null default 0,
  petty_cash_in numeric(14, 2) not null default 0,
  petty_cash_out numeric(14, 2) not null default 0,
  status text not null default 'open' check (status in ('open', 'closed')),
  notes text,
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

create index if not exists idx_pos_shifts_cashier_status
  on public.pos_shifts (cashier_id, status);

create table if not exists public.pos_shift_cash_movements (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.pos_shifts (id) on delete cascade,
  cashier_id text not null,
  type text not null check (type in ('in', 'out')),
  amount numeric(14, 2) not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_pos_shift_cash_movements_shift
  on public.pos_shift_cash_movements (shift_id);

-- --------------------------------------------------------------
-- 3. KARTU STOK (STOCK MOVEMENT LOG)
-- --------------------------------------------------------------
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id text not null,
  product_name text not null,
  type text not null check (
    type in (
      'initial',
      'restock',
      'adjustment',
      'pos_sale',
      'pos_void',
      'online_order',
      'online_cancel'
    )
  ),
  quantity_change numeric(14, 2) not null default 0,
  stock_before numeric(14, 2) not null default 0,
  stock_after numeric(14, 2) not null default 0,
  reference_id text,
  reference_number text,
  notes text,
  created_by text,
  created_at timestamptz not null default now()
);

create index if not exists idx_stock_movements_product
  on public.stock_movements (product_id, created_at desc);
create index if not exists idx_stock_movements_created
  on public.stock_movements (created_at desc);

-- --------------------------------------------------------------
-- 4. POS SALES: SUBTOTAL, DISKON, PPN, STATUS, SHIFT, VOID, WA
-- --------------------------------------------------------------
alter table public.pos_sales
  add column if not exists subtotal numeric(14, 2) not null default 0,
  add column if not exists discount_amount numeric(14, 2) not null default 0,
  add column if not exists tax_amount numeric(14, 2) not null default 0,
  add column if not exists status text not null default 'selesai',
  add column if not exists shift_id uuid references public.pos_shifts (id) on delete set null,
  add column if not exists customer_phone text,
  add column if not exists void_reason text,
  add column if not exists voided_at timestamptz,
  add column if not exists voided_by text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'pos_sales_status_check'
  ) then
    alter table public.pos_sales
      add constraint pos_sales_status_check check (status in ('selesai', 'void'));
  end if;
end $$;

create index if not exists idx_pos_sales_shift on public.pos_sales (shift_id);
create index if not exists idx_pos_sales_status on public.pos_sales (status);
create index if not exists idx_pos_sales_created on public.pos_sales (created_at desc);

alter table public.pos_sale_items
  add column if not exists discount_amount numeric(14, 2) not null default 0;

-- --------------------------------------------------------------
-- 5. RLS PERMISSIVE UNTUK TABEL BARU (SESUAI MODE APP ANON KEY)
-- --------------------------------------------------------------
alter table public.pos_shifts enable row level security;
alter table public.pos_shift_cash_movements enable row level security;
alter table public.stock_movements enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pos_shifts' and policyname = 'pos_shifts_all'
  ) then
    create policy pos_shifts_all on public.pos_shifts
      for all using (true) with check (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pos_shift_cash_movements'
      and policyname = 'pos_shift_cash_movements_all'
  ) then
    create policy pos_shift_cash_movements_all on public.pos_shift_cash_movements
      for all using (true) with check (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'stock_movements'
      and policyname = 'stock_movements_all'
  ) then
    create policy stock_movements_all on public.stock_movements
      for all using (true) with check (true);
  end if;
end $$;

-- --------------------------------------------------------------
-- 6. RPC CHECKOUT POS ATOMIK (LOCK STOK + VALIDASI + SIMPAN)
--    Aman dari race condition 2 kasir bersamaan.
-- --------------------------------------------------------------
create or replace function public.checkout_pos(
  p_cashier_id text,
  p_cashier_name text,
  p_payment_method text,
  p_amount_paid numeric,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_notes text default null,
  p_shift_id text default null,
  p_discount_type text default 'nominal',
  p_discount_value numeric default 0,
  p_tax_enabled boolean default false,
  p_tax_percent numeric default 0,
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rec record;
  v_line jsonb;
  v_lines jsonb := '[]'::jsonb;
  v_product_id uuid;
  v_product_name text;
  v_unit text;
  v_price numeric;
  v_stock numeric;
  v_qty integer;
  v_item_discount_type text;
  v_item_discount_value numeric;
  v_line_subtotal numeric;
  v_line_discount numeric;
  v_subtotal numeric := 0;
  v_item_discount_total numeric := 0;
  v_tx_discount numeric := 0;
  v_discount_total numeric := 0;
  v_taxable numeric := 0;
  v_tax_amount numeric := 0;
  v_total numeric := 0;
  v_amount_paid numeric := 0;
  v_change numeric := 0;
  v_sale public.pos_sales%rowtype;
  v_sale_number text;
  v_items_json jsonb;
  v_stock_after numeric;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('ok', false, 'error', 'Keranjang kasir kosong.');
  end if;

  -- Kunci baris produk & inventaris dalam urutan deterministik agar tidak deadlock.
  for v_rec in
    select value as item
    from jsonb_array_elements(p_items)
    order by value->>'product_id'
  loop
    v_line := v_rec.item;

    select p.id, p.name, p.unit, p.price
      into v_product_id, v_product_name, v_unit, v_price
      from public.products p
      where p.id::text = v_line->>'product_id'
      limit 1;

    if v_product_id is null then
      return jsonb_build_object(
        'ok', false,
        'error', format('Produk ID %s tidak ditemukan.', coalesce(v_line->>'product_id', '-'))
      );
    end if;

    v_qty := greatest(1, floor(coalesce((v_line->>'quantity')::numeric, 0))::integer);

    select pi.quantity
      into v_stock
      from public.product_inventory pi
      where pi.product_id = v_product_id
      for update;

    if not found then
      return jsonb_build_object(
        'ok', false,
        'error', format('Stok produk %s belum tersedia di inventaris.', v_product_name)
      );
    end if;

    if v_stock < v_qty then
      return jsonb_build_object(
        'ok', false,
        'error', format(
          'Stok %s tidak mencukupi (Tersedia: %s, Diminta: %s).',
          v_product_name, v_stock, v_qty
        )
      );
    end if;

    v_line_subtotal := v_price * v_qty;
    v_item_discount_type := coalesce(v_line->>'discount_type', 'nominal');
    v_item_discount_value := greatest(0, coalesce((v_line->>'discount_value')::numeric, 0));
    if v_item_discount_type = 'percent' then
      v_line_discount := round(
        v_line_subtotal * least(100, v_item_discount_value) / 100
      );
    else
      v_line_discount := least(v_line_subtotal, v_item_discount_value);
    end if;

    v_subtotal := v_subtotal + v_line_subtotal;
    v_item_discount_total := v_item_discount_total + v_line_discount;

    v_lines := v_lines || jsonb_build_array(
      jsonb_build_object(
        'product_id', v_product_id::text,
        'product_name', v_product_name,
        'unit', v_unit,
        'price', v_price,
        'quantity', v_qty,
        'subtotal', v_line_subtotal,
        'discount_amount', v_line_discount,
        'stock_before', v_stock
      )
    );
  end loop;

  if coalesce(p_discount_type, 'nominal') = 'percent' then
    v_tx_discount := round(
      greatest(0, v_subtotal - v_item_discount_total) *
      least(100, greatest(0, coalesce(p_discount_value, 0))) / 100
    );
  else
    v_tx_discount := least(
      greatest(0, v_subtotal - v_item_discount_total),
      greatest(0, coalesce(p_discount_value, 0))
    );
  end if;

  v_discount_total := v_item_discount_total + v_tx_discount;
  v_taxable := greatest(0, v_subtotal - v_discount_total);
  if coalesce(p_tax_enabled, false) then
    v_tax_amount := round(v_taxable * greatest(0, coalesce(p_tax_percent, 0)) / 100);
  else
    v_tax_amount := 0;
  end if;
  v_total := v_taxable + v_tax_amount;

  if p_payment_method = 'tunai' then
    if coalesce(p_amount_paid, 0) < v_total then
      return jsonb_build_object(
        'ok', false,
        'error', format(
          'Uang pembayaran (Rp %s) kurang dari total belanja (Rp %s).',
          to_char(coalesce(p_amount_paid, 0), 'FM999,999,999,999'),
          to_char(v_total, 'FM999,999,999,999')
        )
      );
    end if;
    v_amount_paid := coalesce(p_amount_paid, 0);
    v_change := greatest(0, v_amount_paid - v_total);
  else
    v_amount_paid := v_total;
    v_change := 0;
  end if;

  v_sale_number := 'POS-' || to_char(now(), 'YYYYMMDD') || '-' ||
    upper(substr(md5(random()::text), 1, 4));

  insert into public.pos_sales (
    sale_number,
    cashier_id,
    cashier_name,
    subtotal,
    discount_amount,
    tax_amount,
    total_amount,
    payment_method,
    amount_paid,
    change_amount,
    customer_name,
    customer_phone,
    notes,
    shift_id,
    status
  ) values (
    v_sale_number,
    p_cashier_id,
    p_cashier_name,
    v_subtotal,
    v_discount_total,
    v_tax_amount,
    v_total,
    p_payment_method,
    v_amount_paid,
    v_change,
    nullif(trim(coalesce(p_customer_name, '')), ''),
    nullif(trim(coalesce(p_customer_phone, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''),
    nullif(trim(coalesce(p_shift_id, '')), '')::uuid,
    'selesai'
  )
  returning * into v_sale;

  for v_line in select value from jsonb_array_elements(v_lines)
  loop
    insert into public.pos_sale_items (
      sale_id,
      product_id,
      product_name,
      unit,
      price,
      quantity,
      subtotal,
      discount_amount
    ) values (
      v_sale.id,
      (v_line->>'product_id')::uuid,
      v_line->>'product_name',
      v_line->>'unit',
      (v_line->>'price')::numeric,
      (v_line->>'quantity')::integer,
      (v_line->>'subtotal')::numeric,
      (v_line->>'discount_amount')::numeric
    );

    v_stock_after := (v_line->>'stock_before')::numeric - (v_line->>'quantity')::numeric;

    update public.product_inventory
      set quantity = greatest(0, v_stock_after),
          updated_at = now()
      where product_id = (v_line->>'product_id')::uuid;

    insert into public.stock_movements (
      product_id,
      product_name,
      type,
      quantity_change,
      stock_before,
      stock_after,
      reference_id,
      reference_number,
      notes,
      created_by
    ) values (
      v_line->>'product_id',
      v_line->>'product_name',
      'pos_sale',
      -(v_line->>'quantity')::numeric,
      (v_line->>'stock_before')::numeric,
      greatest(0, v_stock_after),
      v_sale.id::text,
      v_sale_number,
      format('Penjualan POS %s', v_sale_number),
      p_cashier_name
    );
  end loop;

  select coalesce(jsonb_agg(to_jsonb(i) order by i.created_at, i.id), '[]'::jsonb)
    into v_items_json
    from public.pos_sale_items i
    where i.sale_id = v_sale.id;

  return jsonb_build_object(
    'ok', true,
    'sale', to_jsonb(v_sale) || jsonb_build_object('items', v_items_json)
  );
exception
  when others then
    return jsonb_build_object('ok', false, 'error', sqlerrm);
end;
$$;

-- --------------------------------------------------------------
-- 7. RPC VOID POS (BATALKAN TRANSAKSI + KEMBALIKAN STOK)
-- --------------------------------------------------------------
create or replace function public.void_pos_sale(
  p_sale_id text,
  p_reason text,
  p_voided_by text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.pos_sales%rowtype;
  v_item record;
  v_stock numeric;
  v_stock_after numeric;
begin
  select *
    into v_sale
    from public.pos_sales
    where id::text = p_sale_id
    for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Transaksi tidak ditemukan.');
  end if;

  if v_sale.status = 'void' then
    return jsonb_build_object('ok', false, 'error', 'Transaksi sudah dibatalkan.');
  end if;

  for v_item in
    select *
      from public.pos_sale_items
      where sale_id = v_sale.id
      order by product_id
  loop
    select quantity
      into v_stock
      from public.product_inventory
      where product_id = v_item.product_id
      for update;

    if found then
      v_stock_after := v_stock + v_item.quantity;
      update public.product_inventory
        set quantity = v_stock_after,
            updated_at = now()
        where product_id = v_item.product_id;
    else
      v_stock := 0;
      v_stock_after := v_item.quantity;
      insert into public.product_inventory (product_id, quantity)
      values (v_item.product_id, v_stock_after);
    end if;

    insert into public.stock_movements (
      product_id,
      product_name,
      type,
      quantity_change,
      stock_before,
      stock_after,
      reference_id,
      reference_number,
      notes,
      created_by
    ) values (
      v_item.product_id::text,
      v_item.product_name,
      'pos_void',
      v_item.quantity,
      v_stock,
      v_stock_after,
      v_sale.id::text,
      v_sale.sale_number,
      format('Void transaksi %s%s', v_sale.sale_number,
        case when coalesce(p_reason, '') <> '' then ': ' || p_reason else '' end),
      p_voided_by
    );
  end loop;

  update public.pos_sales
    set status = 'void',
        void_reason = nullif(trim(coalesce(p_reason, '')), ''),
        voided_at = now(),
        voided_by = p_voided_by
    where id = v_sale.id;

  return jsonb_build_object('ok', true);
exception
  when others then
    return jsonb_build_object('ok', false, 'error', sqlerrm);
end;
$$;

grant execute on function public.checkout_pos(
  text, text, text, numeric, text, text, text, text, text, numeric, boolean, numeric, jsonb
) to anon, authenticated;

grant execute on function public.void_pos_sale(text, text, text)
  to anon, authenticated;
