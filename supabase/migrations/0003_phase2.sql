-- Payly — Phase 2: customer auth/dashboard, transactional status changes,
-- rate limiting, support workflow, secure uploads.
-- Run this AFTER 0001_baseline.sql and 0002_phase1_hardening.sql.
-- Safe to re-run (idempotent).

-- ============================================================
-- 1. GUEST ORDER TRACKING TOKEN
-- A high-entropy, unguessable token per order, used as an alternative to
-- "order number + email" lookup (which is enumerable: order numbers are
-- sequential per day). The token is emailed to the customer at checkout
-- and lets them (or a support agent) open the order status page directly
-- without re-entering/guessing anything.
-- ============================================================
alter table orders add column if not exists guest_token uuid not null default gen_random_uuid();
create unique index if not exists orders_guest_token_unique on orders (guest_token);

-- ============================================================
-- 2. RATE LIMITING (works across serverless instances — backed by Postgres,
-- not in-process memory, so it is correct in a multi-instance deployment).
-- Fixed-window counter keyed by an arbitrary string (e.g. "order:1.2.3.4"
-- or "admin-status:<uuid>"), bucketed into windows of `window_seconds`.
-- ============================================================
create table if not exists rate_limits (
  rl_key text not null,
  window_start bigint not null, -- epoch seconds, floored to the window
  count integer not null default 0,
  primary key (rl_key, window_start)
);
alter table rate_limits enable row level security;
-- No policies: default-deny for anon/authenticated. Only the service-role
-- key (via the check_rate_limit function below, or directly) touches this.

-- Opportunistic cleanup index so old windows can be pruned cheaply.
create index if not exists rate_limits_window_start_idx on rate_limits (window_start);

-- Atomically increments the counter for the current window and reports
-- whether the caller is still within the limit. The INSERT .. ON CONFLICT
-- DO UPDATE takes a row lock, so concurrent requests from many serverless
-- instances are still serialized correctly by Postgres itself.
create or replace function check_rate_limit(
  p_key text,
  p_window_seconds integer,
  p_max_count integer
) returns table (allowed boolean, current_count integer, retry_after_seconds integer) as $$
declare
  bucket bigint := (floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds)::bigint;
  new_count integer;
begin
  insert into rate_limits (rl_key, window_start, count)
  values (p_key, bucket, 1)
  on conflict (rl_key, window_start) do update set count = rate_limits.count + 1
  returning count into new_count;

  return query select
    new_count <= p_max_count,
    new_count,
    greatest(0, (bucket + p_window_seconds - extract(epoch from now())::bigint))::integer;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

-- ============================================================
-- 3. TRANSACTIONAL, AUDITED ORDER STATUS CHANGES
-- Every status change (however it happens) must produce exactly one
-- immutable order_status_history row with the previous/next status, the
-- acting admin (or null for system/customer-triggered events), and an
-- optional note — and the order row + history row must change atomically.
-- To guarantee that, status changes go through these SECURITY DEFINER
-- functions instead of a plain UPDATE from the API route. The old
-- "log everything via an UPDATE trigger" approach is kept for INSERT only
-- (so order creation still logs its initial status); the UPDATE branch is
-- removed so there is exactly one history row per change, not two.
-- ============================================================

create or replace function log_order_status_change() returns trigger as $$
begin
  if (tg_op = 'INSERT') then
    insert into order_status_history (order_id, status) values (new.id, new.status);
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists orders_log_status_change on orders;
create trigger orders_log_status_change after insert on orders
  for each row execute function log_order_status_change();

-- Generic admin-initiated transition (spec §6). p_expected_status is the
-- status the caller last observed — never trust a client-supplied "previous
-- status" for the actual decision, but do use it for optimistic
-- concurrency so a stale admin UI can't silently clobber a newer change.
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

-- Verify payment + confirm order atomically (spec §7).
create or replace function admin_verify_payment(
  p_payment_id uuid,
  p_actor uuid
) returns orders as $$
declare
  pay payments;
  result orders;
begin
  select * into pay from payments where id = p_payment_id for update;
  if pay.id is null then
    raise exception 'payment_not_found';
  end if;
  if pay.verification_status <> 'pending' then
    raise exception 'payment_not_pending';
  end if;

  update payments
    set verification_status = 'verified',
        verified_by = p_actor,
        verified_at = now(),
        rejection_reason = null
    where id = p_payment_id;

  select * into result from orders where id = pay.order_id for update;
  update orders set status = 'payment_confirmed' where id = pay.order_id returning * into result;

  insert into order_status_history (order_id, status, changed_by, note)
  values (pay.order_id, 'payment_confirmed', p_actor, 'Payment verified.');

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

