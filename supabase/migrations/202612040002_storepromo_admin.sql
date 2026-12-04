begin;

create table public.storepromo_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.storepromo_store_reviews (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.storepromo_stores(id) on delete cascade,
  admin_id uuid references auth.users(id) on delete set null,
  previous_status text not null check (previous_status in ('pending', 'approved', 'suspended')),
  new_status text not null check (new_status in ('approved', 'suspended')),
  created_at timestamptz not null default now()
);

alter table public.storepromo_admins enable row level security;
alter table public.storepromo_store_reviews enable row level security;
revoke all on public.storepromo_admins, public.storepromo_store_reviews from public, anon, authenticated;

create function public.storepromo_is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.storepromo_admins where user_id = (select auth.uid())
  );
$$;

create function public.storepromo_admin_stores()
returns table (id uuid, slug text, name text, description text, neighborhood text, status text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.storepromo_is_admin() then
    raise exception 'Acesso administrativo necessário.' using errcode = '42501';
  end if;

  return query
  select s.id, s.slug, s.name, s.description, s.neighborhood, s.status
  from public.storepromo_stores s;
end;
$$;

create function public.storepromo_review_store(
  p_store_id uuid, p_expected_status text, p_new_status text
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.storepromo_is_admin() then
    raise exception 'Acesso administrativo necessário.' using errcode = '42501';
  end if;

  if not coalesce(
    (p_expected_status in ('pending', 'suspended') and p_new_status = 'approved') or
    (p_expected_status = 'approved' and p_new_status = 'suspended'),
    false
  ) then
    raise exception 'Transição de status inválida.' using errcode = '22023';
  end if;

  update public.storepromo_stores s
  set status = p_new_status
  where s.id = p_store_id and s.status = p_expected_status;

  if not found then
    raise exception 'A situação da loja mudou. Atualize a lista.' using errcode = '40001';
  end if;

  insert into public.storepromo_store_reviews (store_id, admin_id, previous_status, new_status)
  values (p_store_id, auth.uid(), p_expected_status, p_new_status);
end;
$$;

revoke execute on function public.storepromo_is_admin(), public.storepromo_admin_stores(),
  public.storepromo_review_store(uuid, text, text) from public, anon;
grant execute on function public.storepromo_is_admin(), public.storepromo_admin_stores(),
  public.storepromo_review_store(uuid, text, text) to authenticated;

commit;
