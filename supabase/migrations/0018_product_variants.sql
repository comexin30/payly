-- ============================================================
-- 0018 — Product subscription options / variants
--
-- One storefront product (for example ChatGPT) can expose any number of
-- selectable subscription options (Plus 1 month, Plus 3 months, Team, etc.).
-- Every option can carry its own EGP price and customer-facing details.
-- Payments remain manual InstaPay/Telda only. No wallet, cards, FX, or
-- automatic payment verification are introduced here.
-- ============================================================

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  short_description text not null default '',
  description text not null default '',
  duration text not null default '1 month',
  price_egp numeric(10,2) not null check (price_egp > 0),
  fulfillment_time text not null default '10–30 minutes after payment verification',
  what_you_receive text not null default '',
  conditions text,
  active boolean not null default true,
  display_position integer not null default 0 check (display_position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists product_variants_product_name_unique_idx
  on public.product_variants (product_id, lower(name));
create index if not exists product_variants_product_active_position_idx
  on public.product_variants (product_id, active, display_position, created_at);

-- Reuse the project's normal updated_at trigger helper.
drop trigger if exists product_variants_set_updated_at on public.product_variants;
create trigger product_variants_set_updated_at
  before update on public.product_variants
  for each row execute function public.set_updated_at();

-- Preserve the exact option selected at checkout on the order itself. The FK
-- is useful for current admin/customer views; the snapshot fields keep old
-- orders understandable even if an option is renamed later.
alter table public.orders add column if not exists product_variant_id uuid references public.product_variants(id) on delete restrict;
alter table public.orders add column if not exists product_variant_name text;
alter table public.orders add column if not exists unit_price_egp numeric(10,2);

update public.orders
set unit_price_egp = case
  when quantity > 0 then round((subtotal_egp / quantity)::numeric, 2)
  else total_egp
end
where unit_price_egp is null;

alter table public.orders alter column unit_price_egp set default 0;
alter table public.orders alter column unit_price_egp set not null;

do $$ begin
  alter table public.orders add constraint orders_unit_price_nonnegative_check check (unit_price_egp >= 0);
exception when duplicate_object then null; end $$;

create index if not exists orders_product_variant_idx on public.orders(product_variant_id);

-- Public storefront customers may only read active options. Admin/server code
-- uses service_role and is able to manage every row.
alter table public.product_variants enable row level security;
drop policy if exists product_variants_public_read_active on public.product_variants;
create policy product_variants_public_read_active on public.product_variants
  for select to anon, authenticated
  using (
    active = true
    and exists (
      select 1 from public.products p
      where p.id = product_variants.product_id and p.active = true
    )
  );

grant select on table public.product_variants to anon, authenticated;
grant all privileges on table public.product_variants to service_role;

-- Keep products.price_egp equal to the cheapest active option when a product
-- has options. Existing single-price products keep working unchanged.
create or replace function public.sync_product_variant_base_price() returns trigger as $$
declare
  target_product_id uuid;
  minimum_price numeric(10,2);
begin
  if tg_op = 'DELETE' then
    target_product_id := old.product_id;
  else
    target_product_id := new.product_id;
  end if;

  select min(price_egp) into minimum_price
  from public.product_variants
  where product_id = target_product_id and active = true;

  if minimum_price is not null then
    update public.products
      set price_egp = minimum_price
      where id = target_product_id and price_egp is distinct from minimum_price;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$ language plpgsql set search_path = public, pg_temp;

revoke all on function public.sync_product_variant_base_price() from public, anon, authenticated;

drop trigger if exists product_variants_sync_base_price on public.product_variants;
create trigger product_variants_sync_base_price
  after insert or update or delete on public.product_variants
  for each row execute function public.sync_product_variant_base_price();

-- Extend the order business-rules trigger so even a direct server/database
-- insert cannot attach an option from another product or an inactive option.
create or replace function public.check_order_business_rules() returns trigger as $$
declare
  prod public.products%rowtype;
  variant public.product_variants%rowtype;
  st public.settings%rowtype;
begin
  select * into prod from public.products where id = new.product_id;
  if prod.id is null then
    raise exception 'product_not_found';
  end if;

  if new.quantity > prod.max_quantity then
    raise exception 'quantity_exceeds_max';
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

  select * into st from public.settings where id = 1;

  if new.payment_method = 'instapay' and not coalesce(st.instapay_enabled, true) then
    raise exception 'payment_method_disabled';
  end if;
  if new.payment_method = 'telda' and not coalesce(st.telda_enabled, true) then
    raise exception 'payment_method_disabled';
  end if;

  return new;
end;
$$ language plpgsql set search_path = public, pg_temp;

revoke all on function public.check_order_business_rules() from public, anon, authenticated;
