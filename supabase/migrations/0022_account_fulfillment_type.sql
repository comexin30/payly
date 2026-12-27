-- ============================================================
-- 0022 — Product account fulfillment type & order account type
-- ============================================================
-- Adds per-product configuration controlling whether a customer can choose
-- a New account, Activate on an existing account, or Both.
-- Stores the customer's chosen account type directly on each order.
-- Safe to run multiple times (idempotent).
-- ============================================================

-- 1. Product configuration column
alter table public.products
  add column if not exists account_fulfillment_type text not null default 'both';

do $$ begin
  alter table public.products
    add constraint products_account_fulfillment_type_check
    check (account_fulfillment_type in ('both', 'new_only', 'existing_only'));
exception when duplicate_object then null; end $$;

-- 2. Order selection column
alter table public.orders
  add column if not exists account_type text;

do $$ begin
  alter table public.orders
    add constraint orders_account_type_check
    check (account_type is null or account_type in ('new', 'existing'));
exception when duplicate_object then null; end $$;

-- 3. Update admin_save_product RPC to persist account_fulfillment_type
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
  fulfillment_type text;
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then raise exception 'not_authorized'; end if;
  if jsonb_typeof(coalesce(p_variants, '[]'::jsonb)) <> 'array' then raise exception 'invalid_variants'; end if;

  requested_price := (p_product->>'price_egp')::numeric;
  if requested_price is null or requested_price < 1 then raise exception 'base_price_required'; end if;

  fulfillment_type := coalesce(nullif(p_product->>'account_fulfillment_type', ''), 'both');
  if fulfillment_type not in ('both', 'new_only', 'existing_only') then
    raise exception 'invalid_account_fulfillment_type';
  end if;

  select min((value->>'price_egp')::numeric)
    into min_active_price
    from jsonb_array_elements(coalesce(p_variants, '[]'::jsonb))
    where coalesce((value->>'active')::boolean, false) = true;
  initial_display_price := coalesce(min_active_price, requested_price);

  if p_product_id is null then
    insert into public.products(
      name, slug, short_description, description, duration, price_egp, base_price_egp, image_url,
      active, featured, category, fulfillment_time, what_you_receive, conditions,
      max_quantity, account_fulfillment_type, display_position
    ) values (
      p_product->>'name', p_product->>'slug', p_product->>'short_description', coalesce(p_product->>'description',''),
      p_product->>'duration', initial_display_price, requested_price, nullif(p_product->>'image_url',''),
      (p_product->>'active')::boolean, (p_product->>'featured')::boolean, p_product->>'category',
      p_product->>'fulfillment_time', coalesce(p_product->>'what_you_receive',''), nullif(p_product->>'conditions',''),
      (p_product->>'max_quantity')::integer, fulfillment_type, (p_product->>'display_position')::integer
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
      max_quantity = (p_product->>'max_quantity')::integer,
      account_fulfillment_type = fulfillment_type,
      display_position = (p_product->>'display_position')::integer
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

-- 4. Update check_order_business_rules() trigger to validate account_type
create or replace function public.check_order_business_rules() returns trigger as $$
declare
  prod public.products%rowtype;
  variant public.product_variants%rowtype;
  st public.settings%rowtype;
begin
  select * into prod from public.products where id = new.product_id;
  if prod.id is null then raise exception 'product_not_found'; end if;
  if new.quantity > prod.max_quantity then raise exception 'quantity_exceeds_max'; end if;

  if new.account_type is not null then
    if prod.account_fulfillment_type = 'new_only' and new.account_type <> 'new' then
      raise exception 'invalid_account_type';
    end if;
    if prod.account_fulfillment_type = 'existing_only' and new.account_type <> 'existing' then
      raise exception 'invalid_account_type';
    end if;
  end if;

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
