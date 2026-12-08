begin;

create table public.storepromo_buyer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  postal_code text not null check (postal_code ~ '^[0-9]{8}$'),
  street text not null check (char_length(btrim(street)) between 1 and 140),
  street_number text not null check (char_length(btrim(street_number)) between 1 and 20),
  address_complement text check (char_length(btrim(address_complement)) between 1 and 100),
  neighborhood text not null check (char_length(btrim(neighborhood)) between 1 and 100),
  city text not null check (char_length(btrim(city)) between 1 and 100),
  state text not null check (state in (
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT',
    'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO',
    'RR', 'SC', 'SP', 'SE', 'TO'
  ))
);

alter table public.storepromo_buyer_profiles enable row level security;

revoke all on public.storepromo_buyer_profiles from public, anon, authenticated, service_role;
grant select, insert on public.storepromo_buyer_profiles to authenticated;
grant update (full_name, postal_code, street, street_number, address_complement, neighborhood, city, state)
  on public.storepromo_buyer_profiles to authenticated;
grant select (user_id) on public.storepromo_buyer_profiles to service_role;

create policy storepromo_buyer_read_own_profile on public.storepromo_buyer_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy storepromo_buyer_insert_own_profile on public.storepromo_buyer_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy storepromo_buyer_update_own_profile on public.storepromo_buyer_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';

commit;
