do $$
begin
  create type public.order_status as enum (
    'pending', 'confirmed', 'preparing', 'ready',
    'out_for_delivery', 'delivered', 'cancelled'
  );
exception
  when duplicate_object then null;
end;
$$;

alter table public.products
  add column if not exists category_id uuid references public.categories(id),
  add column if not exists description text,
  add column if not exists base_price integer,
  add column if not exists sale_price integer,
  add column if not exists tags text[] not null default '{}';

alter table public.addons
  add column if not exists name text,
  add column if not exists image_url text,
  add column if not exists price integer,
  add column if not exists is_active boolean not null default true;

alter table public.delivery_slots
  add column if not exists name text not null default 'Delivery slot',
  add column if not exists start_time time not null default '10:00',
  add column if not exists end_time time not null default '12:00',
  add column if not exists capacity integer not null default 10,
  add column if not exists is_active boolean not null default true;

update public.delivery_slots set name='Delivery slot' where name is null;
update public.delivery_slots set start_time='10:00' where start_time is null;
update public.delivery_slots set end_time='12:00' where end_time is null;
alter table public.delivery_slots alter column name set default 'Delivery slot';
alter table public.delivery_slots alter column name set not null;
alter table public.delivery_slots alter column start_time set default '10:00';
alter table public.delivery_slots alter column start_time set not null;
alter table public.delivery_slots alter column end_time set default '12:00';
alter table public.delivery_slots alter column end_time set not null;

alter table public.bakery_settings
  add column if not exists key text,
  add column if not exists value jsonb,
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  image_url text not null,
  is_primary boolean not null default false,
  sort_order integer not null default 0
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  flavour text,
  size text,
  price integer not null check (price >= 0),
  is_active boolean not null default true
);

create table if not exists public.product_addons (
  product_id uuid not null references public.products(id) on delete cascade,
  addon_id uuid not null references public.addons(id) on delete cascade,
  primary key (product_id, addon_id)
);

create table if not exists public.blocked_delivery_dates (
  delivery_date date primary key,
  reason text
);

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text,
  recipient_name text not null,
  phone text not null,
  line1 text not null,
  line2 text,
  city text not null,
  state text not null,
  postal_code text not null,
  is_default boolean not null default false
);

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('fixed','percentage')),
  discount_value integer not null check (discount_value >= 0),
  minimum_order integer not null default 0,
  expires_at timestamptz,
  is_active boolean not null default true
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid references auth.users(id),
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  delivery_address text not null,
  delivery_date timestamptz not null,
  delivery_slot_id uuid references public.delivery_slots(id),
  special_instructions text,
  subtotal integer not null check (subtotal >= 0),
  delivery_charge integer not null default 0 check (delivery_charge >= 0),
  discount integer not null default 0 check (discount >= 0),
  total integer not null check (total >= 0),
  status public.order_status not null default 'pending',
  payment_status text not null default 'pending',
  payment_provider text,
  payment_reference text,
  coupon_id uuid references public.coupons(id),
  affiliate_referral_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  variant_id uuid references public.product_variants(id),
  product_name text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total integer not null check (line_total >= 0)
);

create table if not exists public.order_item_addons (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  addon_id uuid references public.addons(id),
  addon_name text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null default 1 check (quantity > 0)
);

create unique index if not exists bakery_settings_key_unique
  on public.bakery_settings(key) where key is not null;

create or replace function public.sync_auth_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists sync_auth_user_profile on auth.users;
create trigger sync_auth_user_profile
after insert or update of email on auth.users
for each row execute function public.sync_auth_user_profile();

