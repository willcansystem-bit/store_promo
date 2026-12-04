begin;

create table public.storepromo_stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$'),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  description text not null check (char_length(btrim(description)) between 1 and 600),
  neighborhood text not null check (char_length(btrim(neighborhood)) between 1 and 100),
  pickup boolean not null default true,
  delivery boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'approved', 'suspended')),
  created_at timestamptz not null default now(),
  check (pickup or delivery)
);

create table public.storepromo_products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.storepromo_stores(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 140),
  description text not null check (char_length(btrim(description)) between 1 and 1000),
  price_cents integer not null check (price_cents > 0),
  stock integer not null default 0 check (stock between 0 and 1000000),
  image_path text check (
    image_path ~ ('^' || store_id::text || '/[a-f0-9-]{36}[.](jpg|png|webp)$')
  ),
  active boolean not null default false,
  created_at timestamptz not null default now()
);

create index storepromo_products_store_id_idx on public.storepromo_products (store_id);

alter table public.storepromo_stores enable row level security;
alter table public.storepromo_products enable row level security;

revoke all on public.storepromo_stores, public.storepromo_products from public, anon, authenticated;
grant select (id, slug, name, description, neighborhood, pickup, delivery, status)
  on public.storepromo_stores to anon, authenticated;
grant insert (owner_id, slug, name, description, neighborhood, pickup, delivery),
  update (name, description, neighborhood, pickup, delivery)
  on public.storepromo_stores to authenticated;
grant select (id, store_id, name, description, price_cents, stock, image_path, active)
  on public.storepromo_products to anon, authenticated;

create policy "Public reads approved stores"
  on public.storepromo_stores for select to anon, authenticated
  using (status = 'approved');

create policy "Owner reads own store"
  on public.storepromo_stores for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "Owner registers own pending store"
  on public.storepromo_stores for insert to authenticated
  with check (owner_id = (select auth.uid()) and status = 'pending');

create policy "Owner updates own store"
  on public.storepromo_stores for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Public reads active products from approved stores"
  on public.storepromo_products for select to anon, authenticated
  using (active and exists (
    select 1 from public.storepromo_stores
    where id = store_id and status = 'approved'
  ));

create function public.storepromo_my_store()
returns table (
  id uuid, slug text, name text, description text, neighborhood text,
  pickup boolean, delivery boolean, status text
)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.slug, s.name, s.description, s.neighborhood, s.pickup, s.delivery, s.status
  from public.storepromo_stores s
  where s.owner_id = (select auth.uid());
$$;

revoke execute on function public.storepromo_my_store() from public, anon;
grant execute on function public.storepromo_my_store() to authenticated;

grant insert (store_id, name, description, price_cents, stock, image_path),
  update (active)
  on public.storepromo_products to authenticated;

create policy "Owner reads own products"
  on public.storepromo_products for select to authenticated
  using (store_id in (select id from public.storepromo_my_store()));

create policy "Owner adds an unpublished product"
  on public.storepromo_products for insert to authenticated
  with check (not active and store_id in (select id from public.storepromo_my_store()));

create policy "Owner controls own product publication"
  on public.storepromo_products for update to authenticated
  using (store_id in (select id from public.storepromo_my_store()))
  with check (store_id in (select id from public.storepromo_my_store()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('storepromo-product-photos', 'storepromo-product-photos', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp']);

create policy "Owner uploads photos into own store folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'storepromo-product-photos' and
    split_part(name, '/', 1) in (select id::text from public.storepromo_my_store()));

create policy "Owner lists own store photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'storepromo-product-photos' and
    split_part(name, '/', 1) in (select id::text from public.storepromo_my_store()));

create policy "Owner removes unused photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'storepromo-product-photos' and
    split_part(name, '/', 1) in (select id::text from public.storepromo_my_store()) and
    not exists (select 1 from public.storepromo_products where image_path = storage.objects.name));

commit;
