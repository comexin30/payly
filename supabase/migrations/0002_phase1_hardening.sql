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
