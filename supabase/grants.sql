-- ============================================================
-- Sudatell — QUICK FIX: restore standard table permissions
-- Run this in the Supabase dashboard:
--   Project → SQL Editor → New query → paste → Run
--
-- Symptom: the site shows "We couldn't save your order..." and the
-- API returns  {"code":"42501","message":"permission denied for table orders"}
--
-- Cause: the tables and RLS policies were created correctly, but the
-- roles that call the API (anon / authenticated / service_role) were
-- never granted permission to talk to the tables. Normally Supabase
-- grants these automatically — on this project the defaults are missing.
--
-- Safe: Row Level Security (already enabled) still limits every role
-- to exactly the rows its policies allow. This only opens the door.
-- Idempotent: safe to run any number of times.
-- ============================================================

grant usage on schema public to anon, authenticated, service_role;

grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;

-- future tables/functions get the same grants automatically
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

grant execute on all functions in schema public to anon, authenticated, service_role;
-- exception: the stock-decrement RPC is for the server (service_role) only
revoke execute on function public.decrement_stock(jsonb) from anon, authenticated;

-- How to verify after running:
--   1. Open the site, add a phone to the cart, place an order.
--      It should succeed and redirect to the success page.
--   2. Supabase → Table Editor → orders → your order row is there.
