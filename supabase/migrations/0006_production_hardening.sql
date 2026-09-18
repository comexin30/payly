-- Payly — Phase 5: production hardening.
-- Run this AFTER 0001-0005. Safe to re-run (idempotent).
--
-- FIXES:
-- (1) admin_set_order_status() now enforces the SAME transition map as
--     src/lib/orderStatus.ts (ALLOWED_TRANSITIONS) inside the database, so
--     the database is authoritative even if the Next.js API validation is
--     bypassed and the RPC is called directly.
-- (2) generate_order_number() now uses the Africa/Cairo calendar date
--     instead of UTC, so PAY-YYYYMMDD-XXXX rolls over at Cairo midnight.
--     Still concurrency-safe: same row-lock-via-UPSERT pattern as before,
--     just keyed by the Cairo date instead of the UTC date.
-- (3) submit_payment() now requires EXACT equality between the submitted
--     amount and the order total (no more 0.01 tolerance), and rejects
--     amounts that aren't valid non-negative 2-decimal EGP values.
-- (4) orders.payment_method is now NOT NULL — a valid order always has a
--     selected payment method; the database no longer allows the browser
--     (or a direct RPC/REST call) to create an order without one.
-- (5) order_status_history gains previous_status (a real OLD -> NEW audit
--     trail, not just the resulting status) and is made fully immutable —
--     not even the service role can UPDATE/DELETE a history row, only
--     ever INSERT.
-- (6) payments / fulfillments: admin-only columns (admin_note, verified_by,
--     screenshot_path, admin_notes, fulfilled_by) are no longer reachable
--     by the anon/authenticated Postgres roles at all — previously RLS let
--     an authenticated customer SELECT their own payments/fulfillments row
--     in full, and only the app's own queries happened to select fewer
--     columns. That is not real protection: anyone with the public anon
--     key and their own session JWT could call the Supabase REST API
--     directly and read those columns. Customer-safe views now carry the
--     public columns; the base tables are readable only by service_role.
-- (7) A real support conversation system: support_messages holds full
--     ticket history (many customer/admin messages), not just one message
--     + one response. Existing ticket data is migrated in, not discarded.

-- ============================================================
-- 1. ORDER STATE MACHINE — enforced in the database
-- ============================================================

-- Mirrors src/lib/orderStatus.ts ALLOWED_TRANSITIONS exactly. Kept as a
-- separate function (rather than inlined) so it's easy to audit against
-- the TypeScript source of truth and reuse elsewhere if needed.
--
-- Note: payment_confirmed is only reachable via admin_verify_payment(),
-- and payment_verification only via submit_payment() — both already
-- enforce their own from-state and are unaffected by this function. This
-- map governs only the generic admin_set_order_status() transitions.
create or replace function order_transition_allowed(p_from order_status, p_to order_status)
returns boolean as $$
begin
  if p_from = p_to then
    return true; -- no-op, callers short-circuit this themselves too
  end if;
  return case p_from
    when 'pending_payment' then p_to = 'cancelled'
    when 'payment_verification' then p_to = 'cancelled'
    when 'payment_confirmed' then p_to in ('processing', 'cancelled', 'refunded')
    when 'processing' then p_to in ('fulfilled', 'cancelled', 'refunded')
    when 'fulfilled' then p_to in ('completed', 'refunded')
    when 'completed' then p_to = 'refunded'
    when 'cancelled' then false
    when 'refunded' then false
    else false
  end;
end;
$$ language plpgsql immutable;

revoke all on function order_transition_allowed(order_status, order_status) from public, anon, authenticated;
grant execute on function order_transition_allowed(order_status, order_status) to service_role;

