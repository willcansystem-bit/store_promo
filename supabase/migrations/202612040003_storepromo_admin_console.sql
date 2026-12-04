begin;

alter table public.storepromo_admins
  add column role text not null default 'owner'
  check (role in ('owner', 'operations', 'analyst'));

create table public.storepromo_platform_settings (
  singleton boolean primary key default true check (singleton),
  default_commission_bps integer not null default 0 check (default_commission_bps between 0 and 10000),
  revision integer not null default 1 check (revision > 0)
);
insert into public.storepromo_platform_settings default values;

create table public.storepromo_store_settings (
  store_id uuid primary key references public.storepromo_stores(id) on delete cascade,
  commission_bps integer check (commission_bps between 0 and 10000),
  internal_note text not null default '' check (char_length(internal_note) <= 500),
  revision integer not null default 1 check (revision > 0)
);

create table public.storepromo_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  subject_id uuid,
  details jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.storepromo_platform_settings enable row level security;
alter table public.storepromo_store_settings enable row level security;
alter table public.storepromo_admin_audit enable row level security;
revoke all on public.storepromo_platform_settings, public.storepromo_store_settings,
  public.storepromo_admin_audit from public, anon, authenticated;

create function public.storepromo_admin_role()
returns text
language sql stable security definer set search_path = ''
as $$
  select a.role from public.storepromo_admins a where a.user_id = (select auth.uid());
$$;

