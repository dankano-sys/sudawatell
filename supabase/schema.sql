-- ============================================================
-- Sudatell — Supabase schema (v2: auth, customers, admin)
-- Run this in the Supabase dashboard:
--   Project → SQL Editor → New query → paste → Run
-- Idempotent: safe to re-run on an existing database.
--
-- After this, register yourself on the site, then promote yourself
-- to admin in the SQL editor:
--   insert into public.admins (user_id, email)
--   select id, email from auth.users where email = 'you@example.com';
-- ============================================================

create extension if not exists citext;

-- ---------- ORDERS ----------
create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  order_code     text not null unique,          -- human readable, e.g. SD-4F7K2A
  user_id        uuid references auth.users(id) on delete set null, -- null = guest order
  customer_name  text not null,
  email          text not null,
  phone          text not null default '',
  address        text not null default '',
  city           text not null default '',
  state          text not null default '',
  zip            text not null default '',
  country        text not null default '',
  payment_method text not null default 'card',  -- 'card' | 'delivery'
  promo_code     text,
  subtotal       numeric(12,2) not null default 0,
  discount       numeric(12,2) not null default 0,
  tax            numeric(12,2) not null default 0,
  total          numeric(12,2) not null default 0,  -- NGN
  status         text not null default 'new',   -- new|paid|shipped|delivered|cancelled
  created_at     timestamptz not null default now()
);

-- add user_id to databases created with schema v1
alter table public.orders add column if not exists user_id uuid
  references auth.users(id) on delete set null;

create index if not exists orders_user_id_idx on public.orders (user_id);
create index if not exists orders_created_idx on public.orders (created_at desc);

-- ---------- ORDER ITEMS ----------
create table if not exists public.order_items (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete cascade,
  product_id  text not null,
  name        text not null,
  storage     text not null default '',
  color       text not null default '',
  qty         integer not null default 1,
  unit_price  numeric(12,2) not null default 0,  -- NGN, after storage adjustment
  created_at  timestamptz not null default now()
);

create index if not exists order_items_order_id_idx on public.order_items (order_id);

-- ---------- NEWSLETTER SUBSCRIBERS ----------
create table if not exists public.subscribers (
  id         uuid primary key default gen_random_uuid(),
  email      citext not null unique,
  source     text not null default 'footer',
  created_at timestamptz not null default now()
);

-- ---------- ADMINS (allowlist managed from the SQL editor) ----------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      citext not null unique,
  created_at timestamptz not null default now()
);

-- true when the caller is an authenticated user whose email is in admins
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce((
    select true
    from public.admins a
    where a.email = (select email from auth.users where id = auth.uid())
  ), false);
$$;

-- ============================================================
-- Row Level Security
-- ============================================================

alter table public.orders      enable row level security;
alter table public.order_items enable row level security;
alter table public.subscribers enable row level security;
alter table public.admins      enable row level security;

-- ----- anyone (guest or logged in) can place orders & subscribe -----
drop policy if exists "anyone can create orders" on public.orders;
create policy "anyone can create orders"
  on public.orders for insert to anon, authenticated with check (true);

drop policy if exists "anyone can create order items" on public.order_items;
create policy "anyone can create order items"
  on public.order_items for insert to anon, authenticated with check (true);

drop policy if exists "anyone can subscribe" on public.subscribers;
create policy "anyone can subscribe"
  on public.subscribers for insert to anon, authenticated with check (true);

drop policy if exists "anyone can update own email" on public.subscribers;
create policy "anyone can update own email"
  on public.subscribers for update to anon, authenticated
  using (true) with check (true);

-- ----- customers: read & cancel their own orders -----
drop policy if exists "users read own orders" on public.orders;
create policy "users read own orders"
  on public.orders for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "users read own order items" on public.order_items;
create policy "users read own order items"
  on public.order_items for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_id and o.user_id = auth.uid()
  ));

-- a customer may cancel only while the order is still 'new'
drop policy if exists "users cancel own new orders" on public.orders;
create policy "users cancel own new orders"
  on public.orders for update to authenticated
  using (user_id = auth.uid() and status = 'new')
  with check (user_id = auth.uid() and status = 'cancelled');

-- ----- admins: full control -----
drop policy if exists "admins read orders" on public.orders;
create policy "admins read orders"
  on public.orders for select to authenticated using (public.is_admin());

