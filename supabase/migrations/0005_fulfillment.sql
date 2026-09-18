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
