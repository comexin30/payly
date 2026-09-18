-- Payly consolidated schema
-- Generated from ordered migrations 0001 through 0020.
-- For upgrades, run only migrations you have not already applied.

-- >>> 0001_baseline.sql
-- Payly database schema
-- Run this once in Supabase: Dashboard > SQL Editor > paste and Run.
-- Safe to re-run: everything is guarded with IF NOT EXISTS / OR REPLACE.

-- ============================================================
-- EXTENSIONS
-- ============================================================
create extension if not exists "pgcrypto";

-- ============================================================
-- ENUMS
-- ============================================================
do $$ begin
  create type order_status as enum (
    'pending_payment',
    'payment_verification',
    'payment_confirmed',
    'processing',
    'fulfilled',
    'completed',
    'cancelled',
    'refunded'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_method as enum ('instapay', 'telda');
exception when duplicate_object then null; end $$;

do $$ begin
  create type verification_status as enum ('pending', 'verified', 'rejected');
exception when duplicate_object then null; end $$;

-- ============================================================
-- TABLES
-- ============================================================

-- Admin users. auth.users already holds credentials (Supabase Auth);
-- this table is the allow-list of which auth users may access /admin.
create table if not exists admin_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  role text not null default 'admin',
  created_at timestamptz not null default now(),
  unique (user_id)
);

-- Customer profile, one row per authenticated customer.
-- Guest checkout is also supported: orders can exist with user_id null,
-- matched to the customer purely by email at lookup time.
create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  full_name text not null,
  email text not null,
  whatsapp text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists customers_email_idx on customers (lower(email));

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  short_description text not null,
  description text not null default '',
  duration text not null default '1 month',
  price_egp numeric(10, 2) not null check (price_egp >= 0),
  image_url text,
  active boolean not null default true,
  featured boolean not null default false,
  fulfillment_time text not null default '10–30 minutes after payment verification',
  what_you_receive text not null default '',
  conditions text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_active_idx on products (active);
create index if not exists products_slug_idx on products (slug);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  product_id uuid not null references products (id) on delete restrict,
  customer_id uuid references customers (id) on delete set null,
  customer_name text not null,
  customer_email text not null,
  customer_whatsapp text not null,
  quantity integer not null default 1 check (quantity > 0),
  -- Server-computed at order-creation time from products.price_egp.
  -- Never trust a price sent from the browser.
  total_egp numeric(10, 2) not null check (total_egp >= 0),
  status order_status not null default 'pending_payment',
  payment_method payment_method,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_email_idx on orders (lower(customer_email));
create index if not exists orders_status_idx on orders (status);
create index if not exists orders_created_at_idx on orders (created_at);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  method payment_method not null,
  amount_egp numeric(10, 2) not null check (amount_egp >= 0),
  transaction_reference text not null,
  screenshot_url text,
  verification_status verification_status not null default 'pending',
  verified_by uuid references admin_users (user_id),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists payments_order_id_idx on payments (order_id);
create index if not exists payments_status_idx on payments (verification_status);

create table if not exists order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  status order_status not null,
  note text,
  changed_by uuid references admin_users (user_id),
  created_at timestamptz not null default now()
);
create index if not exists order_status_history_order_id_idx on order_status_history (order_id);

create table if not exists support_tickets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders (id) on delete set null,
  name text not null,
  email text not null,
  message text not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

-- Singleton settings row (id is always 1).
create table if not exists settings (
  id smallint primary key default 1 check (id = 1),
  brand_name text not null default 'Payly',
  tagline text not null default 'International subscriptions. Pay locally.',
  logo_url text,
  currency text not null default 'EGP',
  instapay_username text not null default '',
  instapay_link text not null default '',
  telda_username text not null default '',
  support_email text not null default '',
  support_whatsapp text not null default '',
  default_fulfillment_time text not null default '10–30 minutes after payment verification',
  terms text not null default '',
  refund_policy text not null default '',
  privacy_policy text not null default '',
  updated_at timestamptz not null default now()
);
insert into settings (id) values (1) on conflict (id) do nothing;

-- ============================================================
-- updated_at triggers
-- ============================================================
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

do $$ begin
  create trigger products_set_updated_at before update on products
    for each row execute function set_updated_at();
exception when duplicate_object then null; end $$;

do $$ begin
  create trigger orders_set_updated_at before update on orders
    for each row execute function set_updated_at();
exception when duplicate_object then null; end $$;

do $$ begin
  create trigger customers_set_updated_at before update on customers
    for each row execute function set_updated_at();
exception when duplicate_object then null; end $$;

-- Log every status change automatically.
create or replace function log_order_status_change() returns trigger as $$
begin
  if (tg_op = 'INSERT') or (old.status is distinct from new.status) then
    insert into order_status_history (order_id, status) values (new.id, new.status);
  end if;
  return new;
end;
$$ language plpgsql;

do $$ begin
  create trigger orders_log_status_change after insert or update on orders
    for each row execute function log_order_status_change();
exception when duplicate_object then null; end $$;

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
alter table admin_users enable row level security;
alter table customers enable row level security;
alter table products enable row level security;
alter table orders enable row level security;
alter table payments enable row level security;
alter table order_status_history enable row level security;
alter table support_tickets enable row level security;
alter table settings enable row level security;

-- Helper: is the current auth user an admin?
create or replace function is_admin() returns boolean as $$
  select exists (
    select 1 from admin_users where user_id = auth.uid()
  );
$$ language sql stable security definer;

-- admin_users: admins can read the list; nobody can self-insert (only the
-- service role, used from a trusted server script, adds new admins).
drop policy if exists admin_users_select on admin_users;
create policy admin_users_select on admin_users for select
  using (is_admin());

-- products: everyone can read active products; only admins see/edit inactive
-- ones or make changes. Writes from the browser are blocked either way —
-- the app's admin write routes use the service-role key server-side.
drop policy if exists products_public_read on products;
create policy products_public_read on products for select
  using (active = true or is_admin());

-- customers: a signed-in customer can see/update only their own row.
drop policy if exists customers_self on customers;
create policy customers_self on customers for select
  using (auth.uid() = user_id or is_admin());
drop policy if exists customers_self_update on customers;
create policy customers_self_update on customers for update
  using (auth.uid() = user_id);

