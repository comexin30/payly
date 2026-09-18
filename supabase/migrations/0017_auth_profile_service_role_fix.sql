-- ============================================================
-- 0017 — Auth signup/profile + service-role privilege repair
--
-- Fixes three production failures:
--   1. New Supabase Auth signups could fail with
--      "Database error saving new user" because the referral-code default
--      called pgcrypto.gen_random_bytes() while the function search_path did
--      not include Supabase's `extensions` schema.
--   2. Server-side service-role queries could receive
--      "permission denied for table admin_users". BYPASSRLS does not replace
--      ordinary PostgreSQL table privileges.
--   3. Existing Auth users without a customers row could not be repaired by
--      the account profile API for the same service-role privilege reason.
-- ============================================================

-- The service role is used only by trusted server-side code and must be able
-- to access the application's public-schema objects. RLS bypass alone is not
-- sufficient if table-level privileges are absent.
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

-- Keep future tables/sequences created by the migration owner usable by the
-- trusted service-role client as well.
alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant all privileges on sequences to service_role;

-- Supabase installs pgcrypto in the `extensions` schema. Qualify the call so
-- this function remains safe even with a deliberately narrow search_path.
create or replace function public.generate_referral_code() returns text as $$
begin
  return upper(substr(encode(extensions.gen_random_bytes(8), 'hex'), 1, 12));
end;
$$ language plpgsql volatile set search_path = public, pg_temp;

revoke all on function public.generate_referral_code() from public, anon, authenticated;

-- Re-create the signup trigger function with explicit schema qualification.
-- SECURITY DEFINER is intentional: Auth's trigger must be able to create the
-- matching customer profile regardless of the caller's Data API privileges.
create or replace function public.handle_new_customer_user() returns trigger as $$
begin
  insert into public.customers (user_id, full_name, email, whatsapp)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data ->> 'whatsapp', '')
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

-- Make sure the trigger exists even on databases where an older migration
-- partially applied.
drop trigger if exists on_auth_user_created_customer on auth.users;
create trigger on_auth_user_created_customer
  after insert on auth.users
  for each row execute function public.handle_new_customer_user();

-- Repair Auth users that were created before/while profile creation was
-- failing. This is idempotent and only fills missing customer rows.
insert into public.customers (user_id, full_name, email, whatsapp)
select
  u.id,
  coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1)),
  u.email,
  coalesce(u.raw_user_meta_data ->> 'whatsapp', '')
from auth.users u
where u.email is not null
  and not exists (
    select 1 from public.customers c where c.user_id = u.id
  );

-- Catch-up guard: an earlier manual upgrade bundle omitted migration 0014.
-- Recreating this function is safe and ensures existing databases match the
-- application code. It ONLY cancels unpaid pending orders; it never verifies
-- a payment or moves money.
create or replace function public.system_cancel_abandoned_order(p_order_id uuid) returns public.orders as $$
declare
  result public.orders;
begin
  select * into result from public.orders where id = p_order_id for update;
  if result.id is null then raise exception 'order_not_found'; end if;
  if result.status <> 'pending_payment' then raise exception 'order_not_pending_payment'; end if;

  update public.orders set status = 'cancelled' where id = p_order_id returning * into result;
  insert into public.order_status_history (order_id, previous_status, status, changed_by, note)
  values (p_order_id, 'pending_payment', 'cancelled', null, 'Automatically cancelled after the unpaid-order timeout.');
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function public.system_cancel_abandoned_order(uuid) from public, anon, authenticated;
grant execute on function public.system_cancel_abandoned_order(uuid) to service_role;
