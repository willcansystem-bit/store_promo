begin;

create table if not exists public.giro_notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null,
  enabled_since timestamptz not null default now(),
  seen_through timestamptz not null default now()
);
alter table public.giro_notification_preferences enable row level security;
revoke all on public.giro_notification_preferences from public, anon, authenticated;

create index if not exists giro_comments_notification_author_idx on public.comments(user_id, id);
create index if not exists giro_comments_notification_reply_idx on public.comments(parent_id, created_at)
  where parent_id is not null;
create index if not exists giro_occurrences_notification_sender_idx on public.giro_occurrences(submitted_by, reviewed_at);

create or replace function public.giro_set_notification_preference(p_enabled boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null or p_enabled is null then
    raise exception 'Autenticação necessária' using errcode = '42501';
  end if;
  insert into public.giro_notification_preferences (user_id, enabled)
  values (v_user, p_enabled)
  on conflict (user_id) do update set
    enabled = excluded.enabled,
    enabled_since = case when not giro_notification_preferences.enabled and excluded.enabled
      then now() else giro_notification_preferences.enabled_since end,
    seen_through = case when not giro_notification_preferences.enabled and excluded.enabled
      then now() else giro_notification_preferences.seen_through end;
  return p_enabled;
end;
$$;

create or replace function public.giro_notifications() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_preferences public.giro_notification_preferences;
begin
  if v_user is null then raise exception 'Autenticação necessária' using errcode = '42501'; end if;
  select * into v_preferences from public.giro_notification_preferences where user_id = v_user;
  if v_preferences.enabled is distinct from true then
    return jsonb_build_object('enabled', v_preferences.enabled, 'unread', 0, 'latest_at', null, 'items', '[]'::jsonb);
  end if;

  return (
    with events as (
      select 'post:' || p.id as id, case when p.is_urgent then 'urgent' else 'post' end as kind,
        p.title, c.name as detail, p.slug, p.published_at as at
      from public.posts p join public.channels c on c.id = p.channel_id
      where p.status = 'published' and not p.is_demo and c.status = 'active'
        and p.published_at >= v_preferences.enabled_since and p.published_at <= now()
        and (p.is_urgent or exists (
          select 1 from public.channel_follows f where f.user_id = v_user and f.channel_id = c.id
            and f.created_at <= p.published_at
        ))
      union all
      select 'reply:' || reply.id, 'reply', 'Responderam ao seu comentário', p.title, p.slug, reply.created_at
      from public.comments parent join public.comments reply on reply.parent_id = parent.id
      join public.posts p on p.id = reply.post_id
      where parent.user_id = v_user and reply.user_id <> v_user
        and reply.created_at >= v_preferences.enabled_since and reply.created_at <= now()
        and public.giro_comment_visible(reply.id)
      union all
      select 'decision:' || o.id, 'decision',
        case when o.status = 'published' then 'Sua ocorrência foi publicada' else 'Sua ocorrência foi avaliada' end,
        o.title, null::text, o.reviewed_at
      from public.giro_occurrences o where o.submitted_by = v_user and o.status in ('published', 'rejected')
        and o.reviewed_at >= v_preferences.enabled_since and o.reviewed_at <= now()
      union all
      select 'note:' || o.id, 'note', 'A equipe enviou uma nota sobre sua ocorrência', o.title, null::text, n.sent_at
      from public.giro_occurrence_notes n join public.giro_occurrences o on o.id = n.occurrence_id
      where o.submitted_by = v_user and n.sent_at >= v_preferences.enabled_since and n.sent_at <= now()
    ), latest as (
      select *, at > v_preferences.seen_through as unread
      from events order by at desc, id desc limit 40
    )
    select jsonb_build_object(
      'enabled', true,
      'unread', (select count(*) from events where at > v_preferences.seen_through),
      'latest_at', (select max(at) from events),
      'items', (select coalesce(jsonb_agg(to_jsonb(latest) order by at desc, id desc), '[]'::jsonb) from latest)
    )
  );
end;
$$;

create or replace function public.giro_mark_notifications_read(p_through timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_through is null then
    raise exception 'Autenticação necessária' using errcode = '42501';
  end if;
  update public.giro_notification_preferences set seen_through = greatest(seen_through, least(p_through, now()))
  where user_id = auth.uid() and enabled;
end;
$$;

revoke all on function public.giro_set_notification_preference(boolean), public.giro_notifications(),
  public.giro_mark_notifications_read(timestamptz) from public, anon, authenticated;
grant execute on function public.giro_set_notification_preference(boolean), public.giro_notifications(),
  public.giro_mark_notifications_read(timestamptz) to authenticated;

notify pgrst, 'reload schema';
commit;
