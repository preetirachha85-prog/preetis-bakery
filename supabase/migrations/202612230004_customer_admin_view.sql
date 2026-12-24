alter table public.profiles
add column if not exists email text;

create or replace function public.sync_auth_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update
  set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists sync_auth_user_profile on auth.users;
create trigger sync_auth_user_profile
after insert or update of email on auth.users
for each row
execute function public.sync_auth_user_profile();

insert into public.profiles (id, email)
select id, email
from auth.users
on conflict (id) do update
set email = excluded.email;

drop policy if exists "admin profiles" on public.profiles;
create policy "admin profiles"
on public.profiles
for select
using (public.is_admin());

grant select on public.profiles to authenticated;
