-- Ensure the public launch promo FIRST10 is strictly limited to the first
-- 10 customers total and 1 redemption per customer.
update public.coupons
set
  max_redemptions = 10,
  per_customer_limit = 1
where upper(code) = 'FIRST10';
