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
  if found then
    return v_code;
  end if;

  select coalesce((value->>'default_commission_percent')::numeric, 10)
  into v_default_commission
  from public.bakery_settings
  where key = 'affiliate';
  v_default_commission := coalesce(v_default_commission, 10);

  loop
    v_code := 'PB' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (
      select 1 from public.affiliate_profiles where code = v_code
    );
  end loop;

  insert into public.affiliate_profiles (user_id, code, status, commission_percent)
  values (auth.uid(), v_code, 'pending', v_default_commission);

  return v_code;
end;
$$;

revoke all on function public.request_affiliate() from public;
grant execute on function public.request_affiliate() to authenticated;

create or replace function public.record_affiliate_commission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_affiliate_id uuid;
  v_commission_percent numeric(5,2);
begin
  if new.status = 'delivered' and old.status is distinct from new.status then
    select r.affiliate_id, a.commission_percent
    into v_affiliate_id, v_commission_percent
    from public.affiliate_referrals r
    join public.affiliate_profiles a on a.id = r.affiliate_id
    where r.order_id = new.id
      and a.status = 'approved';

    if found then
      insert into public.affiliate_commissions (affiliate_id, order_id, amount)
      values (
        v_affiliate_id,
        new.id,
        round(greatest(new.subtotal - new.discount, 0) * v_commission_percent / 100)
      )
      on conflict (affiliate_id, order_id) do nothing;
    end if;
  elsif new.status = 'cancelled' and old.status is distinct from new.status then
    update public.affiliate_commissions
    set status = 'cancelled'
    where order_id = new.id and status = 'pending';
  end if;

  return new;
end;
$$;

drop trigger if exists orders_affiliate_commission on public.orders;
create trigger orders_affiliate_commission
after update of status on public.orders
for each row
execute function public.record_affiliate_commission();
