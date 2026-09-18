-- Payly — catalog/account/growth features.
-- Payment remains intentionally manual and EGP-only. Nothing in this
-- migration adds card processing, a wallet, FX conversion, or automatic
-- payment verification.

-- ============================================================
-- 1. Catalog categories + permanent EGP-only settings
-- ============================================================
alter table products add column if not exists category text not null default 'Others';

do $$ begin
  alter table products add constraint products_category_check check (
    category in (
      'AI & Productivity', 'Entertainment', 'Design & Creative',
      'Music & Audio', 'Education', 'Development', 'Security', 'Games', 'Others'
    )
  );
exception when duplicate_object then null; end $$;

create index if not exists products_category_idx on products (active, category, display_position);

update settings set currency = 'EGP' where id = 1;
do $$ begin
  alter table settings add constraint settings_currency_egp_check check (currency = 'EGP');
exception when duplicate_object then null; end $$;

alter table settings add column if not exists abandoned_order_reminders_enabled boolean not null default true;
alter table settings add column if not exists abandoned_order_cancel_hours integer not null default 24;
do $$ begin
  alter table settings add constraint settings_abandoned_cancel_hours_check
    check (abandoned_order_cancel_hours between 6 and 168);
exception when duplicate_object then null; end $$;

-- ============================================================
-- 2. Coupons (pricing only; never a payment processor)
-- ============================================================
create table if not exists coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value numeric(10,2) not null check (discount_value > 0),
  min_subtotal_egp numeric(10,2) not null default 0 check (min_subtotal_egp >= 0),
  max_discount_egp numeric(10,2) check (max_discount_egp is null or max_discount_egp > 0),
  starts_at timestamptz,
  expires_at timestamptz,
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  per_customer_limit integer check (per_customer_limit is null or per_customer_limit > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or starts_at is null or expires_at > starts_at)
);
create unique index if not exists coupons_code_unique_idx on coupons (lower(code));
create index if not exists coupons_active_idx on coupons (active, expires_at);

alter table orders add column if not exists subtotal_egp numeric(10,2);
alter table orders add column if not exists discount_egp numeric(10,2) not null default 0;
alter table orders add column if not exists coupon_code text;
alter table orders add column if not exists referral_code text;
update orders set subtotal_egp = total_egp where subtotal_egp is null;
alter table orders alter column subtotal_egp set not null;
alter table orders alter column subtotal_egp set default 0;

do $$ begin
  alter table orders add constraint orders_subtotal_nonnegative_check check (subtotal_egp >= 0);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table orders add constraint orders_discount_valid_check check (discount_egp >= 0 and discount_egp <= subtotal_egp);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table orders add constraint orders_discount_total_check check (round((subtotal_egp - discount_egp)::numeric, 2) = round(total_egp::numeric, 2));
exception when duplicate_object then null; end $$;

create table if not exists coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references coupons(id) on delete restrict,
  order_id uuid not null unique references orders(id) on delete cascade,
  customer_email text not null,
  discount_egp numeric(10,2) not null check (discount_egp >= 0),
  created_at timestamptz not null default now()
);
create index if not exists coupon_redemptions_coupon_idx on coupon_redemptions (coupon_id, created_at);
create index if not exists coupon_redemptions_email_idx on coupon_redemptions (lower(customer_email), coupon_id);


-- Reserve a redemption under a row lock on the coupon so max-redemption and
-- per-customer limits cannot be oversubscribed by simultaneous checkouts.
create or replace function reserve_coupon_redemption(
  p_coupon_id uuid,
  p_order_id uuid,
  p_customer_email text,
  p_discount_egp numeric
) returns coupon_redemptions as $$
declare
  c coupons;
  result coupon_redemptions;
  used_count integer;
  customer_used_count integer;
begin
  select * into c from coupons where id = p_coupon_id for update;
  if c.id is null or not c.active then raise exception 'coupon_unavailable'; end if;
  if c.starts_at is not null and c.starts_at > now() then raise exception 'coupon_not_started'; end if;
  if c.expires_at is not null and c.expires_at <= now() then raise exception 'coupon_expired'; end if;

  if c.max_redemptions is not null then
    select count(*) into used_count from coupon_redemptions where coupon_id = c.id;
    if used_count >= c.max_redemptions then raise exception 'coupon_usage_limit'; end if;
  end if;

  if c.per_customer_limit is not null then
    select count(*) into customer_used_count
      from coupon_redemptions
      where coupon_id = c.id and lower(customer_email) = lower(btrim(p_customer_email));
    if customer_used_count >= c.per_customer_limit then raise exception 'coupon_customer_limit'; end if;
  end if;

  insert into coupon_redemptions (coupon_id, order_id, customer_email, discount_egp)
  values (c.id, p_order_id, lower(btrim(p_customer_email)), p_discount_egp)
  returning * into result;
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function reserve_coupon_redemption(uuid, uuid, text, numeric) from public, anon, authenticated;
grant execute on function reserve_coupon_redemption(uuid, uuid, text, numeric) to service_role;

-- ============================================================
-- 3. Referral tracking (no wallet / no automatic cash rewards)
-- ============================================================
create or replace function generate_referral_code() returns text as $$
begin
  return upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 12));
end;
$$ language plpgsql volatile set search_path = public, pg_temp;

revoke all on function generate_referral_code() from public, anon, authenticated;

