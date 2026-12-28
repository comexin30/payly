-- ============================================================
-- 0024 — Fix Admin Order Deletion & Suggestion Reward Coupons
-- ============================================================
-- 1. Allows authorized admin order deletion by letting the
--    order_status_history_immutable trigger permit DELETE ONLY
--    when transaction-local setting payly.allow_order_delete='on'.
--    UPDATE remains unconditionally blocked, and direct DELETE
--    outside admin_delete_order() remains blocked.
-- 2. Adds atomic public.admin_delete_order(p_actor, p_order_id) RPC
--    that cleans up child rows, unlinks support tickets, deletes
--    the order, and returns any payment screenshot paths to remove.
-- 3. Adds explicit authenticated admin DELETE RLS policy on orders
--    (and key child tables).
-- 4. Adds coupons.restricted_email and updates
--    reserve_coupon_redemption() to enforce single-email binding.
-- 5. Adds reward/email tracking columns to product_requests.
-- Safe to run multiple times (idempotent).
-- ============================================================

-- 1. Update immutability trigger function to allow scoped admin order deletion
create or replace function public.forbid_order_status_history_mutation()
returns trigger as $$
begin
  if tg_op = 'DELETE' and current_setting('payly.allow_order_delete', true) = 'on' then
    return old;
  end if;
  raise exception 'order_status_history is immutable; % is not allowed', tg_op;
end;
$$ language plpgsql security invoker set search_path = public, pg_temp;

drop trigger if exists order_status_history_immutable on public.order_status_history;
create trigger order_status_history_immutable
  before update or delete on public.order_status_history
  for each row execute function public.forbid_order_status_history_mutation();

-- 2. Atomic admin_delete_order RPC
create or replace function public.admin_delete_order(
  p_actor uuid,
  p_order_id uuid
) returns jsonb as $$
declare
  v_order record;
  v_paths text[];
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then
    raise exception 'not_authorized';
  end if;

  select id, order_number
    into v_order
    from public.orders
    where id = p_order_id
    for update;

  if v_order.id is null then
    raise exception 'order_not_found';
  end if;

  select coalesce(
    array_agg(screenshot_path) filter (where screenshot_path is not null and btrim(screenshot_path) <> ''),
    array[]::text[]
  )
    into v_paths
    from public.payments
    where order_id = p_order_id;

  -- Scoped strictly to the current transaction
  perform set_config('payly.allow_order_delete', 'on', true);

  -- Unlink nullable FK
  update public.support_tickets
    set order_id = null
    where order_id = p_order_id;

  -- Delete dependent rows cleanly (covers ON DELETE RESTRICT on refunds
  -- and keeps analytics/redemptions/reminders spotless)
  delete from public.analytics_events where order_id = p_order_id;
  delete from public.abandoned_order_reminders where order_id = p_order_id;
  delete from public.refunds where order_id = p_order_id;
  delete from public.coupon_redemptions where order_id = p_order_id;
  delete from public.referrals where referred_order_id = p_order_id;
  delete from public.reviews where order_id = p_order_id;
  delete from public.fulfillments where order_id = p_order_id;
  delete from public.payments where order_id = p_order_id;
  delete from public.order_status_history where order_id = p_order_id;

  delete from public.orders where id = p_order_id;

  return jsonb_build_object(
    'order_number', v_order.order_number,
    'screenshot_paths', to_jsonb(v_paths)
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function public.admin_delete_order(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_order(uuid, uuid) to service_role;

-- 3. Explicit admin DELETE RLS policies (defense-in-depth)
drop policy if exists orders_admin_delete on public.orders;
create policy orders_admin_delete on public.orders
  for delete to authenticated using (public.is_admin());

drop policy if exists payments_admin_delete on public.payments;
create policy payments_admin_delete on public.payments
  for delete to authenticated using (public.is_admin());

drop policy if exists refunds_admin_delete on public.refunds;
create policy refunds_admin_delete on public.refunds
  for delete to authenticated using (public.is_admin());

drop policy if exists coupon_redemptions_admin_delete on public.coupon_redemptions;
create policy coupon_redemptions_admin_delete on public.coupon_redemptions
  for delete to authenticated using (public.is_admin());

drop policy if exists referrals_admin_delete on public.referrals;
create policy referrals_admin_delete on public.referrals
  for delete to authenticated using (public.is_admin());

drop policy if exists reviews_admin_delete on public.reviews;
create policy reviews_admin_delete on public.reviews
  for delete to authenticated using (public.is_admin());

drop policy if exists fulfillments_admin_delete on public.fulfillments;
create policy fulfillments_admin_delete on public.fulfillments
  for delete to authenticated using (public.is_admin());

-- 4. Optional single-email restriction on coupons
alter table public.coupons
  add column if not exists restricted_email text;

create or replace function public.reserve_coupon_redemption(
  p_coupon_id uuid,
  p_order_id uuid,
  p_customer_email text,
  p_discount_egp numeric
) returns public.coupon_redemptions as $$
declare
  c public.coupons;
  result public.coupon_redemptions;
  used_count integer;
  customer_used_count integer;
begin
  select * into c from public.coupons where id = p_coupon_id for update;
  if c.id is null or not c.active then raise exception 'coupon_unavailable'; end if;
  if c.starts_at is not null and c.starts_at > now() then raise exception 'coupon_not_started'; end if;
  if c.expires_at is not null and c.expires_at <= now() then raise exception 'coupon_expired'; end if;

  if c.restricted_email is not null and btrim(c.restricted_email) <> '' then
    if lower(btrim(p_customer_email)) <> lower(btrim(c.restricted_email)) then
      raise exception 'coupon_email_mismatch';
    end if;
  end if;

  if c.max_redemptions is not null then
    select count(*) into used_count
      from public.coupon_redemptions
      where coupon_id = c.id and reversed_at is null;
    if used_count >= c.max_redemptions then raise exception 'coupon_usage_limit'; end if;
  end if;

  if c.per_customer_limit is not null then
    select count(*) into customer_used_count
      from public.coupon_redemptions
      where coupon_id = c.id
        and lower(customer_email) = lower(btrim(p_customer_email))
        and reversed_at is null;
    if customer_used_count >= c.per_customer_limit then raise exception 'coupon_customer_limit'; end if;
  end if;

  insert into public.coupon_redemptions (coupon_id, order_id, customer_email, discount_egp)
  values (c.id, p_order_id, lower(btrim(p_customer_email)), p_discount_egp)
  returning * into result;
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function public.reserve_coupon_redemption(uuid, uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.reserve_coupon_redemption(uuid, uuid, text, numeric) to service_role;

-- 5. Reward coupon & email tracking columns on product_requests
alter table public.product_requests
  add column if not exists coupon_code text,
  add column if not exists coupon_id uuid references public.coupons(id) on delete set null,
  add column if not exists email_sent_at timestamptz,
  add column if not exists email_sent_to text,
  add column if not exists email_error text;
