-- Keep the customer profile email in sync after an authenticated user
-- confirms an email-address change through Supabase Auth.
create or replace function sync_customer_auth_user() returns trigger as $$
begin
  update customers
  set
    email = coalesce(new.email, email),
    full_name = coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), full_name),
    whatsapp = coalesce(nullif(new.raw_user_meta_data ->> 'whatsapp', ''), whatsapp)
  where user_id = new.id;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function sync_customer_auth_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_updated_customer on auth.users;
create trigger on_auth_user_updated_customer
  after update of email, raw_user_meta_data on auth.users
  for each row execute function sync_customer_auth_user();
