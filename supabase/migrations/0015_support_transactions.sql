-- Atomic support writes so a ticket and its first message, or a reply and
-- its status update, cannot be split across two independent statements.
create or replace function create_support_ticket_with_message(
  p_order_id uuid,
  p_customer_id uuid,
  p_name text,
  p_email text,
  p_message text,
  p_sender_user_id uuid
) returns support_tickets as $$
declare result support_tickets;
begin
  insert into support_tickets (order_id, customer_id, name, email, message, status)
  values (p_order_id, p_customer_id, p_name, p_email, p_message, 'open')
  returning * into result;
  insert into support_messages (ticket_id, sender_type, sender_user_id, message)
  values (result.id, 'customer', p_sender_user_id, p_message);
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function create_support_ticket_with_message(uuid, uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function create_support_ticket_with_message(uuid, uuid, text, text, text, uuid) to service_role;

create or replace function admin_reply_support_ticket(
  p_ticket_id uuid,
  p_actor uuid,
  p_response text,
  p_status text
) returns support_tickets as $$
declare result support_tickets;
begin
  if not exists (select 1 from admin_users where user_id = p_actor) then raise exception 'not_authorized'; end if;
  if p_status not in ('open','in_progress','resolved','closed') then raise exception 'invalid_status'; end if;
  select * into result from support_tickets where id = p_ticket_id for update;
  if result.id is null then raise exception 'ticket_not_found'; end if;
  insert into support_messages (ticket_id, sender_type, sender_user_id, message)
  values (p_ticket_id, 'admin', p_actor, p_response);
  update support_tickets set response=p_response, responded_by=p_actor, responded_at=now(), status=p_status where id=p_ticket_id returning * into result;
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function admin_reply_support_ticket(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function admin_reply_support_ticket(uuid, uuid, text, text) to service_role;

create or replace function customer_reply_support_ticket(
  p_ticket_id uuid,
  p_sender_user_id uuid,
  p_message text
) returns support_tickets as $$
declare result support_tickets;
begin
  select * into result from support_tickets where id = p_ticket_id for update;
  if result.id is null then raise exception 'ticket_not_found'; end if;
  insert into support_messages (ticket_id, sender_type, sender_user_id, message)
  values (p_ticket_id, 'customer', p_sender_user_id, p_message);
  if result.status in ('resolved','closed') then
    update support_tickets set status='open' where id=p_ticket_id returning * into result;
  end if;
  return result;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;
revoke all on function customer_reply_support_ticket(uuid, uuid, text) from public, anon, authenticated;
grant execute on function customer_reply_support_ticket(uuid, uuid, text) to service_role;
