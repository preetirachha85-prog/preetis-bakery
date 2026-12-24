create extension if not exists pgcrypto;

create type order_status as enum ('pending','confirmed','preparing','ready','out_for_delivery','delivered','cancelled');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin','staff')),
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  is_active boolean not null default true
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id),
  name text not null,
  description text,
  base_price integer not null check (base_price >= 0),
  sale_price integer check (sale_price is null or sale_price >= 0),
  tags text[] not null default '{}',
  is_active boolean not null default true,
  preparation_hours integer not null default 24 check (preparation_hours >= 0),
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  image_url text not null,
  is_primary boolean not null default false,
  sort_order integer not null default 0
);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  flavour text,
  size text,
  price integer not null check (price >= 0),
  is_active boolean not null default true,
  unique(product_id, name)
);

create table public.addons (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  image_url text,
  price integer not null check (price >= 0),
  is_active boolean not null default true
);

create table public.product_addons (
  product_id uuid references public.products(id) on delete cascade,
  addon_id uuid references public.addons(id) on delete cascade,
  primary key (product_id, addon_id)
);

create table public.delivery_slots (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_time time not null,
  end_time time not null,
  capacity integer not null default 10 check (capacity >= 0),
  is_active boolean not null default true
);

create table public.blocked_delivery_dates (
  delivery_date date primary key,
  reason text
);

create table public.addresses (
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

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('fixed','percentage')),
  discount_value integer not null check (discount_value >= 0),
  minimum_order integer not null default 0,
  expires_at timestamptz,
  is_active boolean not null default true
);

create table public.orders (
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
  delivery_charge integer not null check (delivery_charge >= 0),
  discount integer not null default 0 check (discount >= 0),
  total integer not null check (total >= 0),
  status order_status not null default 'pending',
  payment_status text not null default 'pending',
  payment_provider text,
  payment_reference text,
  coupon_id uuid references public.coupons(id),
  affiliate_referral_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  variant_id uuid references public.product_variants(id),
  product_name text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total integer not null check (line_total >= 0)
);

create table public.order_item_addons (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  addon_id uuid references public.addons(id),
  addon_name text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null default 1 check (quantity > 0)
);

create table public.affiliate_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  code text not null unique,
  status text not null default 'pending' check (status in ('pending','approved','rejected','disabled')),
  commission_percent numeric(5,2) not null check (commission_percent >= 0 and commission_percent <= 100),
  created_at timestamptz not null default now()
);

create table public.affiliate_referrals (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.affiliate_profiles(id),
  order_id uuid unique references public.orders(id),
  referral_code text not null,
  created_at timestamptz not null default now()
);

create table public.affiliate_commissions (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.affiliate_profiles(id),
  order_id uuid not null references public.orders(id),
  amount integer not null check (amount >= 0),
  status text not null default 'pending' check (status in ('pending','paid','cancelled')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  unique(affiliate_id, order_id)
);

create table public.bakery_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create index on public.products(category_id, is_active);
create index on public.orders(user_id, created_at desc);
create index on public.orders(status, created_at desc);
create index on public.order_items(order_id);
create index on public.affiliate_commissions(affiliate_id, status);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admin_users where user_id = auth.uid()) $$;

alter table public.profiles enable row level security;
alter table public.admin_users enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_variants enable row level security;
alter table public.addons enable row level security;
alter table public.product_addons enable row level security;
alter table public.delivery_slots enable row level security;
alter table public.blocked_delivery_dates enable row level security;
alter table public.addresses enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_addons enable row level security;
alter table public.affiliate_profiles enable row level security;
alter table public.affiliate_referrals enable row level security;
alter table public.affiliate_commissions enable row level security;
alter table public.bakery_settings enable row level security;

create policy "profiles own" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy "addresses own" on public.addresses for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "orders own" on public.orders for select using (user_id = auth.uid() or is_admin());
create policy "order_items own" on public.order_items for select using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or is_admin())));
create policy "order addons own" on public.order_item_addons for select using (exists (select 1 from public.order_items oi join public.orders o on o.id=oi.order_id where oi.id=order_item_id and (o.user_id=auth.uid() or is_admin())));

