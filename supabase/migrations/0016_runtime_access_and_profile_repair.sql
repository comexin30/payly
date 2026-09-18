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
