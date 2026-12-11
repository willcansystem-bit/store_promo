begin;

alter table public.storepromo_products add column video_path text check (
  video_path is null or (
    image_path is not null and video_path ~ (
      '^' || store_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](mp4|webm)$'
    )
  )
);
create unique index storepromo_product_video_path on public.storepromo_products(video_path)
  where video_path is not null;

grant select (video_path) on public.storepromo_products to anon, authenticated;
grant insert (video_path), update (image_path, video_path) on public.storepromo_products to authenticated;

update storage.buckets set file_size_limit = 524288 where id = 'storepromo-product-photos';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('storepromo-product-videos', 'storepromo-product-videos', false, 655360, array['video/mp4', 'video/webm']);

create policy storepromo_video_owner_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'storepromo-product-videos'
  and exists (select 1 from public.storepromo_my_store() s where storage.objects.name ~ (
    '^' || s.id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](mp4|webm)$'
  ))
);

create policy storepromo_video_owner_read on storage.objects for select to authenticated using (
  bucket_id = 'storepromo-product-videos'
  and split_part(name, '/', 1) in (select id::text from public.storepromo_my_store())
);

create policy storepromo_video_published_read on storage.objects for select to anon, authenticated using (
  bucket_id = 'storepromo-product-videos' and exists (
    select 1 from public.storepromo_products p join public.storepromo_stores s on s.id = p.store_id
    where p.video_path = storage.objects.name and p.active and s.status = 'approved'
  )
);

create policy storepromo_video_owner_remove_unused on storage.objects for delete to authenticated using (
  bucket_id = 'storepromo-product-videos'
  and split_part(name, '/', 1) in (select id::text from public.storepromo_my_store())
  and not exists (select 1 from public.storepromo_products where video_path = storage.objects.name)
);

create function public.storepromo_check_product_video()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.video_path is not null and not exists (
    select 1 from storage.objects
    where bucket_id = 'storepromo-product-videos' and name = new.video_path
  ) then
    raise foreign_key_violation using message = 'O vídeo do produto não foi encontrado.';
  end if;
  return new;
end;
$$;
revoke all on function public.storepromo_check_product_video() from public;

create trigger storepromo_check_product_video
  before insert or update of video_path on public.storepromo_products
  for each row execute function public.storepromo_check_product_video();

notify pgrst, 'reload schema';
commit;