alter table customers add column if not exists referral_code text;
update customers
set referral_code = upper(substr(replace(id::text, '-', ''), 1, 16))
where referral_code is null or btrim(referral_code) = '';
alter table customers alter column referral_code set default generate_referral_code();
alter table customers alter column referral_code set not null;
create unique index if not exists customers_referral_code_unique_idx on customers (lower(referral_code));

create table if not exists referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_customer_id uuid not null references customers(id) on delete cascade,
  referred_order_id uuid not null unique references orders(id) on delete cascade,
  referral_code text not null,
  status text not null default 'pending' check (status in ('pending', 'qualified', 'cancelled')),
  qualified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists referrals_referrer_idx on referrals (referrer_customer_id, status, created_at);

-- ============================================================
-- 4. Verified-purchase reviews
-- ============================================================
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete restrict,
  order_id uuid not null unique references orders(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  customer_name text not null,
  rating integer not null check (rating between 1 and 5),
  title text,
  comment text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reviews_product_status_idx on reviews (product_id, status, created_at desc);

-- ============================================================
-- 5. First-party conversion analytics
-- ============================================================
create table if not exists analytics_events (
  id bigint generated by default as identity primary key,
  event_type text not null check (event_type in (
    'page_view', 'product_view', 'checkout_started', 'order_created',
    'payment_submitted', 'payment_verified', 'order_fulfilled'
  )),
  session_id text,
  product_id uuid references products(id) on delete set null,
  order_id uuid references orders(id) on delete set null,
  path text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists analytics_events_type_created_idx on analytics_events (event_type, created_at desc);
create index if not exists analytics_events_session_idx on analytics_events (session_id, created_at desc);

-- ============================================================
-- 6. Abandoned-order reminder audit log
-- ============================================================
create table if not exists abandoned_order_reminders (
  id bigint generated by default as identity primary key,
  order_id uuid not null references orders(id) on delete cascade,
  reminder_type text not null check (reminder_type in ('15m', '2h', 'final', 'auto_cancel')),
  sent_at timestamptz not null default now(),
  unique (order_id, reminder_type)
);
create index if not exists abandoned_order_reminders_order_idx on abandoned_order_reminders (order_id, sent_at desc);

-- ============================================================
-- 7. updated_at triggers
-- ============================================================
drop trigger if exists coupons_set_updated_at on coupons;
create trigger coupons_set_updated_at before update on coupons
  for each row execute function set_updated_at();

drop trigger if exists reviews_set_updated_at on reviews;
create trigger reviews_set_updated_at before update on reviews
  for each row execute function set_updated_at();

-- ============================================================
-- 8. RLS
-- ============================================================
alter table coupons enable row level security;
alter table coupon_redemptions enable row level security;
alter table referrals enable row level security;
alter table reviews enable row level security;
alter table analytics_events enable row level security;
alter table abandoned_order_reminders enable row level security;

drop policy if exists reviews_public_approved on reviews;
create policy reviews_public_approved on reviews for select
  using (
    status = 'approved'
    or is_admin()
    or customer_id in (select id from customers where user_id = auth.uid())
  );

drop policy if exists referrals_owner_or_admin on referrals;
create policy referrals_owner_or_admin on referrals for select
  using (
    is_admin()
    or referrer_customer_id in (select id from customers where user_id = auth.uid())
  );

drop policy if exists coupons_admin_read on coupons;
create policy coupons_admin_read on coupons for select using (is_admin());

drop policy if exists coupon_redemptions_admin_read on coupon_redemptions;
create policy coupon_redemptions_admin_read on coupon_redemptions for select using (is_admin());

-- analytics/reminder rows are service-role/admin operational data only.

-- ============================================================
-- 9. Strong order arithmetic enforcement with discounts
-- ============================================================
create or replace function check_order_business_rules() returns trigger as $$
declare
  prod products%rowtype;
  st settings%rowtype;
  expected_subtotal numeric(10,2);
begin
  select * into prod from products where id = new.product_id;
  if prod.id is null then
    raise exception 'product_not_found';
  end if;

  if new.quantity > prod.max_quantity then
    raise exception 'quantity_exceeds_max';
  end if;

  expected_subtotal := round((prod.price_egp * new.quantity)::numeric, 2);
  if round(new.subtotal_egp::numeric, 2) <> expected_subtotal then
    raise exception 'subtotal_mismatch';
  end if;
  if new.discount_egp < 0 or new.discount_egp > new.subtotal_egp then
    raise exception 'invalid_discount';
  end if;
  if round(new.total_egp::numeric, 2) <> round((new.subtotal_egp - new.discount_egp)::numeric, 2) then
    raise exception 'total_mismatch';
  end if;

  select * into st from settings where id = 1;
  if new.payment_method = 'instapay' and not coalesce(st.instapay_enabled, true) then
    raise exception 'payment_method_disabled';
  end if;
  if new.payment_method = 'telda' and not coalesce(st.telda_enabled, true) then
    raise exception 'payment_method_disabled';
  end if;

  return new;
end;
$$ language plpgsql set search_path = public, pg_temp;
revoke all on function check_order_business_rules() from public, anon, authenticated;

-- ============================================================
-- 10. Improve default legal copy only when still empty/placeholder
-- ============================================================
update settings
set tagline = case when tagline = 'International subscriptions. Pay locally.' then 'App subscriptions. Pay locally in EGP.' else tagline end
where id = 1;
