begin;

alter table public.storepromo_stores
  add column avatar_path text,
  add constraint storepromo_store_avatar_path check (
    avatar_path is null
    or avatar_path ~ ('^' || id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$')
  );

grant select (avatar_path) on public.storepromo_stores to anon, authenticated;
grant update (avatar_path) on public.storepromo_stores to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('storepromo-store-avatars', 'storepromo-store-avatars', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp']);

create policy "Store owner uploads own profile photos"
  on storage.objects for insert to authenticated with check (
    bucket_id = 'storepromo-store-avatars'
    and exists (
      select 1 from public.storepromo_my_store() as store
      where storage.objects.name ~ ('^' || store.id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$')
    )
  );

create policy "Store owner lists own profile photos"
  on storage.objects for select to authenticated using (
    bucket_id = 'storepromo-store-avatars'
    and split_part(name, '/', 1) in (select id::text from public.storepromo_my_store())
  );

create policy "Store owner deletes unused profile photos"
  on storage.objects for delete to authenticated using (
    bucket_id = 'storepromo-store-avatars'
    and split_part(name, '/', 1) in (select id::text from public.storepromo_my_store())
    and not exists (select 1 from public.storepromo_stores where avatar_path = storage.objects.name)
  );

create function public.storepromo_validate_store_avatar()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'storepromo-store-avatars' and name = new.avatar_path
  ) then
    raise foreign_key_violation using message = 'A foto da loja precisa estar no armazenamento.';
  end if;
  return new;
end;
$$;

revoke execute on function public.storepromo_validate_store_avatar() from public, anon, authenticated;

create trigger storepromo_validate_store_avatar
  before update of avatar_path on public.storepromo_stores
  for each row when (new.avatar_path is not null and old.avatar_path is distinct from new.avatar_path)
  execute function public.storepromo_validate_store_avatar();

notify pgrst, 'reload schema';

commit;
