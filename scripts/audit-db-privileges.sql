-- Payly — database privilege audit (spec §2 / §37).
--
-- Run this against the actual Supabase/Postgres database (SQL Editor in
-- the Supabase dashboard, or `psql`) AFTER applying all migrations. It
-- does not modify anything — it only reports the privileges Postgres
-- actually has on record, which is the only trustworthy source of truth
-- (never infer privileges from migration source alone, since a later
-- migration or a manual dashboard change could have altered them).
--
-- ============================================================
-- 1. EXECUTE privileges on every function in the public schema.
-- ============================================================
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
order by routine_name, grantee;

-- ============================================================
-- 2. Focused view: SECURITY DEFINER functions and whether PUBLIC, anon,
--    or authenticated can execute them. Every row where
--    anon_can_execute or authenticated_can_execute is true for a
--    privileged admin/server-only function is a finding to investigate.
-- ============================================================
select
  p.proname as function_name,
  p.prosecdef as is_security_definer,
  pg_get_userbyid(p.proowner) as owner,
  has_function_privilege('public', p.oid, 'EXECUTE') as public_can_execute,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute,
  has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_can_execute,
  pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
order by p.prosecdef desc, p.proname;

-- ============================================================
-- 3. Expected result as of migration 0010 (for comparison):
--
--   is_admin()                          DEFINER  anon+authenticated+service_role EXECUTE (intentional — see 0004/0008)
--   generate_order_number()             DEFINER  service_role only
--   check_rate_limit(text,int,int)      DEFINER  service_role only
--   admin_set_order_status(...)         DEFINER  service_role only
--   admin_verify_payment(uuid,uuid)     DEFINER  service_role only
--   admin_reject_payment(...)           DEFINER  service_role only
--   submit_payment(...)                 DEFINER  service_role only
--   admin_upsert_fulfillment(...)       DEFINER  service_role only
--   order_transition_allowed(...)       INVOKER  service_role only (not DEFINER — pure logic, no elevated access needed)
--   check_order_business_rules()        INVOKER  no direct grants (trigger-only; fixed in 0009 — was DEFINER with no revoke)
--   set_updated_at()                    INVOKER  no direct grants (trigger-only)
--   log_order_status_change()           INVOKER  no direct grants (trigger-only)
--   check_payment_submission()          DEFINER  no direct grants (trigger-only)
--   handle_new_customer_user()          DEFINER  no direct grants (trigger-only)
--   forbid_order_status_history_mutation() INVOKER no direct grants (trigger-only)
--
-- "No direct grants" for trigger-only functions means PUBLIC's default
-- EXECUTE grant was explicitly revoked; Postgres additionally refuses to
-- invoke a function returning `trigger` outside of trigger context, so
-- these cannot be called as RPCs either way — the revoke is
-- defense-in-depth, not the only protection.
--
-- Any row that does NOT match this table (in particular: anon or
-- authenticated able to execute any admin_*/submit_payment/
-- generate_order_number/check_rate_limit function) is a privilege-
-- escalation finding and must be revoked immediately:
--
--   revoke all on function <name>(<args>) from anon, authenticated;
-- ============================================================
