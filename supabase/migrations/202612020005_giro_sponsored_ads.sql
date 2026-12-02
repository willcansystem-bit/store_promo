begin;

create table if not exists public.giro_ads (
  id uuid primary key,
  sponsor text not null check (char_length(btrim(sponsor)) between 1 and 100),
  media_path text not null unique,
  duration_seconds integer not null check (duration_seconds in (30, 60, 90)),
  daily_limit integer not null check (daily_limit > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  state text not null default 'draft' check (state in ('draft', 'enabled', 'paused')),
  created_at timestamptz not null default now()
);
alter table public.giro_ads enable row level security;
revoke all on public.giro_ads from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('giro-ads', 'giro-ads', false, 52428800, array['video/mp4', 'video/webm'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.giro_ad_media_access(p_path text, p_upload boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.giro_ads ad where ad.media_path = p_path and (
      (public.has_role(auth.uid(), 'admin') and (not p_upload or ad.state = 'draft'))
      or (not p_upload and ad.state = 'enabled' and now() >= ad.starts_at and now() < ad.ends_at)
    )
  );
$$;
revoke all on function public.giro_ad_media_access(text, boolean) from public, anon, authenticated;
grant execute on function public.giro_ad_media_access(text, boolean) to anon, authenticated;

drop policy if exists "Enviar vídeo de patrocinador" on storage.objects;
create policy "Enviar vídeo de patrocinador" on storage.objects for insert to authenticated
with check (bucket_id = 'giro-ads' and public.giro_ad_media_access(name, true));

drop policy if exists "Reenviar vídeo de campanha em rascunho" on storage.objects;
create policy "Reenviar vídeo de campanha em rascunho" on storage.objects for update to authenticated
using (bucket_id = 'giro-ads' and public.giro_ad_media_access(name, true))
with check (bucket_id = 'giro-ads' and public.giro_ad_media_access(name, true));

drop policy if exists "Ler vídeos de patrocinadores disponíveis" on storage.objects;
create policy "Ler vídeos de patrocinadores disponíveis" on storage.objects for select to anon, authenticated
using (bucket_id = 'giro-ads' and public.giro_ad_media_access(name, false));

create or replace function public.giro_ad_save(
  p_id uuid, p_sponsor text, p_duration integer, p_limit integer,
  p_starts timestamptz, p_ends timestamptz, p_media_type text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_path text;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  if p_id is null or coalesce(char_length(btrim(p_sponsor)), 0) not between 1 and 100
    or p_duration is null or p_duration not in (30,60,90)
    or coalesce(p_limit,0) < 1 or p_starts is null or p_ends is null or p_ends <= p_starts then
    raise exception 'Confira patrocinador, duração, limite e período.';
  end if;

  if p_media_type is not null then
    if p_media_type not in ('video/mp4', 'video/webm') then raise exception 'Envie um vídeo MP4 ou WebM.'; end if;
    v_path := p_id::text || case when p_media_type = 'video/mp4' then '.mp4' else '.webm' end;
    insert into public.giro_ads(id, sponsor, media_path, duration_seconds, daily_limit, starts_at, ends_at)
    values (p_id, btrim(p_sponsor), v_path, p_duration, p_limit, p_starts, p_ends)
    on conflict (id) do update
      set sponsor = excluded.sponsor, duration_seconds = excluded.duration_seconds,
        daily_limit = excluded.daily_limit, starts_at = excluded.starts_at, ends_at = excluded.ends_at
      where giro_ads.state = 'draft' and giro_ads.media_path = excluded.media_path;
    if not exists (select 1 from public.giro_ads where id = p_id and media_path = v_path
      and sponsor = btrim(p_sponsor) and duration_seconds = p_duration and daily_limit = p_limit
      and starts_at = p_starts and ends_at = p_ends)
    then raise exception 'O cadastro já foi alterado.'; end if;
  else
    update public.giro_ads set sponsor = btrim(p_sponsor), daily_limit = p_limit,
      starts_at = p_starts, ends_at = p_ends
    where id = p_id and duration_seconds = p_duration returning media_path into v_path;
    if not found then raise exception 'Anúncio indisponível.'; end if;
  end if;
  return (select jsonb_build_object('path', media_path, 'state', state)
    from public.giro_ads where id = p_id);
end;
$$;

create or replace function public.giro_ad_enable(p_id uuid, p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ad public.giro_ads;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  select * into v_ad from public.giro_ads where id = p_id for update;
  if not found or p_enabled is null then raise exception 'Anúncio indisponível.'; end if;
  if p_enabled and not exists (
    select 1 from storage.objects where bucket_id = 'giro-ads' and name = v_ad.media_path
  ) then raise exception 'Envie o vídeo antes de ativar o anúncio.'; end if;
  update public.giro_ads set state = case when p_enabled then 'enabled' else 'paused' end where id = p_id;
end;
$$;

create or replace function public.giro_admin_ads(p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(ad) order by created_at desc, id), '[]'::jsonb)
    from (select * from public.giro_ads order by created_at desc, id
      limit 21 offset greatest(coalesce(p_offset, 0), 0)) ad);
end;
$$;

create or replace function public.giro_active_ads() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'day', (now() at time zone 'America/Sao_Paulo')::date,
    'ads', coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'sponsor', sponsor, 'media_path', media_path,
      'duration_seconds', duration_seconds, 'daily_limit', daily_limit,
      'remaining_seconds', greatest(0, extract(epoch from (ends_at - now())))
    ) order by starts_at, id), '[]'::jsonb)
  )
  from public.giro_ads
  where state = 'enabled' and now() >= starts_at and now() < ends_at;
$$;

revoke all on function public.giro_ad_save(uuid, text, integer, integer, timestamptz, timestamptz, text),
  public.giro_ad_enable(uuid, boolean), public.giro_admin_ads(integer), public.giro_active_ads()
  from public, anon, authenticated;
grant execute on function public.giro_ad_save(uuid, text, integer, integer, timestamptz, timestamptz, text),
  public.giro_ad_enable(uuid, boolean), public.giro_admin_ads(integer) to authenticated;
grant execute on function public.giro_active_ads() to anon, authenticated;

notify pgrst, 'reload schema';
commit;