drop policy if exists "admins update orders" on public.orders;
create policy "admins update orders"
  on public.orders for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins delete orders" on public.orders;
create policy "admins delete orders"
  on public.orders for delete to authenticated using (public.is_admin());

drop policy if exists "admins read order items" on public.order_items;
create policy "admins read order items"
  on public.order_items for select to authenticated using (public.is_admin());

drop policy if exists "admins read subscribers" on public.subscribers;
create policy "admins read subscribers"
  on public.subscribers for select to authenticated using (public.is_admin());

drop policy if exists "admins delete subscribers" on public.subscribers;
create policy "admins delete subscribers"
  on public.subscribers for delete to authenticated using (public.is_admin());

drop policy if exists "admins read admins" on public.admins;
create policy "admins read admins"
  on public.admins for select to authenticated using (public.is_admin());

-- Note: with the anon key, orders/order_items/subscribers remain
-- write-only for guests. Admins (authenticated, allow-listed) get
-- read/update/delete via the policies above.

-- ---------- INVENTORY (low-stock tracking) ----------
-- Real stock levels live here; the catalog's static `stock` field is only a
-- default. The order-emails edge function decrements rows via the RPC below
-- after every new order and includes low-stock warnings in admin alerts.
create table if not exists public.product_stock (
  product_id         text primary key,             -- matches lib/products.ts ids
  stock              integer not null check (stock >= 0),
  low_stock_threshold integer not null default 5,
  updated_at         timestamptz not null default now()
);

alter table public.product_stock enable row level security;

drop policy if exists "admins manage product_stock" on public.product_stock;
create policy "admins manage product_stock"
  on public.product_stock for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Called by the order-emails edge function with the service-role key after a
-- new order. Decrements the storefront stock (public.products, matched by
-- uuid id or slug) and the product_stock row per item, returning the entries
-- that fell to (or below) their threshold, plus ids that are not tracked yet.
-- p_items: '[{"product_id":"p1","qty":2}, ...]'
create or replace function public.decrement_stock(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  itm record;
  low_items jsonb := '[]'::jsonb;
  untracked jsonb := '[]'::jsonb;
  new_stock int;
  threshold int;
begin
  for itm in
    select
      trim(both '"' from item->>'product_id') as pid,
      coalesce((item->>'qty')::int, 0) as qty
    from jsonb_array_elements(p_items) as item
  loop
    continue when itm.pid is null or itm.pid = '' or itm.qty <= 0;

    -- storefront stock (no-op when the id/slug has no products row)
    update public.products
      set stock = greatest(stock - itm.qty, 0), updated_at = now()
      where id::text = itm.pid or slug = itm.pid;

    update public.product_stock
      set stock = greatest(stock - itm.qty, 0), updated_at = now()
      where product_id = itm.pid
      returning stock, low_stock_threshold into new_stock, threshold;

    if not found then
      untracked := untracked || to_jsonb(itm.pid)::jsonb;
    elsif new_stock <= threshold then
      low_items := low_items || jsonb_build_object(
        'product_id', itm.pid, 'stock', new_stock, 'threshold', threshold
      );
    end if;
  end loop;

  return jsonb_build_object('low', low_items, 'untracked', untracked);
end $$;

grant execute on function public.decrement_stock(jsonb) to service_role;
revoke execute on function public.decrement_stock(jsonb) from anon, authenticated;

-- ============================================================
-- TABLE & FUNCTION PERMISSIONS
--   RLS policies (above) decide which *rows* each role can touch;
--   these grants decide which roles are allowed to talk to the
--   tables at all. Fresh Supabase projects usually grant these
--   automatically when tables are created — but on some projects
--   the defaults are missing and every API call fails with
--   "permission denied for table <name>". Re-granting is
--   idempotent and safe: with RLS enabled, a role still only ever
--   sees the rows its policies allow.
-- ============================================================
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;
revoke execute on function public.decrement_stock(jsonb) from anon, authenticated; -- stock RPC stays service-role only

-- ============================================================
-- Sanity checks
--   select * from public.orders order by created_at desc limit 20;
--   select public.is_admin();   -- true after you add yourself
--   select * from public.product_stock where stock <= low_stock_threshold;
-- ============================================================