create policy "public active categories" on public.categories for select using (is_active);
create policy "public active products" on public.products for select using (is_active);
create policy "public product images" on public.product_images for select using (exists (select 1 from public.products p where p.id=product_id and p.is_active));
create policy "public variants" on public.product_variants for select using (is_active);
create policy "public addons" on public.addons for select using (is_active);
create policy "public product addons" on public.product_addons for select using (true);
create policy "public delivery slots" on public.delivery_slots for select using (is_active);
create policy "public settings" on public.bakery_settings for select using (true);

create policy "affiliate own profile" on public.affiliate_profiles for select using (user_id=auth.uid() or is_admin());
create policy "affiliate own referrals" on public.affiliate_referrals for select using (exists (select 1 from public.affiliate_profiles a where a.id=affiliate_id and (a.user_id=auth.uid() or is_admin())));
create policy "affiliate own commissions" on public.affiliate_commissions for select using (exists (select 1 from public.affiliate_profiles a where a.id=affiliate_id and (a.user_id=auth.uid() or is_admin())));

create policy "admin categories" on public.categories for all using (is_admin()) with check (is_admin());
create policy "admin products" on public.products for all using (is_admin()) with check (is_admin());
create policy "admin images" on public.product_images for all using (is_admin()) with check (is_admin());
create policy "admin variants" on public.product_variants for all using (is_admin()) with check (is_admin());
create policy "admin addons" on public.addons for all using (is_admin()) with check (is_admin());
create policy "admin product addons" on public.product_addons for all using (is_admin()) with check (is_admin());
create policy "admin slots" on public.delivery_slots for all using (is_admin()) with check (is_admin());
create policy "admin blocked dates" on public.blocked_delivery_dates for all using (is_admin()) with check (is_admin());
create policy "admin coupons" on public.coupons for all using (is_admin()) with check (is_admin());
create policy "admin all orders" on public.orders for all using (is_admin()) with check (is_admin());
create policy "admin all order items" on public.order_items for all using (is_admin()) with check (is_admin());
create policy "admin all order addons" on public.order_item_addons for all using (is_admin()) with check (is_admin());
create policy "admin affiliates" on public.affiliate_profiles for all using (is_admin()) with check (is_admin());
create policy "admin referrals" on public.affiliate_referrals for all using (is_admin()) with check (is_admin());
create policy "admin commissions" on public.affiliate_commissions for all using (is_admin()) with check (is_admin());
create policy "admin settings" on public.bakery_settings for all using (is_admin()) with check (is_admin());

insert into storage.buckets (id, name, public) values ('product-images','product-images',true), ('addon-images','addon-images',true)
on conflict (id) do nothing;

