-- ============================================================
-- Sudatell — INVENTORY SYNC (v4)
-- Makes the storefront stock LIVE:
--   every new order now decreases public.products.stock (the number
--   customers see on the site) in addition to public.product_stock
--   (thresholds + low-stock alert emails).
--
-- Run this in the Supabase dashboard:
--   Project → SQL Editor → New query → paste → Run
-- Idempotent: safe to re-run. Requires schema.sql (v2) / admin-setup.sql (v3).
-- ============================================================

-- Called by the order-emails edge function with the service-role key after a
-- new order. Decrements the products row (matched by uuid id OR slug — legacy
-- order rows may reference the old built-in ids like "p1", which map to the
-- product slug) and the product_stock row, returning entries that fell to (or
-- below) their threshold plus ids that are not tracked yet.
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

    -- 1) storefront stock (products table; no-op when the id is unknown)
    update public.products
      set stock = greatest(stock - itm.qty, 0), updated_at = now()
      where id::text = itm.pid or slug = itm.pid;

    -- 2) stock tracking + low-stock thresholds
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
-- Sanity check: place a test order, then
--   select slug, stock from public.products where slug = 'iphone-16';
-- the stock number should have dropped by the ordered qty.
-- ============================================================
