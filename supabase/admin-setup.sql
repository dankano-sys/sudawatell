-- ============================================================
-- Sudatell — ADMIN UPGRADE (v3)
-- Adds: product catalog (admin inventory), image storage,
--       registered-user management RPCs, email log.
--
-- Run this in the Supabase dashboard:
--   Project → SQL Editor → New query → paste → Run
-- Idempotent: safe to re-run. Requires schema.sql (v2) to exist.
-- ============================================================

create extension if not exists pgcrypto;

-- ============================================================
-- 1) PRODUCTS — everything the admin adds from the dashboard
-- ============================================================
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  brand       text not null default 'Sudatell',
  tagline     text not null default '',
  price       numeric(12,2) not null check (price >= 0),
  old_price   numeric(12,2) check (old_price is null or old_price >= 0),
  rating      numeric(2,1) not null default 4.5,
  reviews     integer not null default 0 check (reviews >= 0),
  stock       integer not null default 0 check (stock >= 0),
  storages    jsonb not null default '["One size"]'::jsonb,
  storage_prices jsonb,                                   -- {"256GB":1050000,...} admin-set prices; null = auto
  colors      jsonb not null default '[{"name":"Black","hex":"#2c2c2e"}]'::jsonb,
  images      jsonb not null default '[]'::jsonb,          -- array of URLs, first = main photo
  specs       jsonb,                                       -- {display,chip,camera,battery,os,weight}
  description text not null default '',
  highlights  jsonb not null default '[]'::jsonb,          -- array of strings
  category    text not null default 'phone' check (category in ('phone','accessory')),
  condition   text not null default 'New' check (condition in ('New','Used')),
  grade       text check (grade in ('Excellent','Good') or grade is null),
  badge       text check (badge in ('New','Deal','Flagship','Used') or badge is null),
  sections    jsonb not null default '[]'::jsonb,          -- ["hero","featured","deal","new","accessories","used"]
  featured    boolean not null default false,
  is_new      boolean not null default false,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists products_active_idx on public.products (active, created_at desc);

-- Migration for databases created before storage_prices existed (safe to re-run).
alter table public.products add column if not exists storage_prices jsonb;

alter table public.products enable row level security;

-- everyone (including logged-out visitors) sees active products
drop policy if exists "anyone reads active products" on public.products;
create policy "anyone reads active products"
  on public.products for select to anon, authenticated
  using (active = true);

-- admins see everything (including hidden products)
drop policy if exists "admins read all products" on public.products;
create policy "admins read all products"
  on public.products for select to authenticated
  using (public.is_admin());

drop policy if exists "admins manage products" on public.products;
create policy "admins manage products"
  on public.products for insert to authenticated
  with check (public.is_admin());

drop policy if exists "admins update products" on public.products;
create policy "admins update products"
  on public.products for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins delete products" on public.products;
create policy "admins delete products"
  on public.products for delete to authenticated
  using (public.is_admin());

-- ============================================================
-- 2) IMAGE STORAGE — public bucket for product photos
-- ============================================================
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "public reads product images" on storage.objects;
create policy "public reads product images"
  on storage.objects for select
  using (bucket_id = 'product-images');

drop policy if exists "admins upload product images" on storage.objects;
create policy "admins upload product images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "admins update product images" on storage.objects;
create policy "admins update product images"
  on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "admins delete product images" on storage.objects;
create policy "admins delete product images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

-- ============================================================
-- 3) REGISTERED USERS — admin management via RPCs
--    (client can never touch auth.users directly; these run as
--     postgres with an admin check and are the ONLY door)
-- ============================================================

-- list every registered account (admin only)
create or replace function public.admin_list_users()
returns table (
  id               uuid,
  email            text,
  full_name        text,
  phone            text,
  email_confirmed  boolean,
  created_at       timestamptz,
  last_sign_in_at  timestamptz,
  is_admin         boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select u.id,
         u.email::text,
         u.raw_user_meta_data->>'full_name',
         u.raw_user_meta_data->>'phone',
         (u.email_confirmed_at is not null),
         u.created_at,
         u.last_sign_in_at,
         exists (select 1 from public.admins a where a.user_id = u.id)
  from auth.users u
  where public.is_admin()
  order by u.created_at desc
$$;

-- edit a user's details / reset password / grant admin (admin only)
create or replace function public.admin_update_user(
  p_user_id  uuid,
  p_email    text default null,
  p_full_name text default null,
  p_phone    text default null,
  p_password text default null,
  p_is_admin boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  target   auth.users%rowtype;
  new_meta jsonb;
  new_email text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_user_id = auth.uid() and p_is_admin is not null and p_is_admin = false then
    raise exception 'You cannot remove your own admin access';
  end if;

  select * into target from auth.users where id = p_user_id;
  if not found then
    raise exception 'User not found';
  end if;

  new_meta := coalesce(target.raw_user_meta_data, '{}'::jsonb);
  if p_full_name is not null then
    new_meta := jsonb_set(new_meta, '{full_name}', to_jsonb(p_full_name), true);
  end if;
  if p_phone is not null then
    new_meta := jsonb_set(new_meta, '{phone}', to_jsonb(p_phone), true);
  end if;

  new_email := lower(coalesce(trim(p_email), target.email));

  update auth.users u
    set raw_user_meta_data = new_meta,
        email = new_email,
        updated_at = now()
    where u.id = p_user_id;

  -- keep the email/password identity in sync (used for sign-in)
  update auth.identities i
    set email = new_email
    where i.user_id = p_user_id and i.provider = 'email';

  if p_password is not null and length(trim(p_password)) >= 6 then
    update auth.users
      set encrypted_password = crypt(trim(p_password), gen_salt('bf')),
          email_confirmed_at = coalesce(email_confirmed_at, now())
      where id = p_user_id;
  end if;

  if p_is_admin is true then
    insert into public.admins (user_id, email)
    values (p_user_id, new_email)
    on conflict (user_id) do update set email = excluded.email;
  elsif p_is_admin is false then
    delete from public.admins where user_id = p_user_id;
  end if;

  return jsonb_build_object('ok', true, 'email', new_email);
end $$;

revoke execute on function public.admin_list_users() from anon;
revoke execute on function public.admin_update_user(uuid, text, text, text, text, boolean) from anon;

-- ============================================================
-- 4) EMAIL LOG — makes the order-emails function idempotent
--    (a webhook AND a direct site call can both fire; only the
--     first one for each event sends)
-- ============================================================
create table if not exists public.email_log (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null,
  kind       text not null,                    -- receipt | admin-new | status-<status> | admin-cancel
  created_at timestamptz not null default now(),
  unique (order_id, kind)
);

alter table public.email_log enable row level security;
-- no policies: only service_role (the edge function) can write/read it

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;
revoke execute on function public.admin_list_users() from anon;
revoke execute on function public.admin_update_user(uuid, text, text, text, text, boolean) from anon;
revoke execute on function public.decrement_stock(jsonb) from anon, authenticated;

-- ============================================================
-- Sanity checks
--   select public.is_admin();               -- must be true for you
--   select * from public.products limit 5;  -- admin-created products
--   select public.admin_list_users();       -- registered accounts
-- ============================================================