create or replace function public.place_order(
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_delivery_address text,
  p_delivery_date timestamptz,
  p_delivery_slot_id uuid,
  p_special_instructions text,
  p_items jsonb,
  p_coupon_code text default null,
  p_referral_code text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid := gen_random_uuid();
  v_order_number text;
  v_item jsonb;
  v_product public.products%rowtype;
  v_variant public.product_variants%rowtype;
  v_quantity integer;
  v_unit_price integer;
  v_line_total integer;
  v_subtotal integer := 0;
  v_longest_hours integer := 0;
  v_delivery_charge integer := 0;
  v_discount integer := 0;
  v_total integer;
  v_coupon public.coupons%rowtype;
  v_slot public.delivery_slots%rowtype;
  v_bookings integer;
  v_affiliate public.affiliate_profiles%rowtype;
  v_coupon_id uuid;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty';
  end if;

  select * into v_slot from public.delivery_slots
  where id = p_delivery_slot_id and is_active = true
  for update;
  if not found then raise exception 'Delivery slot is unavailable'; end if;

  select count(*) into v_bookings
  from public.orders
  where delivery_slot_id = p_delivery_slot_id
    and delivery_date::date = p_delivery_date::date
    and status <> 'cancelled';
  if v_bookings >= v_slot.capacity then raise exception 'Delivery slot is fully booked'; end if;

  if exists (
    select 1 from public.blocked_delivery_dates
    where delivery_date = p_delivery_date::date
  ) then raise exception 'Delivery date is blocked'; end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid and is_active = true;
    if not found then raise exception 'A product is unavailable'; end if;

    v_quantity := greatest(coalesce((v_item->>'quantity')::integer, 1), 1);
    v_unit_price := coalesce(v_product.sale_price, v_product.base_price);

    if v_item ? 'variant_id' and nullif(v_item->>'variant_id','') is not null then
      select * into v_variant
      from public.product_variants
      where id = (v_item->>'variant_id')::uuid
        and product_id = v_product.id
        and is_active = true;
      if not found then raise exception 'A selected variant is unavailable'; end if;
      v_unit_price := v_variant.price;
    end if;

    v_line_total := v_unit_price * v_quantity;
    v_subtotal := v_subtotal + v_line_total;
    v_longest_hours := greatest(v_longest_hours, v_product.preparation_hours);
  end loop;

  if p_delivery_date < now() + make_interval(hours => v_longest_hours) then
    raise exception 'Delivery time is earlier than required preparation time';
  end if;

  select * into v_coupon
  from public.coupons
  where code = upper(trim(p_coupon_code)) and is_active = true
    and (expires_at is null or expires_at > now())
    and minimum_order <= v_subtotal;
  if found then
    v_coupon_id := v_coupon.id;
    if v_coupon.discount_type = 'percentage' then
      v_discount := round(v_subtotal * v_coupon.discount_value::numeric / 100);
    else
      v_discount := least(v_subtotal, v_coupon.discount_value);
    end;
  end if;

  select coalesce((value->>'delivery_charge')::integer, 0)
  into v_delivery_charge
  from public.bakery_settings
  where key = 'store';

  v_total := greatest(v_subtotal - v_discount + v_delivery_charge, 0);
  v_order_number := 'PB-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(v_order_id::text, 1, 8));

  insert into public.orders (
    id, order_number, user_id, customer_name, customer_email, customer_phone,
    delivery_address, delivery_date, delivery_slot_id, special_instructions,
    subtotal, delivery_charge, discount, total, coupon_id
  ) values (
    v_order_id, v_order_number, auth.uid(), p_customer_name, p_customer_email, p_customer_phone,
    p_delivery_address, p_delivery_date, p_delivery_slot_id, p_special_instructions,
    v_subtotal, v_delivery_charge, v_discount, v_total,
    v_coupon_id
  );

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid;
    v_quantity := greatest(coalesce((v_item->>'quantity')::integer, 1), 1);
    v_unit_price := coalesce(v_product.sale_price, v_product.base_price);

    if v_item ? 'variant_id' and nullif(v_item->>'variant_id','') is not null then
      select * into v_variant
      from public.product_variants
      where id = (v_item->>'variant_id')::uuid
        and product_id = v_product.id
        and is_active = true;
      v_unit_price := v_variant.price;
    end if;

    insert into public.order_items (
      order_id, product_id, variant_id, product_name, unit_price, quantity, line_total
    ) values (
      v_order_id, v_product.id,
      nullif(v_item->>'variant_id','')::uuid,
      v_product.name, v_unit_price, v_quantity, v_unit_price * v_quantity
    );
  end loop;

  if p_referral_code is not null then
    select * into v_affiliate
    from public.affiliate_profiles
    where code = upper(trim(p_referral_code)) and status = 'approved';
    if found then
      insert into public.affiliate_referrals (affiliate_id, order_id, referral_code)
      values (v_affiliate.id, v_order_id, v_affiliate.code);
    end if;
  end if;

  return v_order_id;
end;
$$;

grant execute on function public.place_order(text,text,text,text,timestamptz,uuid,text,jsonb,text,text) to authenticated;
