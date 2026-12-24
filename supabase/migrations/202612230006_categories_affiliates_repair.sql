create extension if not exists pgcrypto;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  is_active boolean not null default true
);

insert into public.categories (name, slug, is_active)
values
  ('Cakes', 'cakes', true),
  ('Cupcakes', 'cupcakes', true),
  ('Chocolates', 'chocolates', true)
on conflict (slug) do update
set name = excluded.name, is_active = true;

create table if not exists public.affiliate_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  code text not null unique,
  status text not null default 'pending' check (status in ('pending','approved','rejected','disabled')),
  commission_percent numeric(5,2) not null default 10 check (commission_percent >= 0 and commission_percent <= 100),
  created_at timestamptz not null default now()
);

create table if not exists public.affiliate_referrals (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.affiliate_profiles(id) on delete cascade,
  order_id uuid unique,
  referral_code text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.affiliate_commissions (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.affiliate_profiles(id) on delete cascade,
  order_id uuid not null,
  amount integer not null check (amount >= 0),
  status text not null default 'pending' check (status in ('pending','paid','cancelled')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  unique(affiliate_id, order_id)
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;
grant execute on function public.is_admin() to authenticated;

create or replace function public.request_affiliate()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_default_commission numeric(5,2);
begin
  if auth.uid() is null then
    raise exception 'Sign in before applying to the affiliate program';
  end if;

  select code into v_code
  from public.affiliate_profiles
  where user_id = auth.uid();
  if found then return v_code; end if;

  select coalesce((value->>'default_commission_percent')::numeric, 10)
  into v_default_commission
  from public.bakery_settings
  where key = 'affiliate';
  v_default_commission := coalesce(v_default_commission, 10);

  loop
    v_code := 'PB' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.affiliate_profiles where code = v_code);
  end loop;

  insert into public.affiliate_profiles (user_id, code, status, commission_percent)
  values (auth.uid(), v_code, 'pending', v_default_commission);
  return v_code;
end;
$$;

revoke all on function public.request_affiliate() from public;
grant execute on function public.request_affiliate() to authenticated;

alter table public.categories enable row level security;
alter table public.affiliate_profiles enable row level security;
alter table public.affiliate_referrals enable row level security;
alter table public.affiliate_commissions enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='categories' and policyname='public active categories') then
    execute 'create policy "public active categories" on public.categories for select using (is_active)';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='categories' and policyname='admin categories') then
    execute 'create policy "admin categories" on public.categories for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='affiliate_profiles' and policyname='affiliate own profile') then
    execute 'create policy "affiliate own profile" on public.affiliate_profiles for select using (user_id=auth.uid() or public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='affiliate_profiles' and policyname='admin affiliates') then
    execute 'create policy "admin affiliates" on public.affiliate_profiles for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='affiliate_referrals' and policyname='affiliate own referrals') then
    execute 'create policy "affiliate own referrals" on public.affiliate_referrals for select using (exists (select 1 from public.affiliate_profiles a where a.id=affiliate_id and (a.user_id=auth.uid() or public.is_admin())))';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='affiliate_referrals' and policyname='admin referrals') then
    execute 'create policy "admin referrals" on public.affiliate_referrals for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='affiliate_commissions' and policyname='affiliate own commissions') then
    execute 'create policy "affiliate own commissions" on public.affiliate_commissions for select using (exists (select 1 from public.affiliate_profiles a where a.id=affiliate_id and (a.user_id=auth.uid() or public.is_admin())))';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='affiliate_commissions' and policyname='admin commissions') then
    execute 'create policy "admin commissions" on public.affiliate_commissions for all using (public.is_admin()) with check (public.is_admin())';
  end if;
end;
$$;

grant select on public.categories to anon, authenticated;
grant all on public.categories to authenticated;
grant select on public.affiliate_profiles, public.affiliate_referrals, public.affiliate_commissions to authenticated;
grant all on public.affiliate_profiles, public.affiliate_referrals, public.affiliate_commissions to authenticated;

do $$
begin
  if to_regclass('public.products') is not null then
    execute 'grant select, insert, update, delete on public.products to authenticated';
    execute 'grant select on public.products to anon';
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='products' and column_name='is_active')
      and not exists (select 1 from pg_policies where schemaname='public' and tablename='products' and policyname='public active products') then
      execute 'alter table public.products enable row level security';
      execute 'create policy "public active products" on public.products for select using (is_active)';
    end if;
    if not exists (select 1 from pg_policies where schemaname='public' and tablename='products' and policyname='admin products') then
      execute 'create policy "admin products" on public.products for all using (public.is_admin()) with check (public.is_admin())';
    end if;
  end if;
end;
$$;

notify pgrst, 'reload schema';
