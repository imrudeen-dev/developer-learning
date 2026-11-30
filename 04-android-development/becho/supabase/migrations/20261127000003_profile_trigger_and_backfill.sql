-- Profile creation for every account. Idempotent and additive: safe to run on dev and on prod,
-- and safe to run again.
--
-- Why: the v3 baseline only covers the public schema, so it created public.handle_new_user()
-- but never the trigger on auth.users that calls it. Accounts created in a project without that
-- trigger have no row in public.profiles, and publishing then fails with a foreign key error
-- (23503 on listings.seller_id). Prod was in that state.

begin;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auth' and c.relname = 'users' and t.tgname = 'on_auth_user_created'
  ) then
    create trigger on_auth_user_created
      after insert on auth.users
      for each row execute function public.handle_new_user();
  end if;
end $$;

-- Backfill accounts that were created while the trigger was missing.
insert into public.profiles (id, full_name)
select u.id, nullif(u.raw_user_meta_data ->> 'full_name', '')
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;

-- Safety net: the app tries to create a missing profile on sign-in (auth-context fetchProfile).
-- Until now that could never work, because signed-in users had no INSERT permission on profiles.
-- This allows a user to create ONLY their own row, with only id and full_name.
grant insert (id, full_name) on public.profiles to authenticated;

drop policy if exists "Users create their own profile" on public.profiles;
create policy "Users create their own profile"
  on public.profiles
  for insert
  to authenticated
  with check (id = (select auth.uid()));

commit;
