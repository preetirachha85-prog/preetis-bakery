grant usage on schema public to anon, authenticated;

grant select on public.categories,
  public.products,
  public.product_images,
  public.product_variants,
  public.addons,
  public.product_addons,
  public.delivery_slots,
  public.bakery_settings
to anon, authenticated;

grant select, insert, update, delete on public.profiles,
  public.admin_users,
  public.addresses,
  public.coupons,
  public.orders,
  public.order_items,
  public.order_item_addons,
  public.affiliate_profiles,
  public.affiliate_referrals,
  public.affiliate_commissions,
  public.blocked_delivery_dates
to authenticated;

grant select on public.affiliate_profiles,
  public.affiliate_referrals,
  public.affiliate_commissions
to authenticated;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.place_order(text,text,text,text,timestamptz,uuid,text,jsonb,text,text) to authenticated;
