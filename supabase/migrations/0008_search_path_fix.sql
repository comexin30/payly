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
