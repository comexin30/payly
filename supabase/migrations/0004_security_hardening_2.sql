-- Payly — Phase 3 security hardening
-- Run this AFTER 0001, 0002, 0003.
-- Safe to re-run (idempotent).
--
-- FIXES:
-- (A) spec §5/§6 CRITICAL BLOCKER — none of the previous SECURITY DEFINER
--     functions had explicit GRANT/REVOKE statements. Postgres grants
--     EXECUTE on newly created functions to PUBLIC by default, which means
--     anon/authenticated could call e.g. admin_verify_payment(...) directly
--     via PostgREST /rest/v1/rpc/, completely bypassing the Next.js admin
--     session check. This migration revokes that and grants EXECUTE only
--     to the roles that legitimately need it.
-- (B) Defense in depth: the admin_* functions now also verify p_actor is
--     really an admin_users row *inside the function body*, so correctness
--     does not depend solely on the GRANT/REVOKE above or on the calling
--     API route remembering to check the session.
-- (C) spec §8C — a new atomic submit_payment() function replaces the
--     insert-then-separate-update pattern in /api/payments, so the
--     pending_payment -> payment_verification transition is always
--     recorded in order_status_history, payment method is verified against
--     the order's selected method, and everything happens under a single
--     row lock.

-- ============================================================
-- A. LOCK DOWN EXECUTE PRIVILEGES ON PRIVILEGED FUNCTIONS
-- ============================================================

-- is_admin() is intentionally the exception: it is invoked *inside* RLS
-- policies that run as anon/authenticated (e.g. products_public_read,
-- orders_owner_or_admin), so those roles must retain EXECUTE. It is safe
-- to expose: it takes no input and only returns a boolean derived from
-- auth.uid(), never any row data.
grant execute on function is_admin() to anon, authenticated;

-- Everything else below is either an internal admin RPC or a
-- server-only utility. None of these should ever be reachable with the
-- anon or authenticated (customer) JWT — only the service-role key
-- (used exclusively in trusted Next.js API routes) may call them.
revoke all on function generate_order_number() from public, anon, authenticated;
grant execute on function generate_order_number() to service_role;

revoke all on function check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function check_rate_limit(text, integer, integer) to service_role;

revoke all on function admin_set_order_status(uuid, order_status, order_status, uuid, text) from public, anon, authenticated;
grant execute on function admin_set_order_status(uuid, order_status, order_status, uuid, text) to service_role;

revoke all on function admin_verify_payment(uuid, uuid) from public, anon, authenticated;
grant execute on function admin_verify_payment(uuid, uuid) to service_role;

revoke all on function admin_reject_payment(uuid, uuid, text) from public, anon, authenticated;
grant execute on function admin_reject_payment(uuid, uuid, text) to service_role;

-- Trigger-only functions: these are invoked implicitly by Postgres when a
-- trigger fires (as the table owner), never called directly by clients,
-- but PostgREST would still expose a bare `create function` as a callable
-- RPC unless we revoke it. Lock them down too, for completeness.
revoke all on function set_updated_at() from public, anon, authenticated;
revoke all on function log_order_status_change() from public, anon, authenticated;
revoke all on function check_payment_submission() from public, anon, authenticated;
revoke all on function handle_new_customer_user() from public, anon, authenticated;

-- ============================================================
-- B. DEFENSE IN DEPTH — verify p_actor is really an admin *inside* the
-- function body, so these are safe even if a future migration or manual
-- dashboard change accidentally re-grants EXECUTE to a broader role.
-- ============================================================

create or replace function admin_set_order_status(
  p_order_id uuid,
  p_expected_status order_status,
  p_new_status order_status,
  p_actor uuid,
  p_note text default null
) returns orders as $$
declare
  result orders;
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then
    raise exception 'not_authorized';
  end if;

  select * into result from orders where id = p_order_id for update;

  if result.id is null then
    raise exception 'order_not_found';
  end if;
  if result.status <> p_expected_status then
    raise exception 'order_status_stale';
  end if;
  if p_expected_status = p_new_status then
    return result; -- no-op
  end if;

  update orders set status = p_new_status where id = p_order_id returning * into result;

  insert into order_status_history (order_id, status, changed_by, note)
  values (p_order_id, p_new_status, p_actor, p_note);

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

