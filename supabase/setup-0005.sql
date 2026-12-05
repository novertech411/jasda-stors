-- Paste into Supabase > SQL Editor > New query > Run.
begin;
-- 0005 — Track receipt emails so each paid order is emailed exactly once
-- (the payment redirect and the webhook can both fire).
alter table public.orders
  add column receipt_emailed_at timestamptz,
  add column receipt_email_error text;
insert into public._migrations (name) values ('0005_receipt_email.sql');
commit;
