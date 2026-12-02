begin;

create table if not exists public.giro_occurrence_reads (
  reviewer_id uuid not null references auth.users(id) on delete cascade,
  occurrence_id uuid not null references public.giro_occurrences(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (reviewer_id, occurrence_id)
);

alter table public.giro_occurrence_reads enable row level security;
revoke all on public.giro_occurrence_reads from public, anon, authenticated;
create index if not exists giro_occurrence_reads_occurrence
  on public.giro_occurrence_reads(occurrence_id);

create or replace function public.giro_occurrence_summary() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'admin', public.has_role(auth.uid(), 'admin'),
    'can_review', public.has_role(auth.uid(), 'admin') or exists (
      select 1 from public.giro_channel_reviewers where user_id = auth.uid()
    ),
    'pending', stats.pending,
    'unread', stats.unread
  )
  from (
    select count(*) as pending, count(*) filter (where receipt.occurrence_id is null) as unread
    from public.giro_occurrences o
    left join public.giro_occurrence_reads receipt
      on receipt.occurrence_id = o.id and receipt.reviewer_id = auth.uid()
    where o.status = 'pending' and public.giro_can_review(o.channel_id)
  ) stats;
$$;

create or replace function public.giro_occurrence_queue(p_offset integer default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(item) order by submitted_at, id), '[]'::jsonb)
  from (
    select o.id, o.channel_id, c.name as channel_name, o.title, o.body, o.media_path, o.submitted_at,
      receipt.occurrence_id is null as unread
    from public.giro_occurrences o join public.channels c on c.id = o.channel_id
    left join public.giro_occurrence_reads receipt
      on receipt.occurrence_id = o.id and receipt.reviewer_id = auth.uid()
    where o.status = 'pending' and public.giro_can_review(o.channel_id)
    order by o.submitted_at, o.id limit 21 offset greatest(coalesce(p_offset, 0), 0)
  ) item;
$$;

create or replace function public.giro_mark_occurrence_read(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null or not exists (
    select 1 from public.giro_occurrences o
    where o.id = p_id and o.status <> 'uploading' and public.giro_can_review(o.channel_id)
  ) then
    raise exception 'Ocorrência indisponível.' using errcode = '42501';
  end if;
  insert into public.giro_occurrence_reads (reviewer_id, occurrence_id) values (v_user, p_id)
  on conflict (reviewer_id, occurrence_id) do nothing;
end;
$$;

revoke all on function public.giro_mark_occurrence_read(uuid) from public, anon, authenticated;
grant execute on function public.giro_mark_occurrence_read(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