-- Reject payment + return order to pending_payment atomically (spec §7).
create or replace function admin_reject_payment(
  p_payment_id uuid,
  p_actor uuid,
  p_reason text
) returns orders as $$
declare
  pay payments;
  result orders;
begin
  select * into pay from payments where id = p_payment_id for update;
  if pay.id is null then
    raise exception 'payment_not_found';
  end if;
  if pay.verification_status <> 'pending' then
    raise exception 'payment_not_pending';
  end if;

  update payments
    set verification_status = 'rejected',
        rejection_reason = p_reason,
        verified_by = p_actor,
        verified_at = now()
    where id = p_payment_id;

  select * into result from orders where id = pay.order_id for update;
  update orders set status = 'pending_payment' where id = pay.order_id returning * into result;

  insert into order_status_history (order_id, status, changed_by, note)
  values (pay.order_id, 'pending_payment', p_actor, 'Payment rejected: ' || p_reason);

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

-- ============================================================
-- 4. SUPPORT TICKET WORKFLOW
-- The table already existed but nothing wrote to or read from it end to
-- end. Add the columns needed for a real workflow and let customers see
-- their own tickets (same ownership rule as orders).
-- ============================================================
alter table support_tickets add column if not exists customer_id uuid references customers (id) on delete set null;
alter table support_tickets add column if not exists response text;
alter table support_tickets add column if not exists responded_by uuid references admin_users (user_id);
alter table support_tickets add column if not exists responded_at timestamptz;
alter table support_tickets add column if not exists updated_at timestamptz not null default now();

do $$ begin
  alter table support_tickets add constraint support_tickets_status_check
    check (status in ('open', 'in_progress', 'resolved', 'closed'));
exception when duplicate_object then null; end $$;

do $$ begin
  create trigger support_tickets_set_updated_at before update on support_tickets
    for each row execute function set_updated_at();
exception when duplicate_object then null; end $$;

create index if not exists support_tickets_order_id_idx on support_tickets (order_id);
create index if not exists support_tickets_status_idx on support_tickets (status);

-- Customers can see their own tickets (by customer_id or matching email);
-- admins can see and manage all of them. All writes still go through the
-- server (service-role key) — there is deliberately no insert/update
-- policy for anon/authenticated here.
drop policy if exists support_tickets_admin_read on support_tickets;
drop policy if exists support_tickets_owner_or_admin on support_tickets;
create policy support_tickets_owner_or_admin on support_tickets for select
  using (
    is_admin()
    or customer_id in (select id from customers where user_id = auth.uid())
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- ============================================================
-- 4b. AUTO-CREATE A customers ROW WHEN SOMEONE SIGNS UP
-- The signup form passes full_name/whatsapp as auth user metadata
-- (supabase.auth.signUp({ options: { data: { full_name, whatsapp } } }))
-- so the profile exists immediately regardless of whether email
-- confirmation is required before a session is issued.
-- ============================================================
create or replace function handle_new_customer_user() returns trigger as $$
begin
  insert into customers (user_id, full_name, email, whatsapp)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data ->> 'whatsapp', '')
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

do $$ begin
  create trigger on_auth_user_created_customer
    after insert on auth.users
    for each row execute function handle_new_customer_user();
exception when duplicate_object then null; end $$;

-- customers needs a unique constraint on user_id for the ON CONFLICT above
-- (it already has one implicitly? no — add it explicitly).
do $$ begin
  alter table customers add constraint customers_user_id_unique unique (user_id);
exception when duplicate_object then null; end $$;

-- ============================================================
-- 5. INDEXES FOR THE NEW CUSTOMER-OWNED QUERIES
-- ============================================================
create index if not exists orders_customer_id_idx on orders (customer_id);
create index if not exists customers_user_id_idx on customers (user_id);

-- ============================================================
-- 6. STORAGE BUCKETS for product images and branding media.
-- Both are PUBLIC-READ (they're shown on public storefront pages) but only
-- the service-role key (used exclusively in admin-authenticated API
-- routes) can write to them — there are no insert/update/delete policies
-- for anon/authenticated, so RLS on storage.objects default-denies writes
-- from the browser.
-- ============================================================
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('branding', 'branding', true)
on conflict (id) do nothing;

drop policy if exists product_images_public_read on storage.objects;
create policy product_images_public_read on storage.objects for select
  using (bucket_id = 'product-images');

drop policy if exists branding_public_read on storage.objects;
create policy branding_public_read on storage.objects for select
  using (bucket_id = 'branding');

-- payment-screenshots bucket must already exist as PRIVATE from Phase 1
-- (no public policy here — admins only, via signed URLs).
