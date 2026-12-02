begin;

create table if not exists public.giro_channel_reviewers (
  channel_id uuid not null references public.channels(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (channel_id, user_id)
);

create table if not exists public.giro_occurrences (
  id uuid primary key,
  channel_id uuid not null references public.channels(id),
  submitted_by uuid references auth.users(id) on delete set null,
  title text not null,
  body text not null,
  media_path text unique not null,
  status text not null default 'uploading' check (status in ('uploading', 'pending', 'published', 'rejected')),
  submitted_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  post_id uuid references public.posts(id) on delete set null
);

alter table public.giro_channel_reviewers enable row level security;
alter table public.giro_occurrences enable row level security;
revoke all on public.giro_channel_reviewers, public.giro_occurrences from public, anon, authenticated;
create index if not exists giro_channel_reviewers_user on public.giro_channel_reviewers(user_id);
create index if not exists giro_occurrences_pending on public.giro_occurrences(channel_id, submitted_at, id)
  where status = 'pending';
create index if not exists giro_posts_occurrence_media on public.posts(image_key)
  where status = 'published';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('giro-occurrences', 'giro-occurrences', false, 20971520,
  array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.giro_can_review(p_channel uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role(auth.uid(), 'admin') or exists (
    select 1 from public.giro_channel_reviewers
    where channel_id = p_channel and user_id = auth.uid()
  );
$$;

create or replace function public.giro_occurrence_can_upload(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.giro_occurrences
    where media_path = p_path and submitted_by = auth.uid() and status = 'uploading'
  );
$$;

create or replace function public.giro_occurrence_can_read_media(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.giro_occurrences o
    where o.media_path = p_path and (
      o.submitted_by = auth.uid()
      or (o.status <> 'uploading' and public.giro_can_review(o.channel_id))
    )
  );
$$;

drop policy if exists "Enviar mídia de ocorrência própria" on storage.objects;
create policy "Enviar mídia de ocorrência própria" on storage.objects for insert to authenticated
with check (bucket_id = 'giro-occurrences' and public.giro_occurrence_can_upload(name));

drop policy if exists "Ler mídia de ocorrências autorizadas" on storage.objects;
create policy "Ler mídia de ocorrências autorizadas" on storage.objects for select to authenticated
using (bucket_id = 'giro-occurrences' and public.giro_occurrence_can_read_media(name));

drop policy if exists "Ler mídia de notícias visíveis" on storage.objects;
create policy "Ler mídia de notícias visíveis" on storage.objects for select to anon, authenticated
using (
  bucket_id = 'giro-occurrences' and exists (
    select 1 from public.posts p where p.image_key = 'ocorrencia:' || storage.objects.name
      and p.status = 'published' and exists (
        select 1 from public.channels c where c.id = p.channel_id and c.status = 'active'
      )
  )
);

create or replace function public.giro_start_occurrence(
  p_id uuid, p_channel uuid, p_title text, p_body text, p_media_type text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_path text;
  v_ext text := case p_media_type
    when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp'
    when 'video/mp4' then 'mp4' when 'video/webm' then 'webm' end;
begin
  if v_user is null then raise exception 'Autenticação necessária' using errcode = '42501'; end if;
  if p_id is null or v_ext is null then raise exception 'Anexe uma foto ou um vídeo aceito.'; end if;
  if coalesce(char_length(btrim(p_title)), 0) not between 1 and 160
     or coalesce(char_length(btrim(p_body)), 0) not between 1 and 30000 then
    raise exception 'Preencha o título e o relato da ocorrência.';
  end if;
  perform 1 from public.channels where id = p_channel and status = 'active' for share;
  if not found then raise exception 'Selecione um canal ativo.'; end if;
  v_path := p_id::text || '.' || v_ext;
  insert into public.giro_occurrences(id, channel_id, submitted_by, title, body, media_path)
  values (p_id, p_channel, v_user, btrim(p_title), btrim(p_body), v_path)
  on conflict (id) do nothing;
  if not exists (
    select 1 from public.giro_occurrences where id = p_id and submitted_by = v_user
      and channel_id = p_channel and title = btrim(p_title) and body = btrim(p_body)
      and media_path = v_path
  ) then raise exception 'Envio inválido.' using errcode = '42501'; end if;
  return v_path;
end;
$$;

create or replace function public.giro_finish_occurrence(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_item public.giro_occurrences;
begin
  select * into v_item from public.giro_occurrences
  where id = p_id and submitted_by = auth.uid() for update;
  if not found then raise exception 'Ocorrência indisponível.' using errcode = '42501'; end if;
  if v_item.status <> 'uploading' then return true; end if;
  if not exists (
    select 1 from storage.objects where bucket_id = 'giro-occurrences' and name = v_item.media_path
  ) then raise exception 'Envie a foto ou o vídeo antes de concluir.'; end if;
  update public.giro_occurrences set status = 'pending', submitted_at = now() where id = p_id;
  return true;
end;
$$;

create or replace function public.giro_occurrence_summary() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'admin', public.has_role(auth.uid(), 'admin'),
    'can_review', public.has_role(auth.uid(), 'admin') or exists (
      select 1 from public.giro_channel_reviewers where user_id = auth.uid()
    ),
    'pending', (select count(*) from public.giro_occurrences
      where status = 'pending' and public.giro_can_review(channel_id))
  );
$$;

create or replace function public.giro_occurrence_queue(p_offset integer default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(item) order by submitted_at, id), '[]'::jsonb)
  from (
    select o.id, o.channel_id, c.name as channel_name, o.title, o.body, o.media_path, o.submitted_at
    from public.giro_occurrences o join public.channels c on c.id = o.channel_id
    where o.status = 'pending' and public.giro_can_review(o.channel_id)
    order by o.submitted_at, o.id limit 21 offset greatest(coalesce(p_offset, 0), 0)
  ) item;
$$;

create or replace function public.giro_occurrence_channels() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by sort_order, name), '[]'::jsonb)
  from public.channels where status = 'active' and public.giro_can_review(id);
$$;

create or replace function public.giro_review_occurrence(
  p_id uuid, p_publish boolean, p_channel uuid default null,
  p_title text default null, p_summary text default null, p_body text default null,
  p_tags text[] default null, p_urgent boolean default true
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_item public.giro_occurrences;
  v_tags text[];
  v_slug text;
begin
  select * into v_item from public.giro_occurrences where id = p_id for update;
  if not found or not public.giro_can_review(v_item.channel_id) or v_item.status = 'uploading' then
    raise exception 'Ocorrência indisponível.' using errcode = '42501';
  end if;
  if p_publish is null then raise exception 'Informe a decisão da revisão.'; end if;
  if v_item.status = 'published' and p_publish then
    return (select slug from public.posts where id = v_item.post_id);
  end if;
  if v_item.status = 'rejected' and not p_publish then return null; end if;
  if v_item.status <> 'pending' then raise exception 'A ocorrência já foi avaliada.'; end if;
  if p_publish then
    if not public.giro_can_review(p_channel) then
      raise exception 'Você não tem permissão para publicar nesse canal.' using errcode = '42501';
    end if;
    perform 1 from public.channels where id = p_channel and status = 'active' for share;
    if not found then raise exception 'Selecione um canal ativo.'; end if;
    if coalesce(char_length(btrim(p_title)), 0) not between 1 and 160
       or coalesce(char_length(btrim(p_summary)), 0) not between 1 and 320
       or coalesce(char_length(btrim(p_body)), 0) not between 1 and 30000 then
      raise exception 'Preencha o título, o resumo e a matéria.';
    end if;
    if coalesce(cardinality(p_tags), 0) not between 1 and 30 then
      raise exception 'Adicione de 1 a 30 tags.';
    end if;
    select array(
      select min(label) from (
        select lower(btrim(regexp_replace(btrim(tag), '^#+', ''))) as label from unnest(p_tags) tag
      ) tags where public.giro_topic_key(label) <> ''
      group by public.giro_topic_key(label) order by public.giro_topic_key(label)
    ) into v_tags;
    v_slug := coalesce(nullif(trim(both '-' from regexp_replace(
      left(public.giro_topic_key(p_title), 100), '[^a-z0-9]+', '-', 'g'
    )), ''), 'ocorrencia') || '-' || p_id::text;
    insert into public.posts (id, slug, channel_id, title, summary, body, tags, is_demo, is_urgent, image_key, image_alt)
    values (p_id, v_slug, p_channel, btrim(p_title), btrim(p_summary), btrim(p_body), v_tags, false,
      coalesce(p_urgent, true), 'ocorrencia:' || v_item.media_path, btrim(p_title));
  end if;
  update public.giro_occurrences
    set status = case when p_publish then 'published' else 'rejected' end,
        reviewed_by = auth.uid(), reviewed_at = now(),
        post_id = case when p_publish then p_id end
    where id = p_id;
  return v_slug;
end;
$$;

create or replace function public.giro_occurrence_reviewers(p_channel uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'name', p.display_name)
      order by p.username), '[]'::jsonb)
    from public.giro_channel_reviewers r join public.profiles p on p.id = r.user_id where r.channel_id = p_channel
  );
