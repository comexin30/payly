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
