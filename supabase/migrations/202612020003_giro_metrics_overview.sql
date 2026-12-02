begin;

create index if not exists giro_daily_activity_day_idx on public.daily_activity(day, user_id);
create index if not exists giro_occurrences_submitted_metrics_idx on public.giro_occurrences(submitted_at)
  where submitted_at is not null;
create index if not exists giro_occurrences_reviewed_metrics_idx on public.giro_occurrences(reviewed_at)
  where reviewed_at is not null;

create or replace function public.giro_metrics_overview(p_from date, p_to date, p_channel uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_prev date;
  v_start timestamptz;
  v_end timestamptz;
  v_grain text;
  v_step interval;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_from > p_to then
    raise exception 'Período inválido';
  end if;
  v_prev := p_from - (p_to - p_from + 1);
  v_start := p_from::timestamp at time zone 'UTC';
  v_end := (p_to + 1)::timestamp at time zone 'UTC';
  v_grain := case when p_to - p_from < 45 then 'day' when p_to - p_from < 180 then 'week' else 'month' end;
  v_step := ('1 ' || v_grain)::interval;

  return (
    with activity as (
      select a.user_id, a.day
      from public.daily_activity a
      where a.day between v_prev and p_to
        and (p_channel is null or exists (
          select 1 from public.channel_follows f where f.channel_id = p_channel and f.user_id = a.user_id
        ))
    ), activity_by_user as (
      select user_id, count(*) filter (where day >= p_from) as days,
        bool_or(day < p_from) as in_previous
      from activity group by user_id
    ), activity_trend as (
      select date_trunc(v_grain, day::timestamp)::date as bucket, count(distinct user_id) as active
      from activity where day >= p_from group by 1
    ), signup_trend as (
      select date_trunc(v_grain, created_at at time zone 'UTC')::date as bucket, count(*) as signups
      from auth.users where p_channel is null and created_at >= v_start and created_at < v_end group by 1
    ), activity_history as (
      select min(day) as since from public.daily_activity
    ), trend as (
      select points.bucket::date as day,
        case when history.since is not null and
                   least(p_to, (points.bucket + v_step)::date - 1) >= history.since
             then coalesce(a.active, 0) end as active,
        case when p_channel is null then coalesce(s.signups, 0) end as signups
      from generate_series(date_trunc(v_grain, p_from::timestamp),
                           date_trunc(v_grain, p_to::timestamp), v_step) as points(bucket)
      cross join activity_history history
      left join activity_trend a on a.bucket = points.bucket::date
      left join signup_trend s on s.bucket = points.bucket::date
    ), editorial_posts as (
      select p.id, p.title, p.published_at from public.posts p
      join public.channels c on c.id = p.channel_id
      where p.status = 'published' and not p.is_demo and c.status = 'active'
        and (p_channel is null or p.channel_id = p_channel)
    ), engagement as (
      select post_id, count(*) filter (where kind = 'like') as likes,
        count(*) filter (where kind = 'comment') as comments,
        count(*) filter (where kind = 'save') as saves
      from (
        select l.post_id, 'like' as kind from public.post_likes l join editorial_posts p on p.id = l.post_id
        where l.created_at >= v_start and l.created_at < v_end
        union all
        select c.post_id, 'comment' from public.comments c join editorial_posts p on p.id = c.post_id
        where c.created_at >= v_start and c.created_at < v_end and public.giro_comment_visible(c.id)
        union all
        select s.post_id, 'save' from public.saved_posts s join editorial_posts p on p.id = s.post_id
        where s.created_at >= v_start and s.created_at < v_end
      ) events group by post_id
    ), interaction_counts as (
      select coalesce(sum(likes), 0) as likes, coalesce(sum(comments), 0) as comments,
        coalesce(sum(saves), 0) as saves from engagement
    ), ranked_posts as (
      select p.id, p.title, e.likes, e.comments, e.saves,
        row_number() over (order by e.likes desc, p.id) as likes_rank,
        row_number() over (order by e.comments desc, p.id) as comments_rank,
        row_number() over (order by e.saves desc, p.id) as saves_rank
      from engagement e join editorial_posts p on p.id = e.post_id
    ), occurrence_counts as (
      select
        count(*) filter (where o.submitted_at >= v_start and o.submitted_at < v_end) as received,
        count(*) filter (where o.reviewed_at >= v_start and o.reviewed_at < v_end) as reviewed,
        count(*) filter (where o.status = 'pending') as pending,
        count(*) filter (where o.status = 'pending' and o.submitted_at < now() - interval '24 hours') as overdue,
        round((percentile_cont(0.5) within group (
          order by extract(epoch from (o.reviewed_at - o.submitted_at)) / 3600
        ) filter (where o.reviewed_at >= v_start and o.reviewed_at < v_end))::numeric, 1) as median_hours
      from public.giro_occurrences o where o.submitted_at is not null
        and (p_channel is null or o.channel_id = p_channel)
        and (o.status = 'pending' or (o.submitted_at >= v_start and o.submitted_at < v_end)
             or (o.reviewed_at >= v_start and o.reviewed_at < v_end))
    )
    select jsonb_build_object(
      'grain', v_grain,
      'activity_since', (select since from activity_history),
      'active', (select count(*) from activity_by_user where days > 0),
      'returning', (select count(*) from activity_by_user where days > 1),
      'previous_active', (
        select case when since <= v_prev then
          (select count(*) from activity_by_user where in_previous) end from activity_history
      ),
      'published', (select count(*) from editorial_posts where published_at >= v_start and published_at < v_end),
      'trend', (select coalesce(jsonb_agg(to_jsonb(trend) order by day), '[]'::jsonb) from trend),
      'interactions', (select to_jsonb(interaction_counts) from interaction_counts),
      'posts', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'title', title, 'likes', likes, 'comments', comments, 'saves', saves
        ) order by id), '[]'::jsonb)
        from ranked_posts where likes_rank <= 20 or comments_rank <= 20 or saves_rank <= 20
      ),
      'occurrences', (select to_jsonb(occurrence_counts) from occurrence_counts)
    )
  );
end;
$$;

revoke all on function public.giro_metrics_overview(date, date, uuid) from public, anon, authenticated;
grant execute on function public.giro_metrics_overview(date, date, uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