end;
$$;

create or replace function public.giro_set_occurrence_reviewer(
  p_channel uuid, p_username text default null, p_remove_user uuid default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  if p_remove_user is not null then
    delete from public.giro_channel_reviewers where channel_id = p_channel and user_id = p_remove_user;
    return;
  end if;
  select id into v_user from public.profiles where username = lower(btrim(p_username));
  if not found then raise exception 'Nome de usuário não encontrado.'; end if;
  insert into public.giro_channel_reviewers(channel_id, user_id) values (p_channel, v_user)
  on conflict do nothing;
end;
$$;

revoke all on function public.giro_can_review(uuid), public.giro_occurrence_can_upload(text),
  public.giro_occurrence_can_read_media(text), public.giro_start_occurrence(uuid, uuid, text, text, text),
  public.giro_finish_occurrence(uuid), public.giro_occurrence_summary(), public.giro_occurrence_queue(integer),
  public.giro_occurrence_channels(), public.giro_review_occurrence(uuid, boolean, uuid, text, text, text, text[], boolean),
  public.giro_occurrence_reviewers(uuid), public.giro_set_occurrence_reviewer(uuid, text, uuid)
from public, anon, authenticated;

grant execute on function public.giro_occurrence_can_upload(text),
  public.giro_occurrence_can_read_media(text), public.giro_start_occurrence(uuid, uuid, text, text, text),
  public.giro_finish_occurrence(uuid), public.giro_occurrence_summary(), public.giro_occurrence_queue(integer),
  public.giro_occurrence_channels(), public.giro_review_occurrence(uuid, boolean, uuid, text, text, text, text[], boolean),
  public.giro_occurrence_reviewers(uuid), public.giro_set_occurrence_reviewer(uuid, text, uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