-- orders: a signed-in customer sees only orders tied to their customer
-- row or their email; admins see everything. All inserts/status changes
-- go through server routes using the service-role key, never directly
-- from the browser, so there is no public insert/update policy here.
drop policy if exists orders_owner_or_admin on orders;
create policy orders_owner_or_admin on orders for select
  using (
    is_admin()
    or customer_id in (select id from customers where user_id = auth.uid())
    or lower(customer_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- payments: visible to the order's owner or an admin.
drop policy if exists payments_owner_or_admin on payments;
create policy payments_owner_or_admin on payments for select
  using (
    is_admin()
    or order_id in (
      select id from orders where
        customer_id in (select id from customers where user_id = auth.uid())
        or lower(customer_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

-- order_status_history: same visibility as the parent order.
drop policy if exists order_status_history_owner_or_admin on order_status_history;
create policy order_status_history_owner_or_admin on order_status_history for select
  using (
    is_admin()
    or order_id in (
      select id from orders where
        customer_id in (select id from customers where user_id = auth.uid())
        or lower(customer_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

-- support_tickets: admins read all; the app writes tickets server-side.
drop policy if exists support_tickets_admin_read on support_tickets;
create policy support_tickets_admin_read on support_tickets for select
  using (is_admin());

-- settings: publicly readable (brand name, payment handles, policies are
-- meant to be shown on the site); only admins/service-role write.
drop policy if exists settings_public_read on settings;
create policy settings_public_read on settings for select
  using (true);

-- <<< 0001_baseline.sql

-- >>> 0002_phase1_hardening.sql
-- Payly — Phase 1 security hardening
-- Run this AFTER 0001_baseline.sql (or after the original schema.sql).
-- Safe to re-run.

-- ============================================================
-- 1. ATOMIC ORDER NUMBER GENERATION
-- Fixes: COUNT(*)+1 race condition that can produce duplicate
-- order numbers under concurrent checkouts.
-- ============================================================

create table if not exists order_number_counters (
  day date primary key,
  counter integer not null default 0
);

-- Atomically reserves the next sequence number for "today" and returns a
-- formatted order number like PAY-20260913-0001. The INSERT .. ON CONFLICT
-- DO UPDATE takes a row lock on the counter row, so concurrent callers are
-- serialized by Postgres itself — no read-then-write race is possible.
create or replace function generate_order_number() returns text as $$
declare
  today date := (now() at time zone 'utc')::date;
  next_seq integer;
begin
  insert into order_number_counters (day, counter)
  values (today, 1)
  on conflict (day) do update set counter = order_number_counters.counter + 1
  returning counter into next_seq;

  return 'PAY-' || to_char(today, 'YYYYMMDD') || '-' || lpad(next_seq::text, 4, '0');
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

-- ============================================================
-- 2. PAYMENT DATA MODEL OVERHAUL
-- ============================================================

-- Track expected vs submitted amount explicitly (spec §5/§6), store only a
-- private storage path for screenshots (never a long-lived signed URL,
-- spec §9), and support rejection reasons / admin notes / audit fields.
alter table payments add column if not exists expected_amount_egp numeric(10, 2);
alter table payments add column if not exists submitted_amount_egp numeric(10, 2);
alter table payments add column if not exists screenshot_path text;
alter table payments add column if not exists rejection_reason text;
alter table payments add column if not exists admin_note text;
alter table payments add column if not exists updated_at timestamptz not null default now();

-- Backfill from the old single amount_egp / screenshot_url columns if this
-- is an upgrade from the baseline schema.
update payments set submitted_amount_egp = amount_egp where submitted_amount_egp is null;
update payments set expected_amount_egp = amount_egp where expected_amount_egp is null;

do $$ begin
  if exists (select 1 from information_schema.columns where table_name = 'payments' and column_name = 'screenshot_url') then
    -- Old rows stored either a bare storage path or (worse) a full signed
    -- URL. We can only safely keep the path form; strip anything that
    -- looks like a URL so we never carry over a stale/expired signed link.
    update payments
      set screenshot_path = screenshot_url
      where screenshot_path is null and screenshot_url is not null and screenshot_url not like 'http%';
  end if;
end $$;

alter table payments alter column expected_amount_egp set not null;
alter table payments alter column submitted_amount_egp set not null;

-- Old, unsafe columns are dropped once data has been migrated above.
alter table payments drop column if exists amount_egp;
alter table payments drop column if exists screenshot_url;

-- Duplicate transaction-reference protection (spec §7/§8): the same
-- reference should not be usable twice for the same payment method.
create unique index if not exists payments_method_reference_unique
  on payments (method, lower(transaction_reference));

alter table payments add constraint payments_expected_amount_check check (expected_amount_egp >= 0);
alter table payments add constraint payments_submitted_amount_check check (submitted_amount_egp >= 0);

do $$ begin
  create trigger payments_set_updated_at before update on payments
    for each row execute function set_updated_at();
exception when duplicate_object then null; end $$;

-- ============================================================
-- 3. DB-ENFORCED DUPLICATE / STATE PROTECTION (defense in depth —
-- the API also enforces this, but the database should protect itself
-- per spec §55, in case a bug or a future code path bypasses the API).
-- ============================================================

create or replace function check_payment_submission() returns trigger as $$
declare
  order_row orders%rowtype;
  existing_active_count integer;
begin
  select * into order_row from orders where id = new.order_id for update;

  if order_row.id is null then
    raise exception 'Order does not exist.';
  end if;

  if order_row.status in ('cancelled', 'refunded', 'completed') then
    raise exception 'This order can no longer accept a payment submission (status: %).', order_row.status;
  end if;

  -- Block a second submission while one is already verified, or while a
  -- prior submission is still pending review. A new submission is only
  -- allowed after the previous one was explicitly rejected.
  select count(*) into existing_active_count
    from payments
    where order_id = new.order_id
      and verification_status in ('pending', 'verified')
      and (tg_op = 'INSERT' or id <> new.id);

  if existing_active_count > 0 then
    raise exception 'This order already has a pending or verified payment submission.';
  end if;

  if new.expected_amount_egp <> order_row.total_egp then
    raise exception 'Expected amount must match the order total.';
  end if;

  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

do $$ begin
  create trigger payments_check_submission before insert on payments
    for each row execute function check_payment_submission();
exception when duplicate_object then null; end $$;

-- ============================================================
-- 4. HARDEN is_admin() — explicit search_path, fully-qualified table
-- (spec §12), reducing SECURITY DEFINER privilege-escalation risk.
-- ============================================================

create or replace function is_admin() returns boolean as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$ language sql stable security definer set search_path = public, pg_temp;

-- ============================================================
-- 5. RLS: lock down order_number_counters (server-only via service role;
-- no anon/authenticated access needed at all).
-- ============================================================
alter table order_number_counters enable row level security;
-- Intentionally no policies: default-deny for anon/authenticated. Only the
-- service-role key (which bypasses RLS) and the generate_order_number()
-- function (SECURITY DEFINER) touch this table.

-- <<< 0002_phase1_hardening.sql

-- >>> 0003_phase2.sql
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

-- <<< 0003_phase2.sql

-- >>> 0004_security_hardening_2.sql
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

-- <<< 0004_security_hardening_2.sql

-- >>> 0005_fulfillment.sql
-- Payly — Phase 4: fulfillment workspace (spec §19).
-- Run this AFTER 0001-0004. Safe to re-run.
--
-- Adds a dedicated `fulfillments` table (one row per order) instead of
-- overloading order_status_history.note or a generic "admin notes" field,
-- so different products can use different fulfillment methods with
-- structured data, and so customer-facing delivery details are cleanly
-- separated from internal admin notes.
--
-- Deliberately NOT a place to store customer passwords or other durable
-- credentials in plaintext (spec §19) — delivery_details is meant for
-- activation links/codes/invite confirmations, not account passwords.

do $$ begin
  create type fulfillment_method as enum (
    'account_invite',
    'activation_code',
    'gift_link',
    'subscription_activation',
    'manual_setup',
    'other'
  );
exception when duplicate_object then null; end $$;

create table if not exists fulfillments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references orders (id) on delete cascade,
  method fulfillment_method,
  -- Customer-facing: what they actually received (an invite link, an
  -- activation code, a gift redemption link, etc).
  delivery_details text,
  -- Customer-facing: how to use what they received ("Accept the Netflix
  -- household invite sent to your email within 24 hours...").
  customer_instructions text,
  -- Internal only — never returned by any customer-facing query/route.
  admin_notes text,
  fulfilled_by uuid references admin_users (user_id),
  fulfilled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists fulfillments_order_id_idx on fulfillments (order_id);

do $$ begin
  create trigger fulfillments_set_updated_at before update on fulfillments
    for each row execute function set_updated_at();
exception when duplicate_object then null; end $$;

alter table fulfillments enable row level security;

-- Same ownership rule as orders: the order's owner (by customer_id or
-- matching email) or an admin can read a fulfillment row. There is no
-- column-level RLS in Postgres, so admin_notes must be excluded by the
-- customer-facing query itself (see src/app/api/... routes/pages) — same
-- established convention as payments.rejection_reason/admin_note.
drop policy if exists fulfillments_owner_or_admin on fulfillments;
create policy fulfillments_owner_or_admin on fulfillments for select
  using (
    is_admin()
    or order_id in (
      select id from orders where
        customer_id in (select id from customers where user_id = auth.uid())
        or lower(customer_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );
-- No insert/update/delete policy: all writes go through the service-role
-- key from the admin-authenticated /api/admin/orders/[id]/fulfillment route.

-- Atomically upserts fulfillment details and, when requested, transitions
-- the order to 'fulfilled' in the same transaction so the order row and
-- the fulfillment record can never disagree about who/when it happened.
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

    insert into order_status_history (order_id, status, changed_by, note)
    values (p_order_id, 'fulfilled', p_actor, 'Order fulfilled.');
  end if;

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function admin_upsert_fulfillment(uuid, uuid, fulfillment_method, text, text, text, boolean) from public, anon, authenticated;
grant execute on function admin_upsert_fulfillment(uuid, uuid, fulfillment_method, text, text, text, boolean) to service_role;

-- <<< 0005_fulfillment.sql

-- >>> 0006_production_hardening.sql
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

-- <<< 0006_production_hardening.sql

-- >>> 0007_products_settings.sql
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

-- <<< 0007_products_settings.sql

-- >>> 0008_search_path_fix.sql
-- Payly — Phase 8: close a SECURITY DEFINER search_path gap.
--
-- FIX (§28, admin RPC security re-audit): every other SECURITY DEFINER
-- function in this project sets `search_path = public, pg_temp`, but
-- is_admin() (0001_baseline.sql) — the single function nearly every RLS
-- policy in the schema calls to decide "is this user an admin" — was
-- defined without it. A SECURITY DEFINER function with a mutable search
-- path is a classic Postgres privilege-escalation vector: if an
-- unprivileged role could get a same-named object (e.g. a function or
-- table called `admin_users`) resolved earlier in the caller's search
-- path, a function without a pinned search_path could end up querying the
-- attacker-controlled object instead of the real public.admin_users
-- table, while still running with the definer's elevated privileges.
-- Pinning search_path removes that ambiguity entirely. Behavior is
-- otherwise unchanged.
create or replace function is_admin() returns boolean as $$
  select exists (
    select 1 from admin_users where user_id = auth.uid()
  );
$$ language sql stable security definer set search_path = public, pg_temp;

-- Grants are preserved by CREATE OR REPLACE (same signature), but restated
-- explicitly here for auditability — is_admin() must remain callable by
-- anon/authenticated (every RLS policy that uses it needs to), it is only
-- the search_path that changes.
grant execute on function is_admin() to anon, authenticated, service_role;

-- <<< 0008_search_path_fix.sql

-- >>> 0009_check_order_business_rules_hardening.sql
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

-- <<< 0009_check_order_business_rules_hardening.sql

-- >>> 0010_rate_limit_retention.sql
-- Payly — Phase 10: rate_limits retention (spec §15).
--
-- rate_limits has one row per (key, window) and was never pruned, so it
-- grows forever — every distinct IP/user/action/window combination adds a
-- permanent row. That's a slow but real storage-exhaustion vector, and it
-- isn't self-inflicted-DoS-proof: the fix must not itself add a new way to
-- overload the database (e.g. a scheduled job doing a full-table scan
-- under load, or requiring pg_cron/external infra that may not be
-- available on every Supabase plan).
--
-- Fix: opportunistic, probabilistic cleanup inside check_rate_limit()
-- itself. On roughly 1 in 200 calls, delete windows old enough that they
-- can no longer affect any real rate-limit decision (more than 1 hour past
-- their own window_seconds — comfortably past the longest window used in
-- this codebase). This keeps the table self-bounding under normal traffic
-- without a cron dependency, without doing it on every single call (which
-- would add a second write per request), and without a single "cleanup
-- storm" — the random deletes only ever touch already-expired rows, are
-- naturally spread out over time, and use the existing
-- rate_limits_window_start_idx index rather than a full scan.
create or replace function check_rate_limit(
  p_key text,
  p_window_seconds integer,
  p_max_count integer
) returns table (allowed boolean, current_count integer, retry_after_seconds integer) as $$
declare
  now_epoch bigint := extract(epoch from now())::bigint;
  bucket bigint := (floor(now_epoch::numeric / p_window_seconds) * p_window_seconds)::bigint;
  new_count integer;
begin
  insert into rate_limits (rl_key, window_start, count)
  values (p_key, bucket, 1)
  on conflict (rl_key, window_start) do update set count = rate_limits.count + 1
  returning count into new_count;

  -- Opportunistic retention: ~0.5% of calls also prune rows whose window
  -- closed more than an hour ago. Bounded by the index on window_start;
  -- cheap relative to the insert/update above, and never touches a row
  -- that could still be relevant to an in-progress window.
  if random() < 0.005 then
    delete from rate_limits where window_start < now_epoch - 3600;
  end if;

  return query select
    new_count <= p_max_count,
    new_count,
    greatest(0, (bucket + p_window_seconds - now_epoch))::integer;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function check_rate_limit(text, integer, integer) to service_role;

-- <<< 0010_rate_limit_retention.sql

-- >>> 0011_transaction_reference_hardening.sql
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

-- <<< 0011_transaction_reference_hardening.sql

-- >>> 0012_catalog_growth.sql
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

-- <<< 0012_catalog_growth.sql

-- >>> 0013_account_profile_sync.sql
-- Keep the customer profile email in sync after an authenticated user
-- confirms an email-address change through Supabase Auth.
create or replace function sync_customer_auth_user() returns trigger as $$
begin
  update customers
  set
    email = coalesce(new.email, email),
    full_name = coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), full_name),
    whatsapp = coalesce(nullif(new.raw_user_meta_data ->> 'whatsapp', ''), whatsapp)
  where user_id = new.id;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function sync_customer_auth_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_updated_customer on auth.users;
create trigger on_auth_user_updated_customer
  after update of email, raw_user_meta_data on auth.users
  for each row execute function sync_customer_auth_user();

-- <<< 0013_account_profile_sync.sql

-- >>> 0014_abandoned_order_system_cancel.sql
-- Dedicated system transition for abandoned unpaid orders. This NEVER
-- verifies a payment; it can only move pending_payment -> cancelled.
create or replace function system_cancel_abandoned_order(p_order_id uuid) returns orders as $$
declare
  result orders;
begin
  select * into result from orders where id = p_order_id for update;
  if result.id is null then raise exception 'order_not_found'; end if;
  if result.status <> 'pending_payment' then raise exception 'order_not_pending_payment'; end if;

  update orders set status = 'cancelled' where id = p_order_id returning * into result;
  insert into order_status_history (order_id, previous_status, status, changed_by, note)
  values (p_order_id, 'pending_payment', 'cancelled', null, 'Automatically cancelled after the unpaid-order timeout.');
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function system_cancel_abandoned_order(uuid) from public, anon, authenticated;
grant execute on function system_cancel_abandoned_order(uuid) to service_role;

-- <<< 0014_abandoned_order_system_cancel.sql

-- >>> 0015_support_transactions.sql
-- Atomic support writes so a ticket and its first message, or a reply and
-- its status update, cannot be split across two independent statements.
create or replace function create_support_ticket_with_message(
  p_order_id uuid,
  p_customer_id uuid,
  p_name text,
  p_email text,
  p_message text,
  p_sender_user_id uuid
) returns support_tickets as $$
declare result support_tickets;
begin
  insert into support_tickets (order_id, customer_id, name, email, message, status)
  values (p_order_id, p_customer_id, p_name, p_email, p_message, 'open')
  returning * into result;
  insert into support_messages (ticket_id, sender_type, sender_user_id, message)
  values (result.id, 'customer', p_sender_user_id, p_message);
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function create_support_ticket_with_message(uuid, uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function create_support_ticket_with_message(uuid, uuid, text, text, text, uuid) to service_role;

create or replace function admin_reply_support_ticket(
  p_ticket_id uuid,
  p_actor uuid,
  p_response text,
  p_status text
) returns support_tickets as $$
declare result support_tickets;
begin
  if not exists (select 1 from admin_users where user_id = p_actor) then raise exception 'not_authorized'; end if;
  if p_status not in ('open','in_progress','resolved','closed') then raise exception 'invalid_status'; end if;
  select * into result from support_tickets where id = p_ticket_id for update;
  if result.id is null then raise exception 'ticket_not_found'; end if;
  insert into support_messages (ticket_id, sender_type, sender_user_id, message)
  values (p_ticket_id, 'admin', p_actor, p_response);
  update support_tickets set response=p_response, responded_by=p_actor, responded_at=now(), status=p_status where id=p_ticket_id returning * into result;
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function admin_reply_support_ticket(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function admin_reply_support_ticket(uuid, uuid, text, text) to service_role;

create or replace function customer_reply_support_ticket(
  p_ticket_id uuid,
  p_sender_user_id uuid,
  p_message text
) returns support_tickets as $$
declare result support_tickets;
begin
  select * into result from support_tickets where id = p_ticket_id for update;
  if result.id is null then raise exception 'ticket_not_found'; end if;
  insert into support_messages (ticket_id, sender_type, sender_user_id, message)
  values (p_ticket_id, 'customer', p_sender_user_id, p_message);
  if result.status in ('resolved','closed') then
    update support_tickets set status='open' where id=p_ticket_id returning * into result;
  end if;
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function customer_reply_support_ticket(uuid, uuid, text) from public, anon, authenticated;
grant execute on function customer_reply_support_ticket(uuid, uuid, text) to service_role;

-- <<< 0015_support_transactions.sql

-- >>> 0016_runtime_access_and_profile_repair.sql
-- ============================================================
-- 0016 — runtime access + profile repair
--
-- Fixes three production issues found during browser testing:
--   1. Public storefront queries could hit "permission denied for table
--      products" when Postgres table grants were not present even though
--      RLS policies allowed the rows. RLS is not a substitute for GRANT.
--   2. Authenticated account pages directly read orders/support/history,
--      so those roles need SELECT privileges in addition to the existing
--      owner-scoped RLS policies.
--   3. Customer-safe fulfillment/payment views are security_invoker views;
--      give callers column-level SELECT on only the safe base columns so the
--      views and nested safe-column reads can work without exposing admin
--      notes or internal verification fields.
-- ============================================================

-- The Data API roles need schema usage before table/view privileges matter.
grant usage on schema public to anon, authenticated;

-- Public storefront data. RLS still limits reviews to approved rows and
-- products to active rows (unless the current user is an admin).
grant select on table public.products to anon, authenticated;
grant select on table public.settings to anon, authenticated;
grant select on table public.reviews to anon, authenticated;

-- Signed-in customer account reads. Existing RLS policies remain the
-- authorization boundary and keep each customer scoped to their own data.
grant select on table public.customers to anon, authenticated;
grant select on table public.orders to authenticated;
grant select on table public.order_status_history to authenticated;
grant select on table public.support_tickets to authenticated;
grant select on table public.referrals to authenticated;

-- Keep the sensitive base tables locked down at table level, then grant
-- only the columns that are intentionally customer-visible. This preserves
-- the protection of payments.admin_note / payments.verified_by /
-- payments.screenshot_path and fulfillments.admin_notes /
-- fulfillments.fulfilled_by while allowing security_invoker views (and
-- safe nested PostgREST selects) to function.
revoke select on table public.payments from anon, authenticated;
revoke select on table public.fulfillments from anon, authenticated;

grant select (
  id, order_id, method, expected_amount_egp, submitted_amount_egp,
  transaction_reference, verification_status, rejection_reason,
  created_at, updated_at
) on table public.payments to authenticated;

grant select (
  id, order_id, method, delivery_details, customer_instructions,
  fulfilled_at, created_at, updated_at
) on table public.fulfillments to authenticated;

-- Guest order tracking is served by a rate-limited server route using the
-- service role, so anonymous visitors do not need direct Data API access to
-- payment/fulfillment views. Signed-in customers may use them under RLS.
revoke select on table public.payments_customer_view from anon;
revoke select on table public.fulfillments_customer_view from anon;
grant select on table public.payments_customer_view to authenticated;
grant select on table public.fulfillments_customer_view to authenticated;

-- <<< 0016_runtime_access_and_profile_repair.sql

-- >>> 0017_auth_profile_service_role_fix.sql
-- ============================================================
-- 0017 — Auth signup/profile + service-role privilege repair
--
-- Fixes three production failures:
--   1. New Supabase Auth signups could fail with
--      "Database error saving new user" because the referral-code default
--      called pgcrypto.gen_random_bytes() while the function search_path did
--      not include Supabase's `extensions` schema.
--   2. Server-side service-role queries could receive
--      "permission denied for table admin_users". BYPASSRLS does not replace
--      ordinary PostgreSQL table privileges.
--   3. Existing Auth users without a customers row could not be repaired by
--      the account profile API for the same service-role privilege reason.
-- ============================================================

-- The service role is used only by trusted server-side code and must be able
-- to access the application's public-schema objects. RLS bypass alone is not
-- sufficient if table-level privileges are absent.
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

-- Keep future tables/sequences created by the migration owner usable by the
-- trusted service-role client as well.
alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant all privileges on sequences to service_role;

-- Supabase installs pgcrypto in the `extensions` schema. Qualify the call so
-- this function remains safe even with a deliberately narrow search_path.
create or replace function public.generate_referral_code() returns text as $$
begin
  return upper(substr(encode(extensions.gen_random_bytes(8), 'hex'), 1, 12));
end;
$$ language plpgsql volatile set search_path = public, pg_temp;

revoke all on function public.generate_referral_code() from public, anon, authenticated;

-- Re-create the signup trigger function with explicit schema qualification.
-- SECURITY DEFINER is intentional: Auth's trigger must be able to create the
-- matching customer profile regardless of the caller's Data API privileges.
create or replace function public.handle_new_customer_user() returns trigger as $$
begin
  insert into public.customers (user_id, full_name, email, whatsapp)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data ->> 'whatsapp', '')
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

-- Make sure the trigger exists even on databases where an older migration
-- partially applied.
drop trigger if exists on_auth_user_created_customer on auth.users;
create trigger on_auth_user_created_customer
  after insert on auth.users
  for each row execute function public.handle_new_customer_user();

-- Repair Auth users that were created before/while profile creation was
-- failing. This is idempotent and only fills missing customer rows.
insert into public.customers (user_id, full_name, email, whatsapp)
select
  u.id,
  coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1)),
  u.email,
  coalesce(u.raw_user_meta_data ->> 'whatsapp', '')
from auth.users u
where u.email is not null
  and not exists (
    select 1 from public.customers c where c.user_id = u.id
  );

-- Catch-up guard: an earlier manual upgrade bundle omitted migration 0014.
-- Recreating this function is safe and ensures existing databases match the
-- application code. It ONLY cancels unpaid pending orders; it never verifies
-- a payment or moves money.
create or replace function public.system_cancel_abandoned_order(p_order_id uuid) returns public.orders as $$
declare
  result public.orders;
begin
  select * into result from public.orders where id = p_order_id for update;
  if result.id is null then raise exception 'order_not_found'; end if;
  if result.status <> 'pending_payment' then raise exception 'order_not_pending_payment'; end if;

  update public.orders set status = 'cancelled' where id = p_order_id returning * into result;
  insert into public.order_status_history (order_id, previous_status, status, changed_by, note)
  values (p_order_id, 'pending_payment', 'cancelled', null, 'Automatically cancelled after the unpaid-order timeout.');
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function public.system_cancel_abandoned_order(uuid) from public, anon, authenticated;
grant execute on function public.system_cancel_abandoned_order(uuid) to service_role;

-- <<< 0017_auth_profile_service_role_fix.sql

-- >>> 0018_product_variants.sql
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

-- <<< 0018_product_variants.sql

-- >>> 0019_games_category.sql
-- Payly — add Games as a supported subscription category.
-- Safe additive migration: no product/order data is deleted or rewritten.

alter table public.products
  drop constraint if exists products_category_check;

alter table public.products
  add constraint products_category_check check (
    category in (
      'AI & Productivity',
      'Entertainment',
      'Design & Creative',
      'Music & Audio',
      'Education',
      'Development',
      'Security',
      'Games',
      'Others'
    )
  );

-- <<< 0019_games_category.sql

-- >>> 0020_release_hardening.sql
-- ============================================================
-- 0020 — release hardening / production integrity
--
-- Safe follow-up to 0019. No automatic payment processing, wallet, FX or
-- card gateway is introduced. Payly remains EGP + manual InstaPay/Telda.
-- ============================================================

-- -------------------------------------------------------------------------
-- 1. Runtime grants + private payment-screenshot storage
-- -------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select on table public.support_messages to authenticated;
grant all privileges on table public.support_messages to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-screenshots',
  'payment-screenshots',
  false,
  5242880,
  array['image/png','image/jpeg','image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- -------------------------------------------------------------------------
-- 2. Payment settings must never be enabled without a destination
-- -------------------------------------------------------------------------
update public.settings
set instapay_enabled = false
where id = 1 and coalesce(btrim(instapay_username), '') = '';

update public.settings
set telda_enabled = false
where id = 1 and coalesce(btrim(telda_username), '') = '';

do $$ begin
  alter table public.settings add constraint settings_instapay_destination_check
    check (not instapay_enabled or length(btrim(instapay_username)) > 0);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.settings add constraint settings_telda_destination_check
    check (not telda_enabled or length(btrim(telda_username)) > 0);
exception when duplicate_object then null; end $$;

-- -------------------------------------------------------------------------
-- 3. Coupon reversals and positive payable totals
-- -------------------------------------------------------------------------
alter table public.coupon_redemptions add column if not exists reversed_at timestamptz;
create index if not exists coupon_redemptions_active_coupon_idx
  on public.coupon_redemptions (coupon_id, created_at) where reversed_at is null;

-- New orders must always have a positive payable EGP total. NOT VALID avoids
-- breaking a legacy database if an old zero-total row already exists while
-- still enforcing the rule for all new/updated rows.
do $$ begin
  alter table public.orders add constraint orders_total_positive_check check (total_egp >= 1) not valid;
exception when duplicate_object then null; end $$;

create or replace function public.reserve_coupon_redemption(
  p_coupon_id uuid,
  p_order_id uuid,
  p_customer_email text,
  p_discount_egp numeric
) returns public.coupon_redemptions as $$
declare
  c public.coupons;
  result public.coupon_redemptions;
  used_count integer;
  customer_used_count integer;
begin
  select * into c from public.coupons where id = p_coupon_id for update;
  if c.id is null or not c.active then raise exception 'coupon_unavailable'; end if;
  if c.starts_at is not null and c.starts_at > now() then raise exception 'coupon_not_started'; end if;
  if c.expires_at is not null and c.expires_at <= now() then raise exception 'coupon_expired'; end if;

  if c.max_redemptions is not null then
    select count(*) into used_count
      from public.coupon_redemptions
      where coupon_id = c.id and reversed_at is null;
    if used_count >= c.max_redemptions then raise exception 'coupon_usage_limit'; end if;
  end if;

  if c.per_customer_limit is not null then
    select count(*) into customer_used_count
      from public.coupon_redemptions
      where coupon_id = c.id
        and reversed_at is null
        and lower(customer_email) = lower(btrim(p_customer_email));
    if customer_used_count >= c.per_customer_limit then raise exception 'coupon_customer_limit'; end if;
  end if;

  insert into public.coupon_redemptions (coupon_id, order_id, customer_email, discount_egp)
  values (c.id, p_order_id, lower(btrim(p_customer_email)), p_discount_egp)
  returning * into result;
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.reserve_coupon_redemption(uuid, uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.reserve_coupon_redemption(uuid, uuid, text, numeric) to service_role;

-- -------------------------------------------------------------------------
-- 4. Refund audit trail — records a MANUAL refund only
-- -------------------------------------------------------------------------
create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  amount_egp numeric(10,2) not null check (amount_egp > 0),
  method text not null check (method in ('instapay','telda','other')),
  reference text not null check (length(btrim(reference)) between 3 and 160),
  reason text not null check (length(btrim(reason)) between 3 and 1000),
  refunded_by uuid not null references auth.users(id) on delete restrict,
  refunded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.refunds enable row level security;
revoke all on table public.refunds from anon, authenticated;
grant all privileges on table public.refunds to service_role;
create index if not exists refunds_refunded_at_idx on public.refunds(refunded_at desc);

-- Generic status changes may cancel only unpaid orders. Paid orders use the
-- explicit refund action below, which records proof/reference first.
create or replace function public.order_transition_allowed(p_from order_status, p_to order_status)
returns boolean as $$
begin
  if p_from = p_to then return true; end if;
  return case p_from
    when 'pending_payment' then p_to = 'cancelled'
    when 'payment_verification' then false
    when 'payment_confirmed' then p_to = 'processing'
    when 'processing' then p_to = 'fulfilled'
    when 'fulfilled' then p_to = 'completed'
    when 'completed' then false
    when 'cancelled' then false
    when 'refunded' then false
    else false
  end;
end;
$$ language plpgsql immutable;
revoke all on function public.order_transition_allowed(order_status, order_status) from public, anon, authenticated;
grant execute on function public.order_transition_allowed(order_status, order_status) to service_role;

-- Keep cancellation side effects in the same transaction as the status
-- change so coupon/referral state can never disagree with the order.
create or replace function public.admin_set_order_status(
  p_order_id uuid,
  p_expected_status order_status,
  p_new_status order_status,
  p_actor uuid,
  p_note text default null
) returns public.orders as $$
declare
  result public.orders;
  v_previous_status order_status;
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then
    raise exception 'not_authorized';
  end if;

  select * into result from public.orders where id = p_order_id for update;
  if result.id is null then raise exception 'order_not_found'; end if;
  if result.status <> p_expected_status then raise exception 'order_status_stale'; end if;
  if p_expected_status = p_new_status then return result; end if;
  if not public.order_transition_allowed(p_expected_status, p_new_status) then
    raise exception 'invalid_transition';
  end if;

  v_previous_status := result.status;
  update public.orders set status = p_new_status where id = p_order_id returning * into result;

  insert into public.order_status_history (order_id, previous_status, status, changed_by, note)
  values (p_order_id, v_previous_status, p_new_status, p_actor, p_note);

  if p_new_status = 'cancelled' then
    update public.referrals set status = 'cancelled'
      where referred_order_id = p_order_id and status in ('pending','qualified');
    update public.coupon_redemptions set reversed_at = coalesce(reversed_at, now())
      where order_id = p_order_id;
  end if;

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.admin_set_order_status(uuid, order_status, order_status, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_set_order_status(uuid, order_status, order_status, uuid, text) to service_role;

create or replace function public.admin_refund_order(
  p_order_id uuid,
  p_expected_status order_status,
  p_actor uuid,
  p_reason text,
  p_method text,
  p_reference text
) returns public.orders as $$
declare
  result public.orders;
  previous order_status;
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then
    raise exception 'not_authorized';
  end if;
  if length(btrim(coalesce(p_reason,''))) < 3 then raise exception 'refund_reason_required'; end if;
  if p_method not in ('instapay','telda','other') then raise exception 'invalid_refund_method'; end if;
  if length(btrim(coalesce(p_reference,''))) < 3 then raise exception 'refund_reference_required'; end if;

  select * into result from public.orders where id = p_order_id for update;
  if result.id is null then raise exception 'order_not_found'; end if;
  if result.status <> p_expected_status then raise exception 'order_status_stale'; end if;
  if result.status not in ('payment_confirmed','processing','fulfilled','completed') then
    raise exception 'order_not_refundable';
  end if;
  if result.total_egp <= 0 then raise exception 'invalid_refund_amount'; end if;

  insert into public.refunds(order_id, amount_egp, method, reference, reason, refunded_by)
  values (result.id, result.total_egp, p_method, btrim(p_reference), btrim(p_reason), p_actor);

  previous := result.status;
  update public.orders set status = 'refunded' where id = p_order_id returning * into result;
  insert into public.order_status_history(order_id, previous_status, status, changed_by, note)
  values (p_order_id, previous, 'refunded', p_actor,
    'Manual refund recorded. Method: ' || p_method || '. Reference: ' || btrim(p_reference) || '. Reason: ' || btrim(p_reason));

  update public.referrals set status = 'cancelled'
    where referred_order_id = p_order_id and status in ('pending','qualified');
  update public.coupon_redemptions set reversed_at = coalesce(reversed_at, now())
    where order_id = p_order_id;

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.admin_refund_order(uuid, order_status, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_refund_order(uuid, order_status, uuid, text, text, text) to service_role;

-- -------------------------------------------------------------------------
-- 5. Product/variant saves are transactional
-- -------------------------------------------------------------------------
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
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then
    raise exception 'not_authorized';
  end if;
  if jsonb_typeof(coalesce(p_variants, '[]'::jsonb)) <> 'array' then
    raise exception 'invalid_variants';
  end if;

  requested_price := (p_product->>'price_egp')::numeric;

  if p_product_id is null then
    insert into public.products(
      name, slug, short_description, description, duration, price_egp, image_url,
      active, featured, category, fulfillment_time, what_you_receive, conditions,
      max_quantity, display_position
    ) values (
      p_product->>'name', p_product->>'slug', p_product->>'short_description', coalesce(p_product->>'description',''),
      p_product->>'duration', greatest(requested_price, 0), nullif(p_product->>'image_url',''),
      (p_product->>'active')::boolean, (p_product->>'featured')::boolean, p_product->>'category',
      p_product->>'fulfillment_time', coalesce(p_product->>'what_you_receive',''), nullif(p_product->>'conditions',''),
      (p_product->>'max_quantity')::integer, (p_product->>'display_position')::integer
    ) returning * into result;
  else
    select * into result from public.products where id = p_product_id for update;
    if result.id is null then raise exception 'product_not_found'; end if;

    update public.products set
      name = p_product->>'name',
      slug = p_product->>'slug',
      short_description = p_product->>'short_description',
      description = coalesce(p_product->>'description',''),
      duration = p_product->>'duration',
      price_egp = greatest(requested_price, 0),
      image_url = nullif(p_product->>'image_url',''),
      active = (p_product->>'active')::boolean,
      featured = (p_product->>'featured')::boolean,
      category = p_product->>'category',
      fulfillment_time = p_product->>'fulfillment_time',
      what_you_receive = coalesce(p_product->>'what_you_receive',''),
      conditions = nullif(p_product->>'conditions',''),
      max_quantity = (p_product->>'max_quantity')::integer,
      display_position = (p_product->>'display_position')::integer
    where id = p_product_id
    returning * into result;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_variants, '[]'::jsonb)) loop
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
        name = item->>'name',
        short_description = coalesce(item->>'short_description',''),
        description = coalesce(item->>'description',''),
        duration = item->>'duration',
        price_egp = (item->>'price_egp')::numeric,
        fulfillment_time = item->>'fulfillment_time',
        what_you_receive = coalesce(item->>'what_you_receive',''),
        conditions = nullif(item->>'conditions',''),
        active = (item->>'active')::boolean,
        display_position = (item->>'display_position')::integer
      where id = variant_id;
    end if;
    submitted_ids := array_append(submitted_ids, variant_id);
  end loop;

  if p_product_id is not null then
    update public.product_variants set active = false
    where product_id = result.id
      and not (id = any(submitted_ids));
  end if;

  select count(*), min(price_egp)
    into active_count, min_active_price
    from public.product_variants
    where product_id = result.id and active = true;

  if active_count > 0 then
    update public.products set price_egp = min_active_price where id = result.id returning * into result;
  elsif requested_price <= 0 then
    raise exception 'base_price_required';
  else
    update public.products set price_egp = requested_price where id = result.id returning * into result;
  end if;

  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.admin_save_product(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.admin_save_product(uuid, uuid, jsonb, jsonb) to service_role;

-- If a product is edited outside the transactional admin RPC and all of its
-- historical options become inactive, do not advertise a stale option price.
-- The admin RPC always restores the intended base price at transaction end.
create or replace function public.sync_product_variant_base_price() returns trigger as $$
declare
  target_product_id uuid;
  minimum_price numeric(10,2);
begin
  target_product_id := case when tg_op = 'DELETE' then old.product_id else new.product_id end;
  select min(price_egp) into minimum_price
    from public.product_variants
    where product_id = target_product_id and active = true;
  if minimum_price is not null then
    update public.products set price_egp = minimum_price
      where id = target_product_id and price_egp is distinct from minimum_price;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$ language plpgsql set search_path = public, pg_temp;
revoke all on function public.sync_product_variant_base_price() from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 6. Strong order business rules after variant/settings hardening
-- -------------------------------------------------------------------------
create or replace function public.check_order_business_rules() returns trigger as $$
declare
  prod public.products%rowtype;
  variant public.product_variants%rowtype;
  st public.settings%rowtype;
begin
  select * into prod from public.products where id = new.product_id;
  if prod.id is null then raise exception 'product_not_found'; end if;
  if new.quantity > prod.max_quantity then raise exception 'quantity_exceeds_max'; end if;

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

-- -------------------------------------------------------------------------
-- 7. Re-check payment configuration at submission time
-- -------------------------------------------------------------------------
create or replace function public.submit_payment(
  p_order_number text,
  p_email text,
  p_method payment_method,
  p_submitted_amount_egp numeric,
  p_transaction_reference text,
  p_screenshot_path text default null
) returns public.orders as $$
declare
  order_row public.orders%rowtype;
  st public.settings%rowtype;
  existing_active_count integer;
  trimmed_reference text := trim(coalesce(p_transaction_reference, ''));
begin
  if length(trimmed_reference) < 3 or length(trimmed_reference) > 120 then
    raise exception 'invalid_reference';
  end if;
  if trimmed_reference ~ '[[:cntrl:]]' then raise exception 'invalid_reference'; end if;
  if p_submitted_amount_egp is null or p_submitted_amount_egp <= 0 then raise exception 'invalid_amount'; end if;
  if round(p_submitted_amount_egp, 2) <> p_submitted_amount_egp then raise exception 'invalid_amount'; end if;

  select * into order_row
    from public.orders
    where order_number = p_order_number
      and lower(customer_email) = lower(p_email)
    for update;
  if order_row.id is null then raise exception 'order_not_found'; end if;
  if order_row.status not in ('pending_payment', 'payment_verification') then raise exception 'order_not_payable'; end if;
  if order_row.payment_method <> p_method then raise exception 'payment_method_mismatch'; end if;
  if p_submitted_amount_egp <> order_row.total_egp then raise exception 'amount_mismatch'; end if;

  select * into st from public.settings where id = 1;
  if p_method = 'instapay' and (
    not coalesce(st.instapay_enabled, false) or coalesce(btrim(st.instapay_username), '') = ''
  ) then raise exception 'payment_method_disabled'; end if;
  if p_method = 'telda' and (
    not coalesce(st.telda_enabled, false) or coalesce(btrim(st.telda_username), '') = ''
  ) then raise exception 'payment_method_disabled'; end if;

  select count(*) into existing_active_count
    from public.payments
    where order_id = order_row.id
      and verification_status in ('pending', 'verified');
  if existing_active_count > 0 then raise exception 'duplicate_active_payment'; end if;

  insert into public.payments (
    order_id, method, expected_amount_egp, submitted_amount_egp,
    transaction_reference, screenshot_path, verification_status
  ) values (
    order_row.id, p_method, order_row.total_egp, p_submitted_amount_egp,
    trimmed_reference, p_screenshot_path, 'pending'
  );

  insert into public.order_status_history (order_id, previous_status, status, note)
  values (order_row.id, order_row.status, 'payment_verification', 'Payment submitted by customer.');

  update public.orders set status = 'payment_verification'
    where id = order_row.id
    returning * into order_row;
  return order_row;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.submit_payment(text, text, payment_method, numeric, text, text) from public, anon, authenticated;
grant execute on function public.submit_payment(text, text, payment_method, numeric, text, text) to service_role;

-- -------------------------------------------------------------------------
-- 8. Preserve a standalone/base product price even when variants exist
-- -------------------------------------------------------------------------
alter table public.products add column if not exists base_price_egp numeric(10,2);
update public.products set base_price_egp = greatest(coalesce(base_price_egp, price_egp), 1)
  where base_price_egp is null or base_price_egp < 1;
alter table public.products alter column base_price_egp set default 1;
alter table public.products alter column base_price_egp set not null;
do $$ begin
  alter table public.products add constraint products_base_price_positive_check check (base_price_egp >= 1) not valid;
exception when duplicate_object then null; end $$;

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
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then raise exception 'not_authorized'; end if;
  if jsonb_typeof(coalesce(p_variants, '[]'::jsonb)) <> 'array' then raise exception 'invalid_variants'; end if;

  requested_price := (p_product->>'price_egp')::numeric;
  if requested_price is null or requested_price < 1 then raise exception 'base_price_required'; end if;

  select min((value->>'price_egp')::numeric)
    into min_active_price
    from jsonb_array_elements(coalesce(p_variants, '[]'::jsonb))
    where coalesce((value->>'active')::boolean, false) = true;
  initial_display_price := coalesce(min_active_price, requested_price);

  if p_product_id is null then
    insert into public.products(
      name, slug, short_description, description, duration, price_egp, base_price_egp, image_url,
      active, featured, category, fulfillment_time, what_you_receive, conditions,
      max_quantity, display_position
    ) values (
      p_product->>'name', p_product->>'slug', p_product->>'short_description', coalesce(p_product->>'description',''),
      p_product->>'duration', initial_display_price, requested_price, nullif(p_product->>'image_url',''),
      (p_product->>'active')::boolean, (p_product->>'featured')::boolean, p_product->>'category',
      p_product->>'fulfillment_time', coalesce(p_product->>'what_you_receive',''), nullif(p_product->>'conditions',''),
      (p_product->>'max_quantity')::integer, (p_product->>'display_position')::integer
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
      max_quantity = (p_product->>'max_quantity')::integer, display_position = (p_product->>'display_position')::integer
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

create or replace function public.sync_product_variant_base_price() returns trigger as $$
declare
  target_product_id uuid;
  minimum_price numeric(10,2);
  fallback_price numeric(10,2);
begin
  target_product_id := case when tg_op = 'DELETE' then old.product_id else new.product_id end;
  select min(price_egp) into minimum_price from public.product_variants
    where product_id = target_product_id and active = true;
  select base_price_egp into fallback_price from public.products where id = target_product_id;
  update public.products set price_egp = coalesce(minimum_price, fallback_price)
    where id = target_product_id and price_egp is distinct from coalesce(minimum_price, fallback_price);
  return case when tg_op = 'DELETE' then old else new end;
end;
$$ language plpgsql set search_path = public, pg_temp;
revoke all on function public.sync_product_variant_base_price() from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 9. Legal acceptance snapshot on every new order
-- -------------------------------------------------------------------------
alter table public.settings add column if not exists legal_version text not null default '2026-09-15';
alter table public.orders add column if not exists terms_accepted_at timestamptz;
alter table public.orders add column if not exists terms_version text;

-- Existing historical orders pre-date this field. New orders are required by
-- application + trigger to carry it, without fabricating consent on old rows.
create or replace function public.check_order_business_rules() returns trigger as $$
declare
  prod public.products%rowtype;
  variant public.product_variants%rowtype;
  st public.settings%rowtype;
begin
  select * into prod from public.products where id = new.product_id;
  if prod.id is null then raise exception 'product_not_found'; end if;
  if new.quantity > prod.max_quantity then raise exception 'quantity_exceeds_max'; end if;
  if new.unit_price_egp < 1 then raise exception 'invalid_unit_price'; end if;

  if new.product_variant_id is not null then
    select * into variant from public.product_variants where id = new.product_variant_id;
    if variant.id is null or variant.product_id <> new.product_id or not variant.active then raise exception 'invalid_product_variant'; end if;
    if round(new.unit_price_egp::numeric, 2) <> round(variant.price_egp::numeric, 2) then raise exception 'variant_price_mismatch'; end if;
  else
    if round(new.unit_price_egp::numeric, 2) <> round(prod.price_egp::numeric, 2) then raise exception 'product_price_mismatch'; end if;
  end if;

  if round(new.subtotal_egp::numeric, 2) <> round((new.unit_price_egp * new.quantity)::numeric, 2) then raise exception 'order_subtotal_mismatch'; end if;
  if new.discount_egp < 0 or new.discount_egp > new.subtotal_egp then raise exception 'invalid_discount'; end if;
  if round(new.total_egp::numeric, 2) <> round((new.subtotal_egp - new.discount_egp)::numeric, 2) then raise exception 'total_mismatch'; end if;
  if new.total_egp < 1 then raise exception 'order_total_too_low'; end if;

  select * into st from public.settings where id = 1;
  if new.payment_method = 'instapay' and (not coalesce(st.instapay_enabled, false) or coalesce(btrim(st.instapay_username), '') = '') then raise exception 'payment_method_disabled'; end if;
  if new.payment_method = 'telda' and (not coalesce(st.telda_enabled, false) or coalesce(btrim(st.telda_username), '') = '') then raise exception 'payment_method_disabled'; end if;

  if tg_op = 'INSERT' then
    if new.terms_accepted_at is null or coalesce(btrim(new.terms_version), '') = '' then raise exception 'terms_not_accepted'; end if;
  end if;
  return new;
end;
$$ language plpgsql set search_path = public, pg_temp;
revoke all on function public.check_order_business_rules() from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 10. Public review privacy: never expose customers' full stored names
-- -------------------------------------------------------------------------
create or replace view public.public_reviews
as
select
  id,
  product_id,
  case
    when position(' ' in btrim(customer_name)) > 0 then
      split_part(btrim(customer_name), ' ', 1) || ' ' || upper(left(split_part(btrim(customer_name), ' ', 2), 1)) || '.'
    else left(btrim(customer_name), 1) || '***'
  end as customer_name,
  rating,
  title,
  comment,
  created_at,
  updated_at
from public.reviews
where status = 'approved';

revoke all on table public.reviews from anon, authenticated;
grant select on table public.public_reviews to anon, authenticated;
grant all privileges on table public.reviews to service_role;

-- -------------------------------------------------------------------------
-- 11. Final generic transition policy: fulfillment uses its dedicated RPC
-- -------------------------------------------------------------------------
create or replace function public.order_transition_allowed(p_from order_status, p_to order_status)
returns boolean as $$
begin
  if p_from = p_to then return true; end if;
  return case p_from
    when 'pending_payment' then p_to = 'cancelled'
    when 'payment_verification' then false
    when 'payment_confirmed' then p_to = 'processing'
    -- processing -> fulfilled is intentionally performed only by
    -- admin_upsert_fulfillment(), which writes delivery audit data first.
    when 'processing' then false
    when 'fulfilled' then p_to = 'completed'
    else false
  end;
end;
$$ language plpgsql immutable;
revoke all on function public.order_transition_allowed(order_status, order_status) from public, anon, authenticated;
grant execute on function public.order_transition_allowed(order_status, order_status) to service_role;

-- -------------------------------------------------------------------------
-- 12. Abandoned-order cancellation keeps coupon/referral audit state atomic
-- -------------------------------------------------------------------------
create or replace function public.system_cancel_abandoned_order(p_order_id uuid) returns public.orders as $$
declare
  result public.orders;
begin
  select * into result from public.orders where id = p_order_id for update;
  if result.id is null then raise exception 'order_not_found'; end if;
  if result.status <> 'pending_payment' then raise exception 'order_not_pending_payment'; end if;

  update public.orders set status = 'cancelled' where id = p_order_id returning * into result;
  insert into public.order_status_history (order_id, previous_status, status, changed_by, note)
  values (p_order_id, 'pending_payment', 'cancelled', null, 'Automatically cancelled after the unpaid-order timeout.');

  update public.referrals set status = 'cancelled'
    where referred_order_id = p_order_id and status in ('pending','qualified');
  update public.coupon_redemptions set reversed_at = coalesce(reversed_at, now())
    where order_id = p_order_id;
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.system_cancel_abandoned_order(uuid) from public, anon, authenticated;
grant execute on function public.system_cancel_abandoned_order(uuid) to service_role;

-- -------------------------------------------------------------------------
-- 13. Snapshot manual-payment destination on each order
-- -------------------------------------------------------------------------
-- Changing or disabling an InstaPay/Telda destination must affect NEW orders
-- only. Existing orders retain the recipient shown at checkout so a customer
-- who already transferred money can still submit proof safely.
alter table public.orders add column if not exists payment_recipient text;
alter table public.orders add column if not exists payment_link text;

update public.orders o
set payment_recipient = case
      when o.payment_method = 'instapay' then nullif(btrim(s.instapay_username), '')
      when o.payment_method = 'telda' then nullif(btrim(s.telda_username), '')
      else null
    end,
    payment_link = case
      when o.payment_method = 'instapay' then nullif(btrim(s.instapay_link), '')
      else null
    end
from public.settings s
where s.id = 1
  and coalesce(btrim(o.payment_recipient), '') = '';

-- Final order rule definition: validates new-order configuration and requires
-- the immutable payment destination snapshot, but does not re-check live
-- settings on later status updates (the trigger is INSERT-only).
create or replace function public.check_order_business_rules() returns trigger as $$
declare
  prod public.products%rowtype;
  variant public.product_variants%rowtype;
  st public.settings%rowtype;
begin
  select * into prod from public.products where id = new.product_id;
  if prod.id is null then raise exception 'product_not_found'; end if;
  if new.quantity > prod.max_quantity then raise exception 'quantity_exceeds_max'; end if;
  if new.unit_price_egp < 1 then raise exception 'invalid_unit_price'; end if;

  if new.product_variant_id is not null then
    select * into variant from public.product_variants where id = new.product_variant_id;
    if variant.id is null or variant.product_id <> new.product_id or not variant.active then raise exception 'invalid_product_variant'; end if;
    if round(new.unit_price_egp::numeric, 2) <> round(variant.price_egp::numeric, 2) then raise exception 'variant_price_mismatch'; end if;
  else
    if round(new.unit_price_egp::numeric, 2) <> round(prod.price_egp::numeric, 2) then raise exception 'product_price_mismatch'; end if;
  end if;

  if round(new.subtotal_egp::numeric, 2) <> round((new.unit_price_egp * new.quantity)::numeric, 2) then raise exception 'order_subtotal_mismatch'; end if;
  if new.discount_egp < 0 or new.discount_egp > new.subtotal_egp then raise exception 'invalid_discount'; end if;
  if round(new.total_egp::numeric, 2) <> round((new.subtotal_egp - new.discount_egp)::numeric, 2) then raise exception 'total_mismatch'; end if;
  if new.total_egp < 1 then raise exception 'order_total_too_low'; end if;

  select * into st from public.settings where id = 1;
  if new.payment_method = 'instapay' and (not coalesce(st.instapay_enabled, false) or coalesce(btrim(st.instapay_username), '') = '') then raise exception 'payment_method_disabled'; end if;
  if new.payment_method = 'telda' and (not coalesce(st.telda_enabled, false) or coalesce(btrim(st.telda_username), '') = '') then raise exception 'payment_method_disabled'; end if;
  if coalesce(btrim(new.payment_recipient), '') = '' then raise exception 'payment_recipient_required'; end if;
  if new.payment_method = 'instapay' and btrim(new.payment_recipient) <> btrim(st.instapay_username) then raise exception 'payment_recipient_mismatch'; end if;
  if new.payment_method = 'telda' and btrim(new.payment_recipient) <> btrim(st.telda_username) then raise exception 'payment_recipient_mismatch'; end if;

  if new.terms_accepted_at is null or coalesce(btrim(new.terms_version), '') = '' then raise exception 'terms_not_accepted'; end if;
  return new;
end;
$$ language plpgsql set search_path = public, pg_temp;
revoke all on function public.check_order_business_rules() from public, anon, authenticated;

-- Existing orders are payable against their stored amount/method/destination.
-- Live settings are deliberately not consulted here: disabling/changing a
-- method stops NEW checkout but must not strand a customer who already paid.
create or replace function public.submit_payment(
  p_order_number text,
  p_email text,
  p_method payment_method,
  p_submitted_amount_egp numeric,
  p_transaction_reference text,
  p_screenshot_path text default null
) returns public.orders as $$
declare
  order_row public.orders%rowtype;
  existing_active_count integer;
  trimmed_reference text := trim(coalesce(p_transaction_reference, ''));
begin
  if length(trimmed_reference) < 3 or length(trimmed_reference) > 120 then raise exception 'invalid_reference'; end if;
  if trimmed_reference ~ '[[:cntrl:]]' then raise exception 'invalid_reference'; end if;
  if p_submitted_amount_egp is null or p_submitted_amount_egp <= 0 then raise exception 'invalid_amount'; end if;
  if round(p_submitted_amount_egp, 2) <> p_submitted_amount_egp then raise exception 'invalid_amount'; end if;

  select * into order_row from public.orders
    where order_number = p_order_number and lower(customer_email) = lower(p_email)
    for update;
  if order_row.id is null then raise exception 'order_not_found'; end if;
  if order_row.status not in ('pending_payment', 'payment_verification') then raise exception 'order_not_payable'; end if;
  if order_row.payment_method <> p_method then raise exception 'payment_method_mismatch'; end if;
  if p_submitted_amount_egp <> order_row.total_egp then raise exception 'amount_mismatch'; end if;
  if coalesce(btrim(order_row.payment_recipient), '') = '' then raise exception 'payment_recipient_missing'; end if;

  select count(*) into existing_active_count from public.payments
    where order_id = order_row.id and verification_status in ('pending', 'verified');
  if existing_active_count > 0 then raise exception 'duplicate_active_payment'; end if;

  insert into public.payments (
    order_id, method, expected_amount_egp, submitted_amount_egp,
    transaction_reference, screenshot_path, verification_status
  ) values (
    order_row.id, p_method, order_row.total_egp, p_submitted_amount_egp,
    trimmed_reference, p_screenshot_path, 'pending'
  );

  insert into public.order_status_history (order_id, previous_status, status, note)
  values (order_row.id, order_row.status, 'payment_verification', 'Payment submitted by customer.');

  update public.orders set status = 'payment_verification' where id = order_row.id returning * into order_row;
  return order_row;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function public.submit_payment(text, text, payment_method, numeric, text, text) from public, anon, authenticated;
grant execute on function public.submit_payment(text, text, payment_method, numeric, text, text) to service_role;

-- <<< 0020_release_hardening.sql



-- ============================================================
-- Migration 0021
-- ============================================================
-- ============================================================
-- 0021 — Public reviews SECURITY INVOKER hardening
-- ============================================================
-- Purpose:
--   * Fix Supabase Security Advisor's SECURITY DEFINER VIEW warning.
--   * Keep public review-name masking intact.
--   * Do not expose order_id, customer_id, or the original customer_name
--     to anon/authenticated roles.
--
-- Postgres security_invoker views require the calling role to have the
-- needed privileges on the underlying relation. We therefore expose only
-- a generated masked-name column plus the non-sensitive review fields.
-- ============================================================

-- 1. Store a database-generated public display name that is safe to grant.
alter table public.reviews
  add column if not exists public_customer_name text
  generated always as (
    case
      when position(' ' in btrim(customer_name)) > 0 then
        split_part(btrim(customer_name), ' ', 1)
        || ' '
        || upper(left(split_part(btrim(customer_name), ' ', 2), 1))
        || '.'
      else left(btrim(customer_name), 1) || '***'
    end
  ) stored;

-- 2. Replace the public view as a true SECURITY INVOKER view.
--    security_barrier adds defense-in-depth around the approved-only filter.
create or replace view public.public_reviews
  with (security_invoker = true, security_barrier = true)
as
select
  id,
  product_id,
  public_customer_name as customer_name,
  rating,
  title,
  comment,
  created_at,
  updated_at
from public.reviews
where status = 'approved';

-- 3. Remove broad table privileges, then grant only the columns required
--    by the security-invoker view/RLS. Sensitive columns remain inaccessible.
revoke all privileges on table public.reviews from anon, authenticated;

grant select (
  id,
  product_id,
  public_customer_name,
  rating,
  title,
  comment,
  status,
  created_at,
  updated_at
) on table public.reviews to anon, authenticated;

grant select on table public.public_reviews to anon, authenticated;
grant all privileges on table public.reviews to service_role;

-- Preserve explicit service-role access to the view as well.
grant select on table public.public_reviews to service_role;