create function public.storepromo_admin_can(p_permission text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(case public.storepromo_admin_role()
    when 'owner' then p_permission in ('stores', 'metrics', 'team', 'settings')
    when 'operations' then p_permission = 'stores'
    when 'analyst' then p_permission = 'metrics'
    else false
  end, false);
$$;

create or replace function public.storepromo_admin_stores()
returns table (id uuid, slug text, name text, description text, neighborhood text, status text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.storepromo_admin_can('stores') then
    raise exception 'Permissão de gestão de lojas necessária.' using errcode = '42501';
  end if;
  return query
  select s.id, s.slug, s.name, s.description, s.neighborhood, s.status
  from public.storepromo_stores s;
end;
$$;

create or replace function public.storepromo_review_store(
  p_store_id uuid, p_expected_status text, p_new_status text
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.storepromo_admin_can('stores') then
    raise exception 'Permissão de gestão de lojas necessária.' using errcode = '42501';
  end if;
  if not coalesce(
    (p_expected_status in ('pending', 'suspended') and p_new_status = 'approved') or
    (p_expected_status = 'approved' and p_new_status = 'suspended'),
    false
  ) then
    raise exception 'Transição de status inválida.' using errcode = '22023';
  end if;

  update public.storepromo_stores s set status = p_new_status
  where s.id = p_store_id and s.status = p_expected_status;
  if not found then
    raise exception 'A situação da loja mudou. Atualize a lista.' using errcode = '40001';
  end if;

  insert into public.storepromo_store_reviews (store_id, admin_id, previous_status, new_status)
  values (p_store_id, auth.uid(), p_expected_status, p_new_status);
end;
$$;

create function public.storepromo_admin_metrics()
returns table (
  total_stores bigint,
  pending_stores bigint,
  approved_stores bigint,
  suspended_stores bigint,
  stores_without_products bigint,
  published_products bigint,
  out_of_stock_products bigint,
  oldest_pending_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.storepromo_admin_can('metrics') then
    raise exception 'Permissão de métricas necessária.' using errcode = '42501';
  end if;
  return query
  with stock as (
    select p.store_id, count(*) as published, count(*) filter (where p.stock = 0) as out_of_stock
    from public.storepromo_products p
    join public.storepromo_stores s on s.id = p.store_id and s.status = 'approved'
    where p.active
    group by p.store_id
  )
  select count(*),
    count(*) filter (where s.status = 'pending'),
    count(*) filter (where s.status = 'approved'),
    count(*) filter (where s.status = 'suspended'),
    count(*) filter (where s.status = 'approved' and stock.store_id is null),
    coalesce(sum(stock.published), 0)::bigint,
    coalesce(sum(stock.out_of_stock), 0)::bigint,
    min(s.created_at) filter (where s.status = 'pending')
  from public.storepromo_stores s left join stock on stock.store_id = s.id;
end;
$$;

create function public.storepromo_admin_platform_settings()
returns table (default_commission_bps integer, revision integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.storepromo_admin_can('settings') then
    raise exception 'Permissão de configurações necessária.' using errcode = '42501';
  end if;
  return query
  select p.default_commission_bps, p.revision from public.storepromo_platform_settings p;
end;
$$;

create function public.storepromo_admin_update_platform(p_commission_bps integer, p_revision integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  previous_bps integer;
begin
  if not public.storepromo_admin_can('settings') then
    raise exception 'Permissão de configurações necessária.' using errcode = '42501';
  end if;
  select p.default_commission_bps into previous_bps
  from public.storepromo_platform_settings p
  where p.revision = p_revision for update;

  if not found then
    raise exception 'A configuração mudou. Atualize a página.' using errcode = '40001';
  end if;
  if previous_bps is not distinct from p_commission_bps then return; end if;

  update public.storepromo_platform_settings p
  set default_commission_bps = p_commission_bps, revision = p.revision + 1
  where p.singleton;

  insert into public.storepromo_admin_audit (actor_id, action, details)
  values (auth.uid(), 'platform_settings', jsonb_build_object(
    'previous_bps', previous_bps, 'commission_bps', p_commission_bps
  ));
end;
$$;

create function public.storepromo_admin_store_settings(p_store_id uuid)
returns table (
  commission_bps integer,
  internal_note text,
  revision integer,
  default_commission_bps integer
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.storepromo_admin_can('settings') then
    raise exception 'Permissão de configurações necessária.' using errcode = '42501';
  end if;
  return query
  select cfg.commission_bps, coalesce(cfg.internal_note, ''), coalesce(cfg.revision, 0),
    p.default_commission_bps
  from public.storepromo_stores s
  cross join public.storepromo_platform_settings p
  left join public.storepromo_store_settings cfg on cfg.store_id = s.id
  where s.id = p_store_id;
end;
$$;

create function public.storepromo_admin_update_store(
  p_store_id uuid, p_commission_bps integer, p_internal_note text, p_revision integer
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  previous public.storepromo_store_settings%rowtype;
  note text := btrim(coalesce(p_internal_note, ''));
begin
  if not public.storepromo_admin_can('settings') then
    raise exception 'Permissão de configurações necessária.' using errcode = '42501';
  end if;

  -- Lock the store even before its first settings row exists.
  perform 1 from public.storepromo_stores where id = p_store_id for update;
  if not found then
    raise exception 'Loja não encontrada.' using errcode = 'P0002';
  end if;
  select cfg.* into previous from public.storepromo_store_settings cfg
  where cfg.store_id = p_store_id;
  if p_revision is distinct from coalesce(previous.revision, 0) then
    raise exception 'A configuração mudou. Atualize a página.' using errcode = '40001';
  end if;
  if previous.commission_bps is not distinct from p_commission_bps
    and coalesce(previous.internal_note, '') = note then return; end if;

  insert into public.storepromo_store_settings (store_id, commission_bps, internal_note)
  values (p_store_id, p_commission_bps, note)
  on conflict (store_id) do update set
    commission_bps = excluded.commission_bps,
    internal_note = excluded.internal_note,
    revision = public.storepromo_store_settings.revision + 1;

  insert into public.storepromo_admin_audit (actor_id, action, subject_id, details)
  values (auth.uid(), 'store_settings', p_store_id, jsonb_build_object(
    'previous_bps', previous.commission_bps, 'commission_bps', p_commission_bps,
    'note_changed', coalesce(previous.internal_note, '') <> note
  ));
end;
$$;

create function public.storepromo_admin_team()
returns table (user_id uuid, email text, role text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.storepromo_admin_can('team') then
    raise exception 'Permissão de gestão da equipe necessária.' using errcode = '42501';
  end if;
  return query
  select a.user_id, u.email::text, a.role
  from public.storepromo_admins a join auth.users u on u.id = a.user_id
  order by u.email, a.user_id;
end;
$$;

create function public.storepromo_admin_set_role(p_email text, p_role text, p_expected_role text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  target_id uuid;
  old_role text;
begin
  if not public.storepromo_admin_can('team') then
    raise exception 'Permissão de gestão da equipe necessária.' using errcode = '42501';
  end if;
  -- Serialize changes so the caller's permission can be checked after a concurrent change.
  perform pg_advisory_xact_lock(202612040003);
  if not public.storepromo_admin_can('team') then
    raise exception 'Permissão de gestão da equipe necessária.' using errcode = '42501';
  end if;
  if p_role is not null and p_role not in ('owner', 'operations', 'analyst') then
    raise exception 'Função inválida.' using errcode = '22023';
  end if;
  select u.id into strict target_id from auth.users u
  where lower(u.email) = lower(btrim(p_email)) and u.email_confirmed_at is not null;

  if target_id = auth.uid() then
    raise exception 'A própria função não pode ser alterada.' using errcode = '22023';
  end if;
  select a.role into old_role from public.storepromo_admins a where a.user_id = target_id;
  if old_role is distinct from p_expected_role then
    raise exception 'A permissão mudou. Atualize a lista.' using errcode = '40001';
  end if;
  if old_role is not distinct from p_role then return; end if;
  if p_role is null then
    delete from public.storepromo_admins where user_id = target_id;
  else
    insert into public.storepromo_admins (user_id, role) values (target_id, p_role)
    on conflict (user_id) do update set role = excluded.role;
  end if;

  insert into public.storepromo_admin_audit (actor_id, action, subject_id, details)
  values (auth.uid(), 'admin_role', target_id, jsonb_build_object(
    'previous_role', old_role, 'new_role', p_role
  ));
exception
  when no_data_found then
    raise exception 'Conta com e-mail confirmado não encontrada.' using errcode = 'P0002';
end;
$$;

revoke execute on function public.storepromo_admin_role(), public.storepromo_admin_can(text),
  public.storepromo_admin_metrics(), public.storepromo_admin_platform_settings(),
  public.storepromo_admin_update_platform(integer, integer), public.storepromo_admin_store_settings(uuid),
  public.storepromo_admin_update_store(uuid, integer, text, integer), public.storepromo_admin_team(),
  public.storepromo_admin_set_role(text, text, text) from public, anon;
grant execute on function public.storepromo_admin_role(), public.storepromo_admin_metrics(),
  public.storepromo_admin_platform_settings(), public.storepromo_admin_update_platform(integer, integer),
  public.storepromo_admin_store_settings(uuid), public.storepromo_admin_update_store(uuid, integer, text, integer),
  public.storepromo_admin_team(), public.storepromo_admin_set_role(text, text, text) to authenticated;

notify pgrst, 'reload schema';

commit;
