begin;

alter table public.storepromo_stores
  add column city text check (char_length(btrim(city)) between 1 and 100),
  add column state text check (state in (
    'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA',
    'PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'
  )),
  add column postal_code text check (postal_code ~ '^[0-9]{8}$'),
  add column street text check (char_length(btrim(street)) between 1 and 140),
  add column street_number text check (char_length(btrim(street_number)) between 1 and 20),
  add column address_complement text check (char_length(btrim(address_complement)) between 1 and 100),
  add column opening_hours text check (char_length(btrim(opening_hours)) between 1 and 200),
  add constraint storepromo_city_state_pair check ((city is null) = (state is null)),
  add constraint storepromo_complete_public_address check (
    (postal_code is null and street is null and street_number is null and address_complement is null)
    or (city is not null and postal_code is not null and street is not null and street_number is not null)
  );

grant select (city, state, postal_code, street, street_number, address_complement, opening_hours)
  on public.storepromo_stores to anon, authenticated;
grant insert (city, state, postal_code, street, street_number, address_complement, opening_hours),
  update (city, state, postal_code, street, street_number, address_complement, opening_hours)
  on public.storepromo_stores to authenticated;

create function public.storepromo_my_store_details()
returns table (
  id uuid, slug text, name text, description text, neighborhood text,
  pickup boolean, delivery boolean, status text, city text, state text,
  postal_code text, street text, street_number text, address_complement text, opening_hours text
)
language sql stable security invoker set search_path = ''
as $$
  select own.id, own.slug, own.name, own.description, own.neighborhood,
    own.pickup, own.delivery, own.status, s.city, s.state,
    s.postal_code, s.street, s.street_number, s.address_complement, s.opening_hours
  from public.storepromo_my_store() own
  join public.storepromo_stores s on s.id = own.id;
$$;

revoke execute on function public.storepromo_my_store_details() from public, anon;
grant execute on function public.storepromo_my_store_details() to authenticated;

notify pgrst, 'reload schema';

commit;
