-- Payly — Phase 7: product/settings configurability, enforced in the
-- database (not just the API).
--
-- FIXES:
-- (12) Currency stays intentionally EGP-only (settings.currency is already
--      a single site-wide value as of 0001_baseline.sql) — no fake
--      per-product currency is added. Documented in src/lib/types.ts.
-- (13) products.max_quantity replaces the hard-coded checkout "max 10".
-- (14) products.display_position lets admins control storefront ordering
--      explicitly instead of relying solely on featured + created_at.
-- (16) settings.instapay_enabled / settings.telda_enabled: checkout must
--      never offer, and the database must never accept, a disabled
--      payment method — enforced below with a trigger, not just the API.

alter table products add column if not exists max_quantity integer not null default 10;
alter table products add column if not exists display_position integer not null default 0;

alter table products drop constraint if exists products_max_quantity_check;
alter table products add constraint products_max_quantity_check check (max_quantity > 0);

create index if not exists products_display_position_idx on products (display_position, created_at);

alter table settings add column if not exists instapay_enabled boolean not null default true;
alter table settings add column if not exists telda_enabled boolean not null default true;

-- Database-level enforcement (defense in depth beyond the Next.js API):
-- an order can never be inserted with a quantity over the product's
-- configured max, or with a payment method that's currently disabled in
-- settings — even via a direct RPC/REST call that bypasses /api/orders
-- entirely.
create or replace function check_order_business_rules() returns trigger as $$
declare
  prod products%rowtype;
  st settings%rowtype;
begin
  select * into prod from products where id = new.product_id;
  if prod.id is null then
    raise exception 'product_not_found';
  end if;

  if new.quantity > prod.max_quantity then
    raise exception 'quantity_exceeds_max';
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
$$ language plpgsql security definer set search_path = public, pg_temp;

drop trigger if exists orders_check_business_rules on orders;
create trigger orders_check_business_rules
  before insert on orders
  for each row execute function check_order_business_rules();

-- Note: this only guards order *creation*. It intentionally does not
-- retroactively block payment submission on an order whose method was
-- disabled *after* the order was already placed — that order was created
-- validly and should remain payable via the method the customer already
-- committed to.