create or replace function admin_set_order_status(
  p_order_id uuid,
  p_expected_status order_status,
  p_new_status order_status,
  p_actor uuid,
  p_note text default null
) returns orders as $$
declare
  result orders;
  v_previous_status order_status;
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

  -- Database-authoritative state machine: reject any transition not on the
  -- allow-list, even if the caller (a compromised/buggy API route, or a
  -- direct RPC call bypassing Next.js entirely) claims it's fine.
  if not order_transition_allowed(p_expected_status, p_new_status) then
    raise exception 'invalid_transition';
  end if;

  v_previous_status := result.status;

  update orders set status = p_new_status where id = p_order_id returning * into result;

  insert into order_status_history (order_id, previous_status, status, changed_by, note)
  values (p_order_id, v_previous_status, p_new_status, p_actor, p_note);

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function admin_set_order_status(uuid, order_status, order_status, uuid, text) from public, anon, authenticated;
grant execute on function admin_set_order_status(uuid, order_status, order_status, uuid, text) to service_role;

-- ============================================================
-- 2. ORDER NUMBER GENERATION — Africa/Cairo calendar date
-- ============================================================

create or replace function generate_order_number() returns text as $$
declare
  today date := (now() at time zone 'Africa/Cairo')::date;
  next_seq integer;
begin
  insert into order_number_counters (day, counter)
  values (today, 1)
  on conflict (day) do update set counter = order_number_counters.counter + 1
  returning counter into next_seq;

  return 'PAY-' || to_char(today, 'YYYYMMDD') || '-' || lpad(next_seq::text, 4, '0');
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
-- (Grants for this function were already set to service_role only in
-- 0004_security_hardening_2.sql and are unaffected by this replace.)

-- ============================================================
-- 3. orders.payment_method — NOT NULL
-- ============================================================

-- Backfill safety net: the app has always required payment_method at
-- checkout (src/app/api/orders/route.ts), so this should affect zero rows
-- in practice. If any pre-existing row somehow has no method, default it
-- to instapay rather than leaving the column nullable — an admin can
-- correct it manually afterward.
update orders set payment_method = 'instapay' where payment_method is null;
alter table orders alter column payment_method set not null;

-- ============================================================
-- 4. PAYMENT AMOUNT — exact equality, valid 2-decimal EGP values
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

  -- payment_method is NOT NULL as of this migration, so this always
  -- applies — kept as an explicit comparison (not reliant on nullability).
  if order_row.payment_method <> p_method then
    raise exception 'payment_method_mismatch';
  end if;

  -- Exact equality, not a tolerance comparison: prices are stored as
  -- authoritative 2-decimal EGP values, so there is no legitimate reason
  -- for the submitted amount to differ even by a cent.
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

-- ============================================================
-- 5. order_status_history — real OLD -> NEW audit trail, immutable
-- ============================================================

alter table order_status_history add column if not exists previous_status order_status;

-- Backfill previous_status for existing rows using each order's history
-- ordered by time (best-effort; the very first row per order legitimately
-- has no previous status).
with ordered as (
  select
    id,
    order_id,
    status,
    lag(status) over (partition by order_id order by created_at, id) as prev
  from order_status_history
)
update order_status_history h
set previous_status = ordered.prev
from ordered
where h.id = ordered.id and h.previous_status is null;

-- Update the INSERT-only trigger (order creation) to also set
-- previous_status = null explicitly (it already defaults to null; this
-- just documents the intent).
create or replace function log_order_status_change() returns trigger as $$
begin
  if (tg_op = 'INSERT') then
    insert into order_status_history (order_id, previous_status, status)
    values (new.id, null, new.status);
  end if;
  return new;
end;
$$ language plpgsql;

