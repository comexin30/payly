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
