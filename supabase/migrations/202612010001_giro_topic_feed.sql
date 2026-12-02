begin;

create or replace function public.giro_topic_key(p_tag text) returns text
language sql immutable strict set search_path = '' as $$
  select lower(translate(
    btrim(regexp_replace(regexp_replace(btrim(p_tag), '^#+', ''), '[[:space:]]+', ' ', 'g')),
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
    'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn'
  ));
$$;

create or replace function public.giro_validate_post_tags() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'published' then
    if cardinality(new.tags) not between 1 and 30
       or exists (select 1 from unnest(new.tags) tag
                  where tag is null or public.giro_topic_key(tag) = '' or char_length(tag) > 48) then
      raise exception 'Informe de 1 a 30 tags válidas, com até 48 caracteres cada.';
    end if;
  end if;
  return new;
end;
$$;

-- Updates to counters and other fields can still reach older posts.
create or replace trigger giro_validate_post_tags
before insert or update of tags, status on public.posts
for each row execute function public.giro_validate_post_tags();

create or replace function public.giro_topic_tags() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(label order by topic), '[]'::jsonb)
  from (
    select public.giro_topic_key(tag) as topic, min(tag) as label
    from public.posts post
    join public.channels channel on channel.id = post.channel_id
    cross join lateral unnest(post.tags) tag
    where post.status = 'published' and channel.status = 'active'
      and public.giro_topic_key(tag) <> '' and char_length(tag) <= 48
    group by 1
  ) topics;
$$;

create or replace function public.giro_personal_feed(
  p_limit integer default 8,
  p_matches integer default null,
  p_published_at timestamptz default null,
  p_id uuid default null
) returns jsonb language sql stable set search_path = '' as $$
  with interests as (
    select distinct public.giro_topic_key(interest) as topic
    from public.profiles profile
    cross join lateral unnest(profile.interests) interest
    where profile.id = auth.uid() and public.giro_topic_key(interest) <> ''
  ), eligible as (
    select post.id, post.slug, post.channel_id, post.title, post.summary, post.image_key,
      post.image_alt, post.is_urgent, post.is_demo, post.published_at, post.city, post.state,
      post.tags, post.likes_count, post.comments_count,
      jsonb_build_object('id', channel.id, 'slug', channel.slug, 'name', channel.name,
                         'color', channel.color) as channel,
      relevance.match_count, max(post.published_at) over () as latest_at
    from public.posts post
    join public.channels channel on channel.id = post.channel_id
    cross join lateral (
      select count(distinct interest.topic)::integer as match_count
      from unnest(post.tags) tag
      join interests interest on interest.topic = public.giro_topic_key(tag)
    ) relevance
    where post.status = 'published' and channel.status = 'active'
      and (relevance.match_count > 0 or exists (
        select 1 from public.channel_follows follow
        where follow.user_id = auth.uid() and follow.channel_id = post.channel_id
      ))
  )
  select coalesce(jsonb_agg(to_jsonb(page) order by match_count desc, published_at desc, id desc), '[]'::jsonb)
  from (
    select * from eligible
    where p_matches is null or (match_count, published_at, id) < (p_matches, p_published_at, p_id)
    order by match_count desc, published_at desc, id desc
    limit greatest(1, least(coalesce(p_limit, 8), 30))
  ) page;
$$;

create or replace function public.giro_publish_post(
  p_id uuid, p_channel uuid, p_title text, p_summary text, p_body text, p_tags text[]
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_tags text[];
  v_slug text;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Apenas administradores podem publicar notícias.' using errcode = '42501';
  end if;

  -- A repeated request with the same ID returns the original publication.
  select slug into v_slug from public.posts where id = p_id;
  if found then return v_slug; end if;

  perform 1 from public.channels where id = p_channel and status = 'active' for share;
  if p_id is null or not found then raise exception 'Selecione um canal ativo.'; end if;
  if coalesce(char_length(btrim(p_title)), 0) not between 1 and 160
     or coalesce(char_length(btrim(p_summary)), 0) not between 1 and 320
     or coalesce(char_length(btrim(p_body)), 0) not between 1 and 30000 then
    raise exception 'Preencha o título, o resumo e o texto da notícia.';
  end if;

  if coalesce(cardinality(p_tags), 0) > 30 then raise exception 'Use até 30 tags.'; end if;
  select array(
    select min(label) from (
      select lower(btrim(regexp_replace(regexp_replace(btrim(tag), '^#+', ''), '[[:space:]]+', ' ', 'g'))) as label
      from unnest(p_tags) tag
    ) tags
    where public.giro_topic_key(label) <> ''
    group by public.giro_topic_key(label)
    order by public.giro_topic_key(label)
  ) into v_tags;
  v_slug := coalesce(nullif(trim(both '-' from regexp_replace(
    left(public.giro_topic_key(p_title), 100), '[^a-z0-9]+', '-', 'g'
  )), ''), 'noticia') || '-' || p_id::text;
  insert into public.posts (id, slug, channel_id, title, summary, body, tags, is_demo)
  values (p_id, v_slug, p_channel, btrim(p_title), btrim(p_summary), btrim(p_body), v_tags, false)
  on conflict (id) do nothing;
  select slug into v_slug from public.posts where id = p_id;
  return v_slug;
end;
$$;

revoke all on function public.giro_topic_tags(), public.giro_personal_feed(integer, integer, timestamptz, uuid),
  public.giro_publish_post(uuid, uuid, text, text, text, text[]) from public, anon, authenticated;
grant execute on function public.giro_topic_tags(), public.giro_personal_feed(integer, integer, timestamptz, uuid),
  public.giro_publish_post(uuid, uuid, text, text, text, text[]) to authenticated;

notify pgrst, 'reload schema';
commit;