-- Update admin_verify_payment / admin_reject_payment / admin_upsert_fulfillment
-- to record previous_status too.
create or replace function admin_verify_payment(
  p_payment_id uuid,
  p_actor uuid
) returns orders as $$
declare
  pay payments;
  result orders;
  v_previous_status order_status;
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
  if result.status <> 'payment_verification' then
    raise exception 'order_not_awaiting_verification';
  end if;
  v_previous_status := result.status;

  update payments
    set verification_status = 'verified',
        verified_by = p_actor,
        verified_at = now(),
        rejection_reason = null
    where id = p_payment_id;

  update orders set status = 'payment_confirmed' where id = pay.order_id returning * into result;

  insert into order_status_history (order_id, previous_status, status, changed_by, note)
  values (pay.order_id, v_previous_status, 'payment_confirmed', p_actor, 'Payment verified.');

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
  v_previous_status order_status;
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
  v_previous_status := result.status;

  update payments
    set verification_status = 'rejected',
        rejection_reason = p_reason,
        verified_by = p_actor,
        verified_at = now()
    where id = p_payment_id;

  update orders set status = 'pending_payment' where id = pay.order_id returning * into result;

  insert into order_status_history (order_id, previous_status, status, changed_by, note)
  values (pay.order_id, v_previous_status, 'pending_payment', p_actor, 'Payment rejected: ' || p_reason);

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

create or replace function admin_upsert_fulfillment(
  p_order_id uuid,
  p_actor uuid,
  p_method fulfillment_method,
  p_delivery_details text,
  p_customer_instructions text,
  p_admin_notes text,
  p_mark_fulfilled boolean
) returns fulfillments as $$
declare
  result fulfillments;
  order_row orders;
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then
    raise exception 'not_authorized';
  end if;

  select * into order_row from orders where id = p_order_id for update;
  if order_row.id is null then
    raise exception 'order_not_found';
  end if;

  insert into fulfillments (order_id, method, delivery_details, customer_instructions, admin_notes)
  values (p_order_id, p_method, p_delivery_details, p_customer_instructions, p_admin_notes)
  on conflict (order_id) do update set
    method = excluded.method,
    delivery_details = excluded.delivery_details,
    customer_instructions = excluded.customer_instructions,
    admin_notes = excluded.admin_notes
  returning * into result;

  if p_mark_fulfilled then
    if order_row.status <> 'processing' then
      raise exception 'order_not_processing';
    end if;

    update fulfillments set fulfilled_by = p_actor, fulfilled_at = now()
      where order_id = p_order_id
      returning * into result;

    update orders set status = 'fulfilled' where id = p_order_id;

    insert into order_status_history (order_id, previous_status, status, changed_by, note)
    values (p_order_id, order_row.status, 'fulfilled', p_actor, 'Order fulfilled.');
  end if;

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function admin_upsert_fulfillment(uuid, uuid, fulfillment_method, text, text, text, boolean) from public, anon, authenticated;
grant execute on function admin_upsert_fulfillment(uuid, uuid, fulfillment_method, text, text, text, boolean) to service_role;

-- Immutability: order_status_history is an audit trail. Nobody — not even
-- the service role — should UPDATE or DELETE a row after the fact; the
-- only legitimate operation is INSERT (via the functions above or the
-- creation trigger). This closes the gap where a table-level grant slip
-- could otherwise let a bug silently rewrite history.
create or replace function forbid_order_status_history_mutation() returns trigger as $$
begin
  raise exception 'order_status_history is immutable; % is not allowed', tg_op;
end;
$$ language plpgsql;

drop trigger if exists order_status_history_immutable on order_status_history;
create trigger order_status_history_immutable
  before update or delete on order_status_history
  for each row execute function forbid_order_status_history_mutation();

revoke insert, update, delete on order_status_history from anon, authenticated;
-- SELECT remains governed by the existing order_status_history_owner_or_admin
-- RLS policy from 0001_baseline.sql.

-- ============================================================
-- 6. RLS COLUMN EXPOSURE — customer-safe views for payments/fulfillments
-- ============================================================

