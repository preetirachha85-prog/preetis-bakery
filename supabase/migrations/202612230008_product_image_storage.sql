insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname='storage'
      and tablename='objects'
      and policyname='admin upload product images'
  ) then
    execute 'create policy "admin upload product images" on storage.objects for insert to authenticated with check (bucket_id = ''product-images'' and public.is_admin())';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname='storage'
      and tablename='objects'
      and policyname='admin update product images'
  ) then
    execute 'create policy "admin update product images" on storage.objects for update to authenticated using (bucket_id = ''product-images'' and public.is_admin()) with check (bucket_id = ''product-images'' and public.is_admin())';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname='storage'
      and tablename='objects'
      and policyname='admin delete product images'
  ) then
    execute 'create policy "admin delete product images" on storage.objects for delete to authenticated using (bucket_id = ''product-images'' and public.is_admin())';
  end if;
end;
$$;
