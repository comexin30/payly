-- ============================================================
-- 0020 — release hardening / production integrity
--
-- Safe follow-up to 0019. No automatic payment processing, wallet, FX or
-- card gateway is introduced. Payly remains EGP + manual InstaPay/Telda.
-- ============================================================

-- -------------------------------------------------------------------------
-- 1. Runtime grants + private payment-screenshot storage
-- -------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select on table public.support_messages to authenticated;
grant all privileges on table public.support_messages to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-screenshots',
  'payment-screenshots',
  false,
  5242880,
  array['image/png','image/jpeg','image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- -------------------------------------------------------------------------
-- 2. Payment settings must never be enabled without a destination
-- -------------------------------------------------------------------------
update public.settings
set instapay_enabled = false
where id = 1 and coalesce(btrim(instapay_username), '') = '';

update public.settings
set telda_enabled = false
where id = 1 and coalesce(btrim(telda_username), '') = '';

do $$ begin
  alter table public.settings add constraint settings_instapay_destination_check
    check (not instapay_enabled or length(btrim(instapay_username)) > 0);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.settings add constraint settings_telda_destination_check
    check (not telda_enabled or length(btrim(telda_username)) > 0);
exception when duplicate_object then null; end $$;

-- -------------------------------------------------------------------------
-- 3. Coupon reversals and positive payable totals
-- -------------------------------------------------------------------------
alter table public.coupon_redemptions add column if not exists reversed_at timestamptz;
create index if not exists coupon_redemptions_active_coupon_idx
  on public.coupon_redemptions (coupon_id, created_at) where reversed_at is null;

-- New orders must always have a positive payable EGP total. NOT VALID avoids
-- breaking a legacy database if an old zero-total row already exists while
-- still enforcing the rule for all new/updated rows.
do $$ begin
  alter table public.orders add constraint orders_total_positive_check check (total_egp >= 1) not valid;
exception when duplicate_object then null; end $$;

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
        and reversed_at is null
        and lower(customer_email) = lower(btrim(p_customer_email));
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

-- -------------------------------------------------------------------------
-- 4. Refund audit trail — records a MANUAL refund only
-- -------------------------------------------------------------------------
create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  amount_egp numeric(10,2) not null check (amount_egp > 0),
  method text not null check (method in ('instapay','telda','other')),
  reference text not null check (length(btrim(reference)) between 3 and 160),
  reason text not null check (length(btrim(reason)) between 3 and 1000),
  refunded_by uuid not null references auth.users(id) on delete restrict,
  refunded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.refunds enable row level security;
revoke all on table public.refunds from anon, authenticated;
grant all privileges on table public.refunds to service_role;
create index if not exists refunds_refunded_at_idx on public.refunds(refunded_at desc);

-- Generic status changes may cancel only unpaid orders. Paid orders use the
-- explicit refund action below, which records proof/reference first.
create or replace function public.order_transition_allowed(p_from order_status, p_to order_status)
returns boolean as $$
begin
  if p_from = p_to then return true; end if;
  return case p_from
    when 'pending_payment' then p_to = 'cancelled'
    when 'payment_verification' then false
    when 'payment_confirmed' then p_to = 'processing'
    when 'processing' then p_to = 'fulfilled'
    when 'fulfilled' then p_to = 'completed'
    when 'completed' then false
    when 'cancelled' then false
    when 'refunded' then false
    else false
  end;
end;
$$ language plpgsql immutable;
revoke all on function public.order_transition_allowed(order_status, order_status) from public, anon, authenticated;
grant execute on function public.order_transition_allowed(order_status, order_status) to service_role;

-- Keep cancellation side effects in the same transaction as the status
-- change so coupon/referral state can never disagree with the order.
create or replace function public.admin_set_order_status(
  p_order_id uuid,
  p_expected_status order_status,
  p_new_status order_status,
  p_actor uuid,
  p_note text default null
) returns public.orders as $$
declare
  result public.orders;
  v_previous_status order_status;
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then
    raise exception 'not_authorized';
  end if;

  select * into result from public.orders where id = p_order_id for update;
  if result.id is null then raise exception 'order_not_found'; end if;
  if result.status <> p_expected_status then raise exception 'order_status_stale'; end if;
  if p_expected_status = p_new_status then return result; end if;
  if not public.order_transition_allowed(p_expected_status, p_new_status) then
    raise exception 'invalid_transition';
  end if;

  v_previous_status := result.status;
  update public.orders set status = p_new_status where id = p_order_id returning * into result;

  insert into public.order_status_history (order_id, previous_status, status, changed_by, note)
  values (p_order_id, v_previous_status, p_new_status, p_actor, p_note);

  if p_new_status = 'cancelled' then
    update public.referrals set status = 'cancelled'
      where referred_order_id = p_order_id and status in ('pending','qualified');
    update public.coupon_redemptions set reversed_at = coalesce(reversed_at, now())
      where order_id = p_order_id;
  end if;

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.admin_set_order_status(uuid, order_status, order_status, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_set_order_status(uuid, order_status, order_status, uuid, text) to service_role;

create or replace function public.admin_refund_order(
  p_order_id uuid,
  p_expected_status order_status,
  p_actor uuid,
  p_reason text,
  p_method text,
  p_reference text
) returns public.orders as $$
declare
  result public.orders;
  previous order_status;
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then
    raise exception 'not_authorized';
  end if;
  if length(btrim(coalesce(p_reason,''))) < 3 then raise exception 'refund_reason_required'; end if;
  if p_method not in ('instapay','telda','other') then raise exception 'invalid_refund_method'; end if;
  if length(btrim(coalesce(p_reference,''))) < 3 then raise exception 'refund_reference_required'; end if;

  select * into result from public.orders where id = p_order_id for update;
  if result.id is null then raise exception 'order_not_found'; end if;
  if result.status <> p_expected_status then raise exception 'order_status_stale'; end if;
  if result.status not in ('payment_confirmed','processing','fulfilled','completed') then
    raise exception 'order_not_refundable';
  end if;
  if result.total_egp <= 0 then raise exception 'invalid_refund_amount'; end if;

  insert into public.refunds(order_id, amount_egp, method, reference, reason, refunded_by)
  values (result.id, result.total_egp, p_method, btrim(p_reference), btrim(p_reason), p_actor);

  previous := result.status;
  update public.orders set status = 'refunded' where id = p_order_id returning * into result;
  insert into public.order_status_history(order_id, previous_status, status, changed_by, note)
  values (p_order_id, previous, 'refunded', p_actor,
    'Manual refund recorded. Method: ' || p_method || '. Reference: ' || btrim(p_reference) || '. Reason: ' || btrim(p_reason));

  update public.referrals set status = 'cancelled'
    where referred_order_id = p_order_id and status in ('pending','qualified');
  update public.coupon_redemptions set reversed_at = coalesce(reversed_at, now())
    where order_id = p_order_id;

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.admin_refund_order(uuid, order_status, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_refund_order(uuid, order_status, uuid, text, text, text) to service_role;

-- -------------------------------------------------------------------------
-- 5. Product/variant saves are transactional
-- -------------------------------------------------------------------------
create or replace function public.admin_save_product(
  p_actor uuid,
  p_product_id uuid,
  p_product jsonb,
  p_variants jsonb
) returns public.products as $$
declare
  result public.products;
  item jsonb;
  variant_id uuid;
  submitted_ids uuid[] := array[]::uuid[];
  active_count integer;
  min_active_price numeric(10,2);
  requested_price numeric(10,2);
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then
    raise exception 'not_authorized';
  end if;
  if jsonb_typeof(coalesce(p_variants, '[]'::jsonb)) <> 'array' then
    raise exception 'invalid_variants';
  end if;

  requested_price := (p_product->>'price_egp')::numeric;

  if p_product_id is null then
    insert into public.products(
      name, slug, short_description, description, duration, price_egp, image_url,
      active, featured, category, fulfillment_time, what_you_receive, conditions,
      max_quantity, display_position
    ) values (
      p_product->>'name', p_product->>'slug', p_product->>'short_description', coalesce(p_product->>'description',''),
      p_product->>'duration', greatest(requested_price, 0), nullif(p_product->>'image_url',''),
      (p_product->>'active')::boolean, (p_product->>'featured')::boolean, p_product->>'category',
      p_product->>'fulfillment_time', coalesce(p_product->>'what_you_receive',''), nullif(p_product->>'conditions',''),
      (p_product->>'max_quantity')::integer, (p_product->>'display_position')::integer
    ) returning * into result;
  else
    select * into result from public.products where id = p_product_id for update;
    if result.id is null then raise exception 'product_not_found'; end if;

    update public.products set
      name = p_product->>'name',
      slug = p_product->>'slug',
      short_description = p_product->>'short_description',
      description = coalesce(p_product->>'description',''),
      duration = p_product->>'duration',
      price_egp = greatest(requested_price, 0),
      image_url = nullif(p_product->>'image_url',''),
      active = (p_product->>'active')::boolean,
      featured = (p_product->>'featured')::boolean,
      category = p_product->>'category',
      fulfillment_time = p_product->>'fulfillment_time',
      what_you_receive = coalesce(p_product->>'what_you_receive',''),
      conditions = nullif(p_product->>'conditions',''),
      max_quantity = (p_product->>'max_quantity')::integer,
      display_position = (p_product->>'display_position')::integer
    where id = p_product_id
    returning * into result;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_variants, '[]'::jsonb)) loop
    variant_id := nullif(item->>'id','')::uuid;
    if variant_id is null then
      insert into public.product_variants(
        product_id, name, short_description, description, duration, price_egp,
        fulfillment_time, what_you_receive, conditions, active, display_position
      ) values (
        result.id, item->>'name', coalesce(item->>'short_description',''), coalesce(item->>'description',''),
        item->>'duration', (item->>'price_egp')::numeric, item->>'fulfillment_time',
        coalesce(item->>'what_you_receive',''), nullif(item->>'conditions',''),
        (item->>'active')::boolean, (item->>'display_position')::integer
      ) returning id into variant_id;
    else
      if not exists (select 1 from public.product_variants where id = variant_id and product_id = result.id) then
        raise exception 'invalid_product_variant';
      end if;
      update public.product_variants set
        name = item->>'name',
        short_description = coalesce(item->>'short_description',''),
        description = coalesce(item->>'description',''),
        duration = item->>'duration',
        price_egp = (item->>'price_egp')::numeric,
        fulfillment_time = item->>'fulfillment_time',
        what_you_receive = coalesce(item->>'what_you_receive',''),
        conditions = nullif(item->>'conditions',''),
        active = (item->>'active')::boolean,
        display_position = (item->>'display_position')::integer
      where id = variant_id;
    end if;
    submitted_ids := array_append(submitted_ids, variant_id);
  end loop;

  if p_product_id is not null then
    update public.product_variants set active = false
    where product_id = result.id
      and not (id = any(submitted_ids));
  end if;

  select count(*), min(price_egp)
    into active_count, min_active_price
    from public.product_variants
    where product_id = result.id and active = true;

  if active_count > 0 then
    update public.products set price_egp = min_active_price where id = result.id returning * into result;
  elsif requested_price <= 0 then
    raise exception 'base_price_required';
  else
    update public.products set price_egp = requested_price where id = result.id returning * into result;
  end if;

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.admin_save_product(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.admin_save_product(uuid, uuid, jsonb, jsonb) to service_role;

-- If a product is edited outside the transactional admin RPC and all of its
-- historical options become inactive, do not advertise a stale option price.
-- The admin RPC always restores the intended base price at transaction end.
create or replace function public.sync_product_variant_base_price() returns trigger as $$
declare
  target_product_id uuid;
  minimum_price numeric(10,2);
begin
  target_product_id := case when tg_op = 'DELETE' then old.product_id else new.product_id end;
  select min(price_egp) into minimum_price
    from public.product_variants
    where product_id = target_product_id and active = true;
  if minimum_price is not null then
    update public.products set price_egp = minimum_price
      where id = target_product_id and price_egp is distinct from minimum_price;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$ language plpgsql set search_path = public, pg_temp;
revoke all on function public.sync_product_variant_base_price() from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 6. Strong order business rules after variant/settings hardening
-- -------------------------------------------------------------------------
create or replace function public.check_order_business_rules() returns trigger as $$
declare
  prod public.products%rowtype;
  variant public.product_variants%rowtype;
  st public.settings%rowtype;
begin
  select * into prod from public.products where id = new.product_id;
  if prod.id is null then raise exception 'product_not_found'; end if;
  if new.quantity > prod.max_quantity then raise exception 'quantity_exceeds_max'; end if;

  if new.product_variant_id is not null then
    select * into variant from public.product_variants where id = new.product_variant_id;
    if variant.id is null or variant.product_id <> new.product_id or not variant.active then
      raise exception 'invalid_product_variant';
    end if;
    if round(new.unit_price_egp::numeric, 2) <> round(variant.price_egp::numeric, 2) then
      raise exception 'variant_price_mismatch';
    end if;
  else
    if round(new.unit_price_egp::numeric, 2) <> round(prod.price_egp::numeric, 2) then
      raise exception 'product_price_mismatch';
    end if;
  end if;

  if round(new.subtotal_egp::numeric, 2) <> round((new.unit_price_egp * new.quantity)::numeric, 2) then
    raise exception 'order_subtotal_mismatch';
  end if;
  if new.discount_egp < 0 or new.discount_egp > new.subtotal_egp then raise exception 'invalid_discount'; end if;
  if round(new.total_egp::numeric, 2) <> round((new.subtotal_egp - new.discount_egp)::numeric, 2) then
    raise exception 'total_mismatch';
  end if;
  if new.total_egp < 1 then raise exception 'order_total_too_low'; end if;

  select * into st from public.settings where id = 1;
  if new.payment_method = 'instapay' and (
    not coalesce(st.instapay_enabled, true) or coalesce(btrim(st.instapay_username), '') = ''
  ) then raise exception 'payment_method_disabled'; end if;
  if new.payment_method = 'telda' and (
    not coalesce(st.telda_enabled, true) or coalesce(btrim(st.telda_username), '') = ''
  ) then raise exception 'payment_method_disabled'; end if;

  return new;
end;
$$ language plpgsql set search_path = public, pg_temp;
revoke all on function public.check_order_business_rules() from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 7. Re-check payment configuration at submission time
-- -------------------------------------------------------------------------
create or replace function public.submit_payment(
  p_order_number text,
  p_email text,
  p_method payment_method,
  p_submitted_amount_egp numeric,
  p_transaction_reference text,
  p_screenshot_path text default null
) returns public.orders as $$
declare
  order_row public.orders%rowtype;
  st public.settings%rowtype;
  existing_active_count integer;
  trimmed_reference text := trim(coalesce(p_transaction_reference, ''));
begin
  if length(trimmed_reference) < 3 or length(trimmed_reference) > 120 then
    raise exception 'invalid_reference';
  end if;
  if trimmed_reference ~ '[[:cntrl:]]' then raise exception 'invalid_reference'; end if;
  if p_submitted_amount_egp is null or p_submitted_amount_egp <= 0 then raise exception 'invalid_amount'; end if;
  if round(p_submitted_amount_egp, 2) <> p_submitted_amount_egp then raise exception 'invalid_amount'; end if;

  select * into order_row
    from public.orders
    where order_number = p_order_number
      and lower(customer_email) = lower(p_email)
    for update;
  if order_row.id is null then raise exception 'order_not_found'; end if;
  if order_row.status not in ('pending_payment', 'payment_verification') then raise exception 'order_not_payable'; end if;
  if order_row.payment_method <> p_method then raise exception 'payment_method_mismatch'; end if;
  if p_submitted_amount_egp <> order_row.total_egp then raise exception 'amount_mismatch'; end if;

  select * into st from public.settings where id = 1;
  if p_method = 'instapay' and (
    not coalesce(st.instapay_enabled, false) or coalesce(btrim(st.instapay_username), '') = ''
  ) then raise exception 'payment_method_disabled'; end if;
  if p_method = 'telda' and (
    not coalesce(st.telda_enabled, false) or coalesce(btrim(st.telda_username), '') = ''
  ) then raise exception 'payment_method_disabled'; end if;

  select count(*) into existing_active_count
    from public.payments
    where order_id = order_row.id
      and verification_status in ('pending', 'verified');
  if existing_active_count > 0 then raise exception 'duplicate_active_payment'; end if;

  insert into public.payments (
    order_id, method, expected_amount_egp, submitted_amount_egp,
    transaction_reference, screenshot_path, verification_status
  ) values (
    order_row.id, p_method, order_row.total_egp, p_submitted_amount_egp,
    trimmed_reference, p_screenshot_path, 'pending'
  );

  insert into public.order_status_history (order_id, previous_status, status, note)
  values (order_row.id, order_row.status, 'payment_verification', 'Payment submitted by customer.');

  update public.orders set status = 'payment_verification'
    where id = order_row.id
    returning * into order_row;
  return order_row;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.submit_payment(text, text, payment_method, numeric, text, text) from public, anon, authenticated;
grant execute on function public.submit_payment(text, text, payment_method, numeric, text, text) to service_role;

-- -------------------------------------------------------------------------
-- 8. Preserve a standalone/base product price even when variants exist
-- -------------------------------------------------------------------------
alter table public.products add column if not exists base_price_egp numeric(10,2);
update public.products set base_price_egp = greatest(coalesce(base_price_egp, price_egp), 1)
  where base_price_egp is null or base_price_egp < 1;
alter table public.products alter column base_price_egp set default 1;
alter table public.products alter column base_price_egp set not null;
do $$ begin
  alter table public.products add constraint products_base_price_positive_check check (base_price_egp >= 1) not valid;
exception when duplicate_object then null; end $$;

create or replace function public.admin_save_product(
  p_actor uuid,
  p_product_id uuid,
  p_product jsonb,
  p_variants jsonb
) returns public.products as $$
declare
  result public.products;
  item jsonb;
  variant_id uuid;
  submitted_ids uuid[] := array[]::uuid[];
  active_count integer;
  min_active_price numeric(10,2);
  requested_price numeric(10,2);
  initial_display_price numeric(10,2);
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then raise exception 'not_authorized'; end if;
  if jsonb_typeof(coalesce(p_variants, '[]'::jsonb)) <> 'array' then raise exception 'invalid_variants'; end if;

  requested_price := (p_product->>'price_egp')::numeric;
  if requested_price is null or requested_price < 1 then raise exception 'base_price_required'; end if;

  select min((value->>'price_egp')::numeric)
    into min_active_price
    from jsonb_array_elements(coalesce(p_variants, '[]'::jsonb))
    where coalesce((value->>'active')::boolean, false) = true;
  initial_display_price := coalesce(min_active_price, requested_price);

  if p_product_id is null then
    insert into public.products(
      name, slug, short_description, description, duration, price_egp, base_price_egp, image_url,
      active, featured, category, fulfillment_time, what_you_receive, conditions,
      max_quantity, display_position
    ) values (
      p_product->>'name', p_product->>'slug', p_product->>'short_description', coalesce(p_product->>'description',''),
      p_product->>'duration', initial_display_price, requested_price, nullif(p_product->>'image_url',''),
      (p_product->>'active')::boolean, (p_product->>'featured')::boolean, p_product->>'category',
      p_product->>'fulfillment_time', coalesce(p_product->>'what_you_receive',''), nullif(p_product->>'conditions',''),
      (p_product->>'max_quantity')::integer, (p_product->>'display_position')::integer
    ) returning * into result;
  else
    select * into result from public.products where id = p_product_id for update;
    if result.id is null then raise exception 'product_not_found'; end if;
    update public.products set
      name = p_product->>'name', slug = p_product->>'slug', short_description = p_product->>'short_description',
      description = coalesce(p_product->>'description',''), duration = p_product->>'duration',
      price_egp = initial_display_price, base_price_egp = requested_price, image_url = nullif(p_product->>'image_url',''),
      active = (p_product->>'active')::boolean, featured = (p_product->>'featured')::boolean,
      category = p_product->>'category', fulfillment_time = p_product->>'fulfillment_time',
      what_you_receive = coalesce(p_product->>'what_you_receive',''), conditions = nullif(p_product->>'conditions',''),
      max_quantity = (p_product->>'max_quantity')::integer, display_position = (p_product->>'display_position')::integer
    where id = p_product_id returning * into result;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_variants, '[]'::jsonb)) loop
    if (item->>'price_egp')::numeric < 1 then raise exception 'invalid_variant_price'; end if;
    variant_id := nullif(item->>'id','')::uuid;
    if variant_id is null then
      insert into public.product_variants(
        product_id, name, short_description, description, duration, price_egp,
        fulfillment_time, what_you_receive, conditions, active, display_position
      ) values (
        result.id, item->>'name', coalesce(item->>'short_description',''), coalesce(item->>'description',''),
        item->>'duration', (item->>'price_egp')::numeric, item->>'fulfillment_time',
        coalesce(item->>'what_you_receive',''), nullif(item->>'conditions',''),
        (item->>'active')::boolean, (item->>'display_position')::integer
      ) returning id into variant_id;
    else
      if not exists (select 1 from public.product_variants where id = variant_id and product_id = result.id) then
        raise exception 'invalid_product_variant';
      end if;
      update public.product_variants set
        name = item->>'name', short_description = coalesce(item->>'short_description',''),
        description = coalesce(item->>'description',''), duration = item->>'duration',
        price_egp = (item->>'price_egp')::numeric, fulfillment_time = item->>'fulfillment_time',
        what_you_receive = coalesce(item->>'what_you_receive',''), conditions = nullif(item->>'conditions',''),
        active = (item->>'active')::boolean, display_position = (item->>'display_position')::integer
      where id = variant_id;
    end if;
    submitted_ids := array_append(submitted_ids, variant_id);
  end loop;

  if p_product_id is not null then
    update public.product_variants set active = false
      where product_id = result.id and not (id = any(submitted_ids));
  end if;

  select count(*), min(price_egp) into active_count, min_active_price
    from public.product_variants where product_id = result.id and active = true;
  update public.products
    set price_egp = case when active_count > 0 then min_active_price else base_price_egp end
    where id = result.id returning * into result;
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.admin_save_product(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.admin_save_product(uuid, uuid, jsonb, jsonb) to service_role;

create or replace function public.sync_product_variant_base_price() returns trigger as $$
declare
  target_product_id uuid;
  minimum_price numeric(10,2);
  fallback_price numeric(10,2);
begin
  target_product_id := case when tg_op = 'DELETE' then old.product_id else new.product_id end;
  select min(price_egp) into minimum_price from public.product_variants
    where product_id = target_product_id and active = true;
  select base_price_egp into fallback_price from public.products where id = target_product_id;
  update public.products set price_egp = coalesce(minimum_price, fallback_price)
    where id = target_product_id and price_egp is distinct from coalesce(minimum_price, fallback_price);
  return case when tg_op = 'DELETE' then old else new end;
end;
$$ language plpgsql set search_path = public, pg_temp;
revoke all on function public.sync_product_variant_base_price() from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 9. Legal acceptance snapshot on every new order
-- -------------------------------------------------------------------------
alter table public.settings add column if not exists legal_version text not null default '2026-09-15';
alter table public.orders add column if not exists terms_accepted_at timestamptz;
alter table public.orders add column if not exists terms_version text;

-- Existing historical orders pre-date this field. New orders are required by
-- application + trigger to carry it, without fabricating consent on old rows.
create or replace function public.check_order_business_rules() returns trigger as $$
declare
  prod public.products%rowtype;
  variant public.product_variants%rowtype;
  st public.settings%rowtype;
begin
  select * into prod from public.products where id = new.product_id;
  if prod.id is null then raise exception 'product_not_found'; end if;
  if new.quantity > prod.max_quantity then raise exception 'quantity_exceeds_max'; end if;
  if new.unit_price_egp < 1 then raise exception 'invalid_unit_price'; end if;

  if new.product_variant_id is not null then
    select * into variant from public.product_variants where id = new.product_variant_id;
    if variant.id is null or variant.product_id <> new.product_id or not variant.active then raise exception 'invalid_product_variant'; end if;
    if round(new.unit_price_egp::numeric, 2) <> round(variant.price_egp::numeric, 2) then raise exception 'variant_price_mismatch'; end if;
  else
    if round(new.unit_price_egp::numeric, 2) <> round(prod.price_egp::numeric, 2) then raise exception 'product_price_mismatch'; end if;
  end if;

  if round(new.subtotal_egp::numeric, 2) <> round((new.unit_price_egp * new.quantity)::numeric, 2) then raise exception 'order_subtotal_mismatch'; end if;
  if new.discount_egp < 0 or new.discount_egp > new.subtotal_egp then raise exception 'invalid_discount'; end if;
  if round(new.total_egp::numeric, 2) <> round((new.subtotal_egp - new.discount_egp)::numeric, 2) then raise exception 'total_mismatch'; end if;
  if new.total_egp < 1 then raise exception 'order_total_too_low'; end if;

  select * into st from public.settings where id = 1;
  if new.payment_method = 'instapay' and (not coalesce(st.instapay_enabled, false) or coalesce(btrim(st.instapay_username), '') = '') then raise exception 'payment_method_disabled'; end if;
  if new.payment_method = 'telda' and (not coalesce(st.telda_enabled, false) or coalesce(btrim(st.telda_username), '') = '') then raise exception 'payment_method_disabled'; end if;

  if tg_op = 'INSERT' then
    if new.terms_accepted_at is null or coalesce(btrim(new.terms_version), '') = '' then raise exception 'terms_not_accepted'; end if;
  end if;
  return new;
end;
$$ language plpgsql set search_path = public, pg_temp;
revoke all on function public.check_order_business_rules() from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 10. Public review privacy: never expose customers' full stored names
-- -------------------------------------------------------------------------
create or replace view public.public_reviews
as
select
  id,
  product_id,
  case
    when position(' ' in btrim(customer_name)) > 0 then
      split_part(btrim(customer_name), ' ', 1) || ' ' || upper(left(split_part(btrim(customer_name), ' ', 2), 1)) || '.'
    else left(btrim(customer_name), 1) || '***'
  end as customer_name,
  rating,
  title,
  comment,
  created_at,
  updated_at
from public.reviews
where status = 'approved';

revoke all on table public.reviews from anon, authenticated;
grant select on table public.public_reviews to anon, authenticated;
grant all privileges on table public.reviews to service_role;

-- -------------------------------------------------------------------------
-- 11. Final generic transition policy: fulfillment uses its dedicated RPC
-- -------------------------------------------------------------------------
create or replace function public.order_transition_allowed(p_from order_status, p_to order_status)
returns boolean as $$
begin
  if p_from = p_to then return true; end if;
  return case p_from
    when 'pending_payment' then p_to = 'cancelled'
    when 'payment_verification' then false
    when 'payment_confirmed' then p_to = 'processing'
    -- processing -> fulfilled is intentionally performed only by
    -- admin_upsert_fulfillment(), which writes delivery audit data first.
    when 'processing' then false
    when 'fulfilled' then p_to = 'completed'
    else false
  end;
end;
$$ language plpgsql immutable;
revoke all on function public.order_transition_allowed(order_status, order_status) from public, anon, authenticated;
grant execute on function public.order_transition_allowed(order_status, order_status) to service_role;

-- -------------------------------------------------------------------------
-- 12. Abandoned-order cancellation keeps coupon/referral audit state atomic
-- -------------------------------------------------------------------------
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

  update public.referrals set status = 'cancelled'
    where referred_order_id = p_order_id and status in ('pending','qualified');
  update public.coupon_redemptions set reversed_at = coalesce(reversed_at, now())
    where order_id = p_order_id;
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.system_cancel_abandoned_order(uuid) from public, anon, authenticated;
grant execute on function public.system_cancel_abandoned_order(uuid) to service_role;

-- -------------------------------------------------------------------------
-- 13. Snapshot manual-payment destination on each order
-- -------------------------------------------------------------------------
-- Changing or disabling an InstaPay/Telda destination must affect NEW orders
-- only. Existing orders retain the recipient shown at checkout so a customer
-- who already transferred money can still submit proof safely.
alter table public.orders add column if not exists payment_recipient text;
alter table public.orders add column if not exists payment_link text;

update public.orders o
set payment_recipient = case
      when o.payment_method = 'instapay' then nullif(btrim(s.instapay_username), '')
      when o.payment_method = 'telda' then nullif(btrim(s.telda_username), '')
      else null
    end,
    payment_link = case
      when o.payment_method = 'instapay' then nullif(btrim(s.instapay_link), '')
      else null
    end
from public.settings s
where s.id = 1
  and coalesce(btrim(o.payment_recipient), '') = '';

-- Final order rule definition: validates new-order configuration and requires
-- the immutable payment destination snapshot, but does not re-check live
-- settings on later status updates (the trigger is INSERT-only).
create or replace function public.check_order_business_rules() returns trigger as $$
declare
  prod public.products%rowtype;
  variant public.product_variants%rowtype;
  st public.settings%rowtype;
begin
  select * into prod from public.products where id = new.product_id;
  if prod.id is null then raise exception 'product_not_found'; end if;
  if new.quantity > prod.max_quantity then raise exception 'quantity_exceeds_max'; end if;
  if new.unit_price_egp < 1 then raise exception 'invalid_unit_price'; end if;

  if new.product_variant_id is not null then
    select * into variant from public.product_variants where id = new.product_variant_id;
    if variant.id is null or variant.product_id <> new.product_id or not variant.active then raise exception 'invalid_product_variant'; end if;
    if round(new.unit_price_egp::numeric, 2) <> round(variant.price_egp::numeric, 2) then raise exception 'variant_price_mismatch'; end if;
  else
    if round(new.unit_price_egp::numeric, 2) <> round(prod.price_egp::numeric, 2) then raise exception 'product_price_mismatch'; end if;
  end if;

  if round(new.subtotal_egp::numeric, 2) <> round((new.unit_price_egp * new.quantity)::numeric, 2) then raise exception 'order_subtotal_mismatch'; end if;
  if new.discount_egp < 0 or new.discount_egp > new.subtotal_egp then raise exception 'invalid_discount'; end if;
  if round(new.total_egp::numeric, 2) <> round((new.subtotal_egp - new.discount_egp)::numeric, 2) then raise exception 'total_mismatch'; end if;
  if new.total_egp < 1 then raise exception 'order_total_too_low'; end if;

  select * into st from public.settings where id = 1;
  if new.payment_method = 'instapay' and (not coalesce(st.instapay_enabled, false) or coalesce(btrim(st.instapay_username), '') = '') then raise exception 'payment_method_disabled'; end if;
  if new.payment_method = 'telda' and (not coalesce(st.telda_enabled, false) or coalesce(btrim(st.telda_username), '') = '') then raise exception 'payment_method_disabled'; end if;
  if coalesce(btrim(new.payment_recipient), '') = '' then raise exception 'payment_recipient_required'; end if;
  if new.payment_method = 'instapay' and btrim(new.payment_recipient) <> btrim(st.instapay_username) then raise exception 'payment_recipient_mismatch'; end if;
  if new.payment_method = 'telda' and btrim(new.payment_recipient) <> btrim(st.telda_username) then raise exception 'payment_recipient_mismatch'; end if;

  if new.terms_accepted_at is null or coalesce(btrim(new.terms_version), '') = '' then raise exception 'terms_not_accepted'; end if;
  return new;
end;
$$ language plpgsql set search_path = public, pg_temp;
revoke all on function public.check_order_business_rules() from public, anon, authenticated;

-- Existing orders are payable against their stored amount/method/destination.
-- Live settings are deliberately not consulted here: disabling/changing a
-- method stops NEW checkout but must not strand a customer who already paid.
create or replace function public.submit_payment(
  p_order_number text,
  p_email text,
  p_method payment_method,
  p_submitted_amount_egp numeric,
  p_transaction_reference text,
  p_screenshot_path text default null
) returns public.orders as $$
declare
  order_row public.orders%rowtype;
  existing_active_count integer;
  trimmed_reference text := trim(coalesce(p_transaction_reference, ''));
begin
  if length(trimmed_reference) < 3 or length(trimmed_reference) > 120 then raise exception 'invalid_reference'; end if;
  if trimmed_reference ~ '[[:cntrl:]]' then raise exception 'invalid_reference'; end if;
  if p_submitted_amount_egp is null or p_submitted_amount_egp <= 0 then raise exception 'invalid_amount'; end if;
  if round(p_submitted_amount_egp, 2) <> p_submitted_amount_egp then raise exception 'invalid_amount'; end if;

  select * into order_row from public.orders
    where order_number = p_order_number and lower(customer_email) = lower(p_email)
    for update;
  if order_row.id is null then raise exception 'order_not_found'; end if;
  if order_row.status not in ('pending_payment', 'payment_verification') then raise exception 'order_not_payable'; end if;
  if order_row.payment_method <> p_method then raise exception 'payment_method_mismatch'; end if;
  if p_submitted_amount_egp <> order_row.total_egp then raise exception 'amount_mismatch'; end if;
  if coalesce(btrim(order_row.payment_recipient), '') = '' then raise exception 'payment_recipient_missing'; end if;

  select count(*) into existing_active_count from public.payments
    where order_id = order_row.id and verification_status in ('pending', 'verified');
  if existing_active_count > 0 then raise exception 'duplicate_active_payment'; end if;

  insert into public.payments (
    order_id, method, expected_amount_egp, submitted_amount_egp,
    transaction_reference, screenshot_path, verification_status
  ) values (
    order_row.id, p_method, order_row.total_egp, p_submitted_amount_egp,
    trimmed_reference, p_screenshot_path, 'pending'
  );

  insert into public.order_status_history (order_id, previous_status, status, note)
  values (order_row.id, order_row.status, 'payment_verification', 'Payment submitted by customer.');

  update public.orders set status = 'payment_verification' where id = order_row.id returning * into order_row;
  return order_row;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.submit_payment(text, text, payment_method, numeric, text, text) from public, anon, authenticated;
grant execute on function public.submit_payment(text, text, payment_method, numeric, text, text) to service_role;