create or replace function admin_verify_payment(
  p_payment_id uuid,
  p_actor uuid
) returns orders as $$
declare
  pay payments;
  result orders;
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then
    raise exception 'not_authorized';
  end if;

  select * into pay from payments where id = p_payment_id for update;
  if pay.id is null then
    raise exception 'payment_not_found';
  end if;
  if pay.verification_status <> 'pending' then
    raise exception 'payment_not_pending';
  end if;

  select * into result from orders where id = pay.order_id for update;
  if result.id is null then
    raise exception 'order_not_found';
  end if;
  -- Only verify a payment that belongs to an order actually awaiting
  -- verification (spec §8A) — guards against a payment row that somehow
  -- predates/outlives its order's current state.
  if result.status <> 'payment_verification' then
    raise exception 'order_not_awaiting_verification';
  end if;

  update payments
    set verification_status = 'verified',
        verified_by = p_actor,
        verified_at = now(),
        rejection_reason = null
    where id = p_payment_id;

  update orders set status = 'payment_confirmed' where id = pay.order_id returning * into result;

  insert into order_status_history (order_id, status, changed_by, note)
  values (pay.order_id, 'payment_confirmed', p_actor, 'Payment verified.');

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

create or replace function admin_reject_payment(
  p_payment_id uuid,
  p_actor uuid,
  p_reason text
) returns orders as $$
declare
  pay payments;
  result orders;
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then
    raise exception 'not_authorized';
  end if;
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'reason_required';
  end if;

  select * into pay from payments where id = p_payment_id for update;
  if pay.id is null then
    raise exception 'payment_not_found';
  end if;
  if pay.verification_status <> 'pending' then
    raise exception 'payment_not_pending';
  end if;

  select * into result from orders where id = pay.order_id for update;
  if result.id is null then
    raise exception 'order_not_found';
  end if;
  if result.status <> 'payment_verification' then
    raise exception 'order_not_awaiting_verification';
  end if;

  update payments
    set verification_status = 'rejected',
        rejection_reason = p_reason,
        verified_by = p_actor,
        verified_at = now()
    where id = p_payment_id;

  update orders set status = 'pending_payment' where id = pay.order_id returning * into result;

  insert into order_status_history (order_id, status, changed_by, note)
  values (pay.order_id, 'pending_payment', p_actor, 'Payment rejected: ' || p_reason);

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

-- ============================================================
-- C. ATOMIC submit_payment() — spec §8C/§9/§10/§11/§12
-- Replaces the "insert payment row, then separately UPDATE orders.status"
-- pattern in the API route. Everything below happens in one transaction
-- under a row lock on the order, so:
--   - the order's payment_method is authoritative (client-supplied method
--     is validated against it, never trusted on its own)
--   - the expected amount is read from the order, not the request
--   - the pending_payment -> payment_verification transition is always
--     paired with an order_status_history row (fixes the missing-history
--     bug — the orders_log_status_change trigger only fires on INSERT)
--   - duplicate active payments are rejected under the same lock that
--     protects order status, closing the race the BEFORE INSERT trigger
--     alone could theoretically leave open between two concurrent calls
-- ============================================================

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
  if p_submitted_amount_egp is null or p_submitted_amount_egp <= 0 then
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

  -- Never trust the client's chosen method independently of what the
  -- order was actually placed with (spec §9).
  if order_row.payment_method is not null and order_row.payment_method <> p_method then
    raise exception 'payment_method_mismatch';
  end if;

  -- Amount is compared to the authoritative order total, not anything the
  -- browser sends otherwise (spec §10). Small numeric tolerance for
  -- floating point round-trip through form data.
  if abs(order_row.total_egp - p_submitted_amount_egp) > 0.01 then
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

  update orders set status = 'payment_verification'
    where id = order_row.id
    returning * into order_row;

  insert into order_status_history (order_id, status, note)
  values (order_row.id, 'payment_verification', 'Payment submitted by customer.');

  return order_row;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function submit_payment(text, text, payment_method, numeric, text, text) from public, anon, authenticated;
grant execute on function submit_payment(text, text, payment_method, numeric, text, text) to service_role;
