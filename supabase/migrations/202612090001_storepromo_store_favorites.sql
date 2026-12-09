begin;

create table public.storepromo_store_favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  store_id uuid not null references public.storepromo_stores(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, store_id)
);

create index storepromo_favorites_store_idx on public.storepromo_store_favorites (store_id);

alter table public.storepromo_store_favorites enable row level security;

revoke all on public.storepromo_store_favorites from public, anon, authenticated, service_role;
grant select, delete on public.storepromo_store_favorites to authenticated;
grant insert (store_id) on public.storepromo_store_favorites to authenticated;

create policy storepromo_store_favorites_select_own
  on public.storepromo_store_favorites for select to authenticated
  using ((select auth.uid()) = user_id);

create policy storepromo_store_favorites_insert_own
  on public.storepromo_store_favorites for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.storepromo_stores
      where id = storepromo_store_favorites.store_id and status = 'approved'
    )
  );

create policy storepromo_store_favorites_delete_own
  on public.storepromo_store_favorites for delete to authenticated
  using ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';

commit;
