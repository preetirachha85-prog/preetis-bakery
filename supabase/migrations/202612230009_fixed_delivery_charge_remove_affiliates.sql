do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'bakery_settings'
      and column_name = 'setting_name'
  ) then
    execute $migration$
      insert into public.bakery_settings (setting_name, key, value)
      values ('store', 'store', '{"delivery_charge": 0}'::jsonb)
      on conflict do nothing
    $migration$;
  else
    insert into public.bakery_settings (key, value)
    values ('store', '{"delivery_charge": 0}'::jsonb)
    on conflict do nothing;
  end if;
end;
$$;

alter table public.orders
  add column if not exists home_delivery boolean not null default true,
  alter column delivery_address drop not null;

create or replace function public.get_delivery_charge()
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select (value->>'delivery_charge')::integer
     from public.bakery_settings
     where key = 'store'),
    0
  )
$$;

grant execute on function public.get_delivery_charge() to anon, authenticated;

create or replace function public.set_delivery_charge(p_delivery_charge integer)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  if p_delivery_charge is null or p_delivery_charge < 0 then
    raise exception 'Delivery charge must be zero or more';
  end if;

  update public.bakery_settings
  set value = jsonb_set(coalesce(value, '{}'::jsonb), '{delivery_charge}', to_jsonb(p_delivery_charge), true),
      updated_at = now()
  where key = 'store';

  if not found then
    insert into public.bakery_settings (key, value)
    values ('store', jsonb_build_object('delivery_charge', p_delivery_charge));
  end if;
end;
$$;

revoke all on function public.set_delivery_charge(integer) from public;
grant execute on function public.set_delivery_charge(integer) to authenticated;

drop function if exists public.place_order(text,text,text,text,timestamptz,uuid,text,jsonb,text,text);
drop function if exists public.place_order(text,text,text,text,text,timestamptz,uuid,text,jsonb,text);
drop function if exists public.place_order(text,text,text,text,boolean,timestamptz,uuid,text,jsonb,text);
drop function if exists public.place_order(text,text,text,text,boolean,timestamptz,text,jsonb,text);

create function public.place_order(
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_delivery_address text,
  p_home_delivery boolean,
  p_delivery_date timestamptz,
  p_special_instructions text,
  p_items jsonb,
  p_coupon_code text default null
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
  v_coupon_id uuid;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty';
  end if;
  if p_home_delivery is null then
    raise exception 'Choose home delivery or pickup';
  end if;
  if p_home_delivery and nullif(trim(p_delivery_address), '') is null then
    raise exception 'Delivery address is required for home delivery';
  end if;
  if p_home_delivery then
    v_delivery_charge := public.get_delivery_charge();
  end if;

  if exists (
    select 1 from public.blocked_delivery_dates
    where delivery_date = p_delivery_date::date
  ) then raise exception 'Selected date is blocked'; end if;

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
    raise exception 'Selected date is earlier than required preparation time';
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
    end if;
  end if;

  v_total := greatest(v_subtotal - v_discount + v_delivery_charge, 0);
  v_order_number := 'PB-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(v_order_id::text, 1, 8));

  insert into public.orders (
    id, order_number, user_id, customer_name, customer_email, customer_phone,
    delivery_address, home_delivery, delivery_date,
    special_instructions, subtotal, delivery_charge, discount, total, coupon_id
  ) values (
    v_order_id, v_order_number, auth.uid(), p_customer_name, p_customer_email,
    p_customer_phone, case when p_home_delivery then trim(p_delivery_address) else null end,
    p_home_delivery, p_delivery_date, p_special_instructions,
    v_subtotal, v_delivery_charge, v_discount, v_total, v_coupon_id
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
      v_order_id, v_product.id, nullif(v_item->>'variant_id','')::uuid,
      v_product.name, v_unit_price, v_quantity, v_unit_price * v_quantity
    );
  end loop;

  return v_order_id;
end;
$$;

grant execute on function public.place_order(text,text,text,text,boolean,timestamptz,text,jsonb,text) to anon, authenticated;

drop trigger if exists orders_affiliate_commission on public.orders;
drop function if exists public.record_affiliate_commission();
drop function if exists public.request_affiliate();

do $$
begin
  if to_regclass('public.affiliate_profiles') is not null
    and to_regclass('public.affiliate_referrals') is not null
    and to_regclass('public.affiliate_commissions') is not null then
    execute 'revoke all on public.affiliate_profiles, public.affiliate_referrals, public.affiliate_commissions from anon, authenticated';
  end if;
end;
$$;

notify pgrst, 'reload schema';
