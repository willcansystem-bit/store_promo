begin;

create table if not exists public.giro_occurrence_notes (
  occurrence_id uuid primary key references public.giro_occurrences(id) on delete cascade,
  reviewer_id uuid references auth.users(id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  sent_at timestamptz not null default now()
);

alter table public.giro_occurrence_notes enable row level security;
revoke all on public.giro_occurrence_notes from public, anon, authenticated;

create or replace function public.giro_occurrence_summary() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'admin', public.has_role(auth.uid(), 'admin'),
    'can_review', public.has_role(auth.uid(), 'admin') or exists (
      select 1 from public.giro_channel_reviewers where user_id = auth.uid()
    ),
    'pending', stats.pending,
    'unread', stats.unread,
    'feedback', true
  )
  from (
    select count(*) as pending, count(*) filter (where receipt.occurrence_id is null) as unread
    from public.giro_occurrences o
    left join public.giro_occurrence_reads receipt
      on receipt.occurrence_id = o.id and receipt.reviewer_id = auth.uid()
    where o.status = 'pending' and public.giro_can_review(o.channel_id)
  ) stats;
$$;

create or replace function public.giro_occurrence_review_list(
  p_offset integer default 0, p_reviewed boolean default false
) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(item) order by case when p_reviewed then activity_at end desc,
    case when not coalesce(p_reviewed, false) then activity_at end, id), '[]'::jsonb)
  from (
    select o.id, o.channel_id, c.name as channel_name, o.title, o.body, o.media_path, o.submitted_at,
      coalesce(o.reviewed_at, o.submitted_at) as activity_at, o.status,
      p.display_name as sender_name, p.username as sender_username, o.submitted_by is not null as has_sender,
      n.body as note, receipt.occurrence_id is null and o.status = 'pending' as unread
    from public.giro_occurrences o join public.channels c on c.id = o.channel_id
    left join public.profiles p on p.id = o.submitted_by
    left join public.giro_occurrence_notes n on n.occurrence_id = o.id
    left join public.giro_occurrence_reads receipt
      on receipt.occurrence_id = o.id and receipt.reviewer_id = auth.uid()
    where public.giro_can_review(o.channel_id)
      and (case when p_reviewed then o.status in ('published', 'rejected') else o.status = 'pending' end)
    order by case when p_reviewed then o.reviewed_at end desc,
      case when not coalesce(p_reviewed, false) then o.submitted_at end, o.id
    limit 21 offset greatest(coalesce(p_offset, 0), 0)
  ) item;
$$;

create or replace function public.giro_my_occurrences(p_offset integer default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(item) order by submitted_at desc, id desc), '[]'::jsonb)
  from (
    select o.id, o.title, c.name as channel_name, o.status, o.submitted_at,
      n.body as note, n.sent_at as note_sent_at
    from public.giro_occurrences o join public.channels c on c.id = o.channel_id
    left join public.giro_occurrence_notes n on n.occurrence_id = o.id
    where o.submitted_by = auth.uid() and o.status <> 'uploading'
    order by o.submitted_at desc, o.id desc limit 21 offset greatest(coalesce(p_offset, 0), 0)
  ) item;
$$;

create or replace function public.giro_send_occurrence_note(p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_body text := btrim(p_body);
begin
  if v_user is null or not exists (
    select 1 from public.giro_occurrences o where o.id = p_id and o.status <> 'uploading'
    and o.submitted_by is not null and public.giro_can_review(o.channel_id)
  ) then raise exception 'Ocorrência indisponível para resposta.' using errcode = '42501'; end if;
  if coalesce(char_length(v_body), 0) not between 1 and 1000 then
    raise exception 'Escreva uma nota de até 1.000 caracteres.';
  end if;

  insert into public.giro_occurrence_notes(occurrence_id, reviewer_id, body)
  values (p_id, v_user, v_body) on conflict (occurrence_id) do nothing;
  if not exists (
    select 1 from public.giro_occurrence_notes n where n.occurrence_id = p_id
      and n.reviewer_id = v_user and n.body = v_body
  ) then raise exception 'Esta ocorrência já recebeu uma nota.'; end if;
end;
$$;

revoke all on function public.giro_occurrence_review_list(integer, boolean),
  public.giro_my_occurrences(integer), public.giro_send_occurrence_note(uuid, text)
  from public, anon, authenticated;
grant execute on function public.giro_occurrence_review_list(integer, boolean),
  public.giro_my_occurrences(integer), public.giro_send_occurrence_note(uuid, text)
  to authenticated;

notify pgrst, 'reload schema';
commit;