-- security_invoker means the view runs with the *querying* role's own
-- permissions and RLS, not the view owner's — so the existing
-- payments_owner_or_admin / fulfillments_owner_or_admin policies on the
-- base tables still fully govern which ROWS are visible. This view only
-- narrows which COLUMNS are exposed.
create or replace view payments_customer_view
  with (security_invoker = true) as
  select
    id,
    order_id,
    method,
    expected_amount_egp,
    submitted_amount_egp,
    transaction_reference,
    verification_status,
    rejection_reason,
    created_at,
    updated_at
  from payments;
-- Deliberately excluded: admin_note, verified_by, screenshot_path.

create or replace view fulfillments_customer_view
  with (security_invoker = true) as
  select
    id,
    order_id,
    method,
    delivery_details,
    customer_instructions,
    fulfilled_at,
    created_at,
    updated_at
  from fulfillments;
-- Deliberately excluded: admin_notes, fulfilled_by.

grant select on payments_customer_view to authenticated, anon;
grant select on fulfillments_customer_view to authenticated, anon;

-- The app itself never queries these base tables as anon/authenticated —
-- every read goes through Next.js API routes using the service-role key
-- (which bypasses RLS and these grants entirely). Revoking SELECT here
-- closes direct-PostgREST access to the admin-only columns; it does not
-- change any behavior the app relies on.
revoke select on payments from authenticated, anon;
revoke select on fulfillments from authenticated, anon;
grant select on payments to service_role;
grant select on fulfillments to service_role;

-- ============================================================
-- 7. SUPPORT CONVERSATION SYSTEM
-- ============================================================

create table if not exists support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references support_tickets (id) on delete cascade,
  sender_type text not null check (sender_type in ('customer', 'admin')),
  -- auth.users id of the sender when known (authenticated customer or
  -- admin). Null for guest-submitted messages.
  sender_user_id uuid,
  message text not null,
  created_at timestamptz not null default now()
);
create index if not exists support_messages_ticket_id_idx on support_messages (ticket_id, created_at);

alter table support_messages enable row level security;

drop policy if exists support_messages_owner_or_admin on support_messages;
create policy support_messages_owner_or_admin on support_messages for select
  using (
    is_admin()
    or ticket_id in (
      select id from support_tickets where
        customer_id in (select id from customers where user_id = auth.uid())
        or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );
-- No insert/update/delete policy: all writes go through the service-role
-- key from server-validated /api/support and /api/admin/support routes,
-- which are responsible for authorizing who may post to a given ticket
-- (see FIX 11 — authenticated users are tied to their own auth identity,
-- never an arbitrary client-supplied email/order number).
revoke insert, update, delete on support_messages from anon, authenticated;

-- Migrate existing single message/response data into the conversation
-- table so nothing is lost. Safe to re-run: guarded by NOT EXISTS.
insert into support_messages (ticket_id, sender_type, sender_user_id, message, created_at)
select st.id, 'customer', st.customer_id_user, st.message, st.created_at
from (
  select
    id, message, created_at, customer_id,
    (select user_id from customers c where c.id = support_tickets.customer_id) as customer_id_user
  from support_tickets
) st
where not exists (
  select 1 from support_messages sm where sm.ticket_id = st.id and sm.sender_type = 'customer'
);

insert into support_messages (ticket_id, sender_type, sender_user_id, message, created_at)
select id, 'admin', responded_by, response, coalesce(responded_at, updated_at, created_at)
from support_tickets
where response is not null and length(trim(response)) > 0
  and not exists (
    select 1 from support_messages sm where sm.ticket_id = support_tickets.id and sm.sender_type = 'admin'
  );

-- support_tickets.message/response/responded_by/responded_at are kept
-- (not dropped) for backward compatibility with existing data/queries,
-- but are now considered deprecated in favor of support_messages. New
-- code should read/write support_messages exclusively.
comment on column support_tickets.message is 'Deprecated: initial message, now duplicated as the first support_messages row. Do not write new data here.';
comment on column support_tickets.response is 'Deprecated: first admin reply, now duplicated in support_messages. Do not write new data here.';
