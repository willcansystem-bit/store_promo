begin;

create table public.storepromo_account_deletion_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now()
);

alter table public.storepromo_account_deletion_requests enable row level security;

revoke all on public.storepromo_account_deletion_requests from public, anon, authenticated, service_role;
grant select on public.storepromo_account_deletion_requests to authenticated, service_role;

create policy storepromo_read_own_account_deletion_request
  on public.storepromo_account_deletion_requests for select to authenticated
  using ((select auth.uid()) = user_id);

create function public.storepromo_request_account_deletion()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  registered_at timestamptz;
begin
  if caller is null then
    raise exception 'Entre para solicitar a exclusão da conta.' using errcode = '42501';
  end if;

  insert into public.storepromo_account_deletion_requests (user_id)
  values (caller)
  on conflict (user_id) do nothing;

  select requested_at into strict registered_at
  from public.storepromo_account_deletion_requests
  where user_id = caller;
  return registered_at;
end;
$$;

revoke all on function public.storepromo_request_account_deletion() from public, anon, authenticated;
grant execute on function public.storepromo_request_account_deletion() to authenticated;
notify pgrst, 'reload schema';

commit;
