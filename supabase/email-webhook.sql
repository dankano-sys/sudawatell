-- ============================================================
-- Sudatell — email webhooks (order receipts + status notifications)
-- Requires supabase/schema.sql to be installed first.
--
-- Setup order:
--   1. Deploy the edge function (see README → "Order emails & admin alerts"):
--        supabase functions deploy order-emails
--        supabase secrets set ORDER_EMAILS_WEBHOOK_SECRET=<pick a long random string>
--      and set the SAME secret as the vault value below.
--      (This webhook is now optional — the site calls the function
--       directly with the public anon key, idempotently.)
--   2. Run this file in the Supabase SQL editor. It creates the two
--      vault secrets (edit the placeholder values first!) and the
--      trigger that fires the function on order insert/update.
-- ============================================================

create extension if not exists pg_net;

-- ------------------------------------------------------------
-- 1) Configuration secrets stored in Vault (not visible in plaintext SQL)
--    EDIT THE TWO VALUES BELOW BEFORE RUNNING:
--    • order_emails_function_url — your project's function URL
--      (pre-filled below with this project's URL)
--    • order_emails_webhook_secret — must match the ORDER_EMAILS_WEBHOOK_SECRET
--      you set on the function
-- ------------------------------------------------------------
do $$
declare
  fn_url text := 'https://hvjxdjzulfkdlqqexhek.supabase.co/functions/v1/order-emails';
  hook_secret text := 'CHANGE-ME-long-random-string';
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'order_emails_function_url') then
    perform vault.create_secret(fn_url, 'order_emails_function_url');
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'order_emails_webhook_secret') then
    perform vault.create_secret(hook_secret, 'order_emails_webhook_secret');
  end if;
end $$;

-- ------------------------------------------------------------
-- 2) Trigger function: POST the change to the edge function
-- ------------------------------------------------------------
create or replace function public.notify_order_email()
returns trigger
language plpgsql security definer
set search_path = public, net, vault
as $$
declare
  fn_url text;
  hook_secret text;
  payload jsonb;
begin
  select decrypted_secret into fn_url
    from vault.decrypted_secrets where name = 'order_emails_function_url';
  select decrypted_secret into hook_secret
    from vault.decrypted_secrets where name = 'order_emails_webhook_secret';

  if fn_url is null or hook_secret is null
     or fn_url like '%YOUR-PROJECT-REF%' or hook_secret like 'CHANGE-ME%' then
    raise warning 'order email webhook not configured — skipping';
    return coalesce(new, old);
  end if;

  payload := jsonb_build_object(
    'type', tg_op,
    'record', to_jsonb(coalesce(new, old)),
    'old_record', case when tg_op = 'UPDATE' then to_jsonb(old) else null end
  );

  perform net.http_post(
    url := fn_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', hook_secret
    ),
    body := payload,
    timeout_milliseconds := 8000
  );

  return coalesce(new, old);
end $$;

drop trigger if exists orders_email_trigger on public.orders;
create trigger orders_email_trigger
  after insert or update of status on public.orders
  for each row
  execute function public.notify_order_email();

-- ------------------------------------------------------------
-- Notes
-- • UPDATE emails fire only when the status column changes.
-- • Fires with the row data; the function fetches order_items itself
--   with the service-role key (never exposed to the browser).
-- • The function is idempotent (email_log table in admin-setup.sql),
--   so this webhook and the site's direct calls never double-send.
-- • Test manually:
--     update public.orders set status = 'shipped'
--     where order_code = 'SD-XXXXXX';
-- ============================================================
