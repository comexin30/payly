-- Payly — Phase 11: transaction reference control-character hardening
-- (spec §8). submit_payment() already enforces length bounds (3-120,
-- trimmed) and a case-insensitive per-method uniqueness constraint
-- (payments_method_reference_unique, 0004), but did not reject embedded
-- control characters (e.g. newlines, tabs, NUL) in the reference a
-- customer types in — these have no place in a real InstaPay/Telda
-- reference and could otherwise be used to smuggle log-injection-style
-- payloads or malformed data into the payments table. Real Egyptian
-- InstaPay/Telda references are short alphanumeric/dash/slash strings, so
-- rejecting control characters cannot reject a legitimate reference.

create or replace function submit_payment(
  p_order_number text,
  p_email text,
  p_method payment_method,
  p_submitted_amount_egp numeric,
  p_transaction_reference text,
  p_screenshot_path text default null
) returns orders as $$
declare
  order_row orders%rowtype;
  existing_active_count integer;
  trimmed_reference text := trim(coalesce(p_transaction_reference, ''));
begin
  if length(trimmed_reference) < 3 or length(trimmed_reference) > 120 then
    raise exception 'invalid_reference';
  end if;
  if trimmed_reference ~ '[[:cntrl:]]' then
    raise exception 'invalid_reference';
  end if;

  -- Reject null/zero/negative amounts and anything that isn't a valid
  -- 2-decimal-place EGP value (e.g. 3 decimal places from a client-side
  -- float artifact) before comparing against the order total at all.
  if p_submitted_amount_egp is null or p_submitted_amount_egp <= 0 then
    raise exception 'invalid_amount';
  end if;
  if round(p_submitted_amount_egp, 2) <> p_submitted_amount_egp then
    raise exception 'invalid_amount';
  end if;

  select * into order_row
    from orders
    where order_number = p_order_number
      and lower(customer_email) = lower(p_email)
    for update;

  if order_row.id is null then
    raise exception 'order_not_found';
  end if;

  if order_row.status not in ('pending_payment', 'payment_verification') then
    raise exception 'order_not_payable';
  end if;

  if order_row.payment_method <> p_method then
    raise exception 'payment_method_mismatch';
  end if;

  if p_submitted_amount_egp <> order_row.total_egp then
    raise exception 'amount_mismatch';
  end if;

  select count(*) into existing_active_count
    from payments
    where order_id = order_row.id
      and verification_status in ('pending', 'verified');

  if existing_active_count > 0 then
    raise exception 'duplicate_active_payment';
  end if;

  insert into payments (
    order_id, method, expected_amount_egp, submitted_amount_egp,
    transaction_reference, screenshot_path, verification_status
  ) values (
    order_row.id, p_method, order_row.total_egp, p_submitted_amount_egp,
    trimmed_reference, p_screenshot_path, 'pending'
  );

  insert into order_status_history (order_id, previous_status, status, note)
  values (order_row.id, order_row.status, 'payment_verification', 'Payment submitted by customer.');

  update orders set status = 'payment_verification'
    where id = order_row.id
    returning * into order_row;

  return order_row;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function submit_payment(text, text, payment_method, numeric, text, text) from public, anon, authenticated;
grant execute on function submit_payment(text, text, payment_method, numeric, text, text) to service_role;
