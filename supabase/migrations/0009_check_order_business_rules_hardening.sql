-- Payly — Phase 9: final SECURITY DEFINER audit fix.
--
-- FIX (spec §1 final audit): check_order_business_rules() (introduced in
-- 0007_products_settings.sql) was left as SECURITY DEFINER without the
-- explicit REVOKE ALL that every other trigger-only function in this
-- project received in 0004_security_hardening_2.sql. Two problems:
--
-- (1) SECURITY DEFINER is unnecessary here. The function only SELECTs
--     from products and settings to validate quantity/payment-method
--     business rules before an order insert. The `orders` table has no
--     INSERT/UPDATE RLS policy at all (see 0001_baseline.sql comments) —
--     the only role that can ever insert into `orders` is service_role,
--     which bypasses RLS entirely regardless of the trigger's security
--     context. Running this trigger as SECURITY DEFINER therefore grants
--     no functionality; it only adds unnecessary elevated-privilege
--     surface (the function would run as the table owner instead of the
--     invoking role for any future, currently-unforeseen call path).
--     Least privilege: drop SECURITY DEFINER so it runs as SECURITY
--     INVOKER (the Postgres default).
-- (2) It was missing the explicit `revoke all ... from public, anon,
--     authenticated` that its sibling trigger functions (set_updated_at,
--     log_order_status_change, check_payment_submission,
--     handle_new_customer_user) all have. Trigger functions returning
--     `trigger` cannot be invoked directly via SQL/RPC regardless, but the
--     explicit revoke is added for defense-in-depth and audit consistency
--     with the rest of the schema.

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
$$ language plpgsql set search_path = public, pg_temp;

revoke all on function check_order_business_rules() from public, anon, authenticated;
