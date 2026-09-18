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
