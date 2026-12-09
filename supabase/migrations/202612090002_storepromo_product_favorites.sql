begin;

create table public.storepromo_product_favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id uuid not null references public.storepromo_products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create index storepromo_product_favorites_product_idx
  on public.storepromo_product_favorites (product_id);

alter table public.storepromo_product_favorites enable row level security;

revoke all on public.storepromo_product_favorites from public, anon, authenticated, service_role;
grant select, delete on public.storepromo_product_favorites to authenticated;
grant insert (product_id) on public.storepromo_product_favorites to authenticated;

create policy storepromo_product_favorites_select_own
  on public.storepromo_product_favorites for select to authenticated
  using ((select auth.uid()) = user_id);

create policy storepromo_product_favorites_insert_own
  on public.storepromo_product_favorites for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.storepromo_products as product
      join public.storepromo_stores as store on store.id = product.store_id
      where product.id = storepromo_product_favorites.product_id
        and product.active
        and store.status = 'approved'
    )
  );

create policy storepromo_product_favorites_delete_own
  on public.storepromo_product_favorites for delete to authenticated
  using ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';

commit;