insert into public.profiles (id, email)
select id, email from auth.users
on conflict (id) do update set email = excluded.email;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='profiles own') then
    execute 'create policy "profiles own" on public.profiles for all using (id=auth.uid()) with check (id=auth.uid())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='admin profiles') then
    execute 'create policy "admin profiles" on public.profiles for select using (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='orders' and policyname='orders own') then
    execute 'create policy "orders own" on public.orders for select using (user_id=auth.uid() or public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='orders' and policyname='admin all orders') then
    execute 'create policy "admin all orders" on public.orders for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='order_items' and policyname='order_items own') then
    execute 'create policy "order_items own" on public.order_items for select using (exists (select 1 from public.orders o where o.id=order_id and (o.user_id=auth.uid() or public.is_admin())))';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='order_items' and policyname='admin all order items') then
    execute 'create policy "admin all order items" on public.order_items for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='order_item_addons' and policyname='order addons own') then
    execute 'create policy "order addons own" on public.order_item_addons for select using (exists (select 1 from public.order_items oi join public.orders o on o.id=oi.order_id where oi.id=order_item_id and (o.user_id=auth.uid() or public.is_admin())))';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='order_item_addons' and policyname='admin all order addons') then
    execute 'create policy "admin all order addons" on public.order_item_addons for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='addresses' and policyname='addresses own') then
    execute 'create policy "addresses own" on public.addresses for all using (user_id=auth.uid()) with check (user_id=auth.uid())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='product_images' and policyname='public product images') then
    execute 'create policy "public product images" on public.product_images for select using (exists (select 1 from public.products p where p.id=product_id and p.is_active))';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='product_images' and policyname='admin images') then
    execute 'create policy "admin images" on public.product_images for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='product_variants' and policyname='public variants') then
    execute 'create policy "public variants" on public.product_variants for select using (is_active)';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='product_variants' and policyname='admin variants') then
    execute 'create policy "admin variants" on public.product_variants for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='product_addons' and policyname='public product addons') then
    execute 'create policy "public product addons" on public.product_addons for select using (true)';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='product_addons' and policyname='admin product addons') then
    execute 'create policy "admin product addons" on public.product_addons for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='addons' and policyname='public addons') then
    execute 'create policy "public addons" on public.addons for select using (is_active)';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='addons' and policyname='admin addons') then
    execute 'create policy "admin addons" on public.addons for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='delivery_slots' and policyname='public delivery slots') then
    execute 'create policy "public delivery slots" on public.delivery_slots for select using (is_active)';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='delivery_slots' and policyname='admin delivery slots') then
    execute 'create policy "admin delivery slots" on public.delivery_slots for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='bakery_settings' and policyname='public settings') then
    execute 'create policy "public settings" on public.bakery_settings for select using (true)';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='bakery_settings' and policyname='admin settings') then
    execute 'create policy "admin settings" on public.bakery_settings for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='coupons' and policyname='admin coupons') then
    execute 'create policy "admin coupons" on public.coupons for all using (public.is_admin()) with check (public.is_admin())';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='blocked_delivery_dates' and policyname='admin blocked dates') then
    execute 'create policy "admin blocked dates" on public.blocked_delivery_dates for all using (public.is_admin()) with check (public.is_admin())';
  end if;
end;
$$;

alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_addons enable row level security;
alter table public.addresses enable row level security;
alter table public.product_images enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_addons enable row level security;
alter table public.addons enable row level security;
alter table public.delivery_slots enable row level security;
alter table public.bakery_settings enable row level security;
alter table public.coupons enable row level security;
alter table public.blocked_delivery_dates enable row level security;

grant select, insert, update, delete on public.profiles, public.addresses to authenticated;
grant select, insert, update, delete on public.orders, public.order_items, public.order_item_addons to authenticated;
grant select, insert, update, delete on public.products, public.product_images, public.product_variants, public.product_addons to authenticated;
grant select on public.products, public.product_images, public.product_variants, public.product_addons, public.addons, public.delivery_slots, public.categories, public.bakery_settings to anon, authenticated;
grant select, insert, update, delete on public.addons, public.delivery_slots, public.bakery_settings, public.coupons, public.blocked_delivery_dates to authenticated;

notify pgrst, 'reload schema';
