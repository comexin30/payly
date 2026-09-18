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
