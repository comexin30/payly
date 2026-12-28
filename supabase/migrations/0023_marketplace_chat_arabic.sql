-- ============================================================
-- 0023 — Digital Marketplace Categories, Live Chat & Arabic Content
-- ============================================================
-- 1. Expands product categories for the broader digital marketplace.
-- 2. Adds optional Arabic translation columns (*_ar) to products & variants
--    and populates common duration / fulfillment time defaults.
-- 3. Updates admin_save_product RPC to persist all Arabic fields.
-- 4. Adds chat_conversations, chat_messages, and product_requests tables
--    with RLS policies and Supabase Realtime publication.
-- Safe to run multiple times (idempotent).
-- ============================================================

-- 1. Expand product categories
alter table public.products
  drop constraint if exists products_category_check;

alter table public.products
  add constraint products_category_check check (
    category in (
      'Subscriptions',
      'Accounts',
      'In-Game Top-Ups',
      'Gift Cards',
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

-- 2. Optional Arabic translation columns on products and variants
alter table public.products
  add column if not exists name_ar text,
  add column if not exists short_description_ar text,
  add column if not exists description_ar text,
  add column if not exists duration_ar text,
  add column if not exists fulfillment_time_ar text,
  add column if not exists what_you_receive_ar text,
  add column if not exists conditions_ar text;

alter table public.product_variants
  add column if not exists name_ar text,
  add column if not exists short_description_ar text,
  add column if not exists description_ar text,
  add column if not exists duration_ar text,
  add column if not exists fulfillment_time_ar text,
  add column if not exists what_you_receive_ar text,
  add column if not exists conditions_ar text;

-- Populate common Arabic defaults where missing
update public.products
set duration_ar = case lower(btrim(duration))
  when '1 month' then 'شهر واحد'
  when '3 months' then '3 شهور'
  when '6 months' then '6 شهور'
  when '1 year' then 'سنة كاملة'
  when '12 months' then '12 شهر'
  when 'lifetime' then 'مدى الحياة'
  when 'one-time' then 'مرة واحدة'
  else duration_ar
end
where duration_ar is null;

update public.product_variants
set duration_ar = case lower(btrim(duration))
  when '1 month' then 'شهر واحد'
  when '3 months' then '3 شهور'
  when '6 months' then '6 شهور'
  when '1 year' then 'سنة كاملة'
  when '12 months' then '12 شهر'
  when 'lifetime' then 'مدى الحياة'
  when 'one-time' then 'مرة واحدة'
  else duration_ar
end
where duration_ar is null;

update public.products
set fulfillment_time_ar = '10–30 دقيقة بعد مراجعة التحويل'
where fulfillment_time_ar is null
  and lower(btrim(fulfillment_time)) in (
    '10–30 minutes after payment verification',
    '10-30 minutes after payment verification'
  );

update public.product_variants
set fulfillment_time_ar = '10–30 دقيقة بعد مراجعة التحويل'
where fulfillment_time_ar is null
  and lower(btrim(fulfillment_time)) in (
    '10–30 minutes after payment verification',
    '10-30 minutes after payment verification'
  );

-- 3. Update admin_save_product RPC (extends 0022 with Arabic fields)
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
  fulfillment_type text;
begin
  if not exists (select 1 from public.admin_users where user_id = p_actor) then raise exception 'not_authorized'; end if;
  if jsonb_typeof(coalesce(p_variants, '[]'::jsonb)) <> 'array' then raise exception 'invalid_variants'; end if;

  requested_price := (p_product->>'price_egp')::numeric;
  if requested_price is null or requested_price < 1 then raise exception 'base_price_required'; end if;

  fulfillment_type := coalesce(nullif(p_product->>'account_fulfillment_type', ''), 'both');
  if fulfillment_type not in ('both', 'new_only', 'existing_only') then
    raise exception 'invalid_account_fulfillment_type';
  end if;

  select min((value->>'price_egp')::numeric)
    into min_active_price
    from jsonb_array_elements(coalesce(p_variants, '[]'::jsonb))
    where coalesce((value->>'active')::boolean, false) = true;
  initial_display_price := coalesce(min_active_price, requested_price);

  if p_product_id is null then
    insert into public.products(
      name, slug, short_description, description, duration, price_egp, base_price_egp, image_url,
      active, featured, category, fulfillment_time, what_you_receive, conditions,
      max_quantity, account_fulfillment_type, display_position,
      name_ar, short_description_ar, description_ar, duration_ar,
      fulfillment_time_ar, what_you_receive_ar, conditions_ar
    ) values (
      p_product->>'name', p_product->>'slug', p_product->>'short_description', coalesce(p_product->>'description',''),
      p_product->>'duration', initial_display_price, requested_price, nullif(p_product->>'image_url',''),
      (p_product->>'active')::boolean, (p_product->>'featured')::boolean, p_product->>'category',
      p_product->>'fulfillment_time', coalesce(p_product->>'what_you_receive',''), nullif(p_product->>'conditions',''),
      (p_product->>'max_quantity')::integer, fulfillment_type, (p_product->>'display_position')::integer,
      nullif(btrim(p_product->>'name_ar'), ''),
      nullif(btrim(p_product->>'short_description_ar'), ''),
      nullif(btrim(p_product->>'description_ar'), ''),
      nullif(btrim(p_product->>'duration_ar'), ''),
      nullif(btrim(p_product->>'fulfillment_time_ar'), ''),
      nullif(btrim(p_product->>'what_you_receive_ar'), ''),
      nullif(btrim(p_product->>'conditions_ar'), '')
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
      max_quantity = (p_product->>'max_quantity')::integer,
      account_fulfillment_type = fulfillment_type,
      display_position = (p_product->>'display_position')::integer,
      name_ar = nullif(btrim(p_product->>'name_ar'), ''),
      short_description_ar = nullif(btrim(p_product->>'short_description_ar'), ''),
      description_ar = nullif(btrim(p_product->>'description_ar'), ''),
      duration_ar = nullif(btrim(p_product->>'duration_ar'), ''),
      fulfillment_time_ar = nullif(btrim(p_product->>'fulfillment_time_ar'), ''),
      what_you_receive_ar = nullif(btrim(p_product->>'what_you_receive_ar'), ''),
      conditions_ar = nullif(btrim(p_product->>'conditions_ar'), '')
    where id = p_product_id returning * into result;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_variants, '[]'::jsonb)) loop
    if (item->>'price_egp')::numeric < 1 then raise exception 'invalid_variant_price'; end if;
    variant_id := nullif(item->>'id','')::uuid;
    if variant_id is null then
      insert into public.product_variants(
        product_id, name, short_description, description, duration, price_egp,
        fulfillment_time, what_you_receive, conditions, active, display_position,
        name_ar, short_description_ar, description_ar, duration_ar,
        fulfillment_time_ar, what_you_receive_ar, conditions_ar
      ) values (
        result.id, item->>'name', coalesce(item->>'short_description',''), coalesce(item->>'description',''),
        item->>'duration', (item->>'price_egp')::numeric, item->>'fulfillment_time',
        coalesce(item->>'what_you_receive',''), nullif(item->>'conditions',''),
        (item->>'active')::boolean, (item->>'display_position')::integer,
        nullif(btrim(item->>'name_ar'), ''),
        nullif(btrim(item->>'short_description_ar'), ''),
        nullif(btrim(item->>'description_ar'), ''),
        nullif(btrim(item->>'duration_ar'), ''),
        nullif(btrim(item->>'fulfillment_time_ar'), ''),
        nullif(btrim(item->>'what_you_receive_ar'), ''),
        nullif(btrim(item->>'conditions_ar'), '')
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
        active = (item->>'active')::boolean, display_position = (item->>'display_position')::integer,
        name_ar = nullif(btrim(item->>'name_ar'), ''),
        short_description_ar = nullif(btrim(item->>'short_description_ar'), ''),
        description_ar = nullif(btrim(item->>'description_ar'), ''),
        duration_ar = nullif(btrim(item->>'duration_ar'), ''),
        fulfillment_time_ar = nullif(btrim(item->>'fulfillment_time_ar'), ''),
        what_you_receive_ar = nullif(btrim(item->>'what_you_receive_ar'), ''),
        conditions_ar = nullif(btrim(item->>'conditions_ar'), '')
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

-- 4. Live Chat & Product Requests tables
create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  guest_session_id text not null,
  visitor_name text not null,
  visitor_email text,
  status text not null default 'open' check (status in ('open', 'closed')),
  unread_admin_count integer not null default 0 check (unread_admin_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_chat_conversations_guest on public.chat_conversations (guest_session_id);
create index if not exists idx_chat_conversations_status_updated on public.chat_conversations (status, updated_at desc);

do $$ begin
  create trigger chat_conversations_set_updated_at
    before update on public.chat_conversations
    for each row execute function set_updated_at();
exception when duplicate_object then null; end $$;

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  sender_type text not null check (sender_type in ('user', 'admin')),
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_conversation_created on public.chat_messages (conversation_id, created_at asc);

create table if not exists public.product_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  guest_session_id text,
  product_name text not null,
  details text,
  contact_info text,
  status text not null default 'new' check (status in ('new', 'reviewed', 'added')),
  created_at timestamptz not null default now()
);

create index if not exists idx_product_requests_status_created on public.product_requests (status, created_at desc);

-- Row Level Security (customer writes/reads go through server APIs using service_role;
-- admins can also subscribe directly via Supabase Realtime when authenticated).
alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;
alter table public.product_requests enable row level security;

revoke all on public.chat_conversations from anon;
revoke all on public.chat_messages from anon;
revoke all on public.product_requests from anon;

do $$ begin
  create policy "service_role_all_chat_conversations" on public.chat_conversations
    for all to service_role using (true) with check (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy "service_role_all_chat_messages" on public.chat_messages
    for all to service_role using (true) with check (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy "service_role_all_product_requests" on public.product_requests
    for all to service_role using (true) with check (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy "authenticated_read_chat_conversations" on public.chat_conversations
    for select to authenticated using (public.is_admin() or auth.uid() = user_id);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy "authenticated_read_chat_messages" on public.chat_messages
    for select to authenticated using (
      public.is_admin()
      or exists (
        select 1 from public.chat_conversations c
        where c.id = chat_messages.conversation_id and c.user_id = auth.uid()
      )
    );
exception when duplicate_object then null; end $$;

do $$ begin
  create policy "authenticated_read_product_requests" on public.product_requests
    for select to authenticated using (public.is_admin() or auth.uid() = user_id);
exception when duplicate_object then null; end $$;

-- Add tables to Supabase Realtime publication (idempotent)
do $$ begin
  alter publication supabase_realtime add table public.chat_conversations;
exception when duplicate_object then null; when undefined_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null; when undefined_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.product_requests;
exception when duplicate_object then null; when undefined_object then null; end $$;
