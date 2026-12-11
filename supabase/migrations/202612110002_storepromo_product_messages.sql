begin;

create table public.storepromo_product_threads (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  store_id uuid not null references public.storepromo_stores(id) on delete cascade,
  product_id uuid not null references public.storepromo_products(id) on delete cascade,
  store_name text not null,
  product_name text not null,
  updated_at timestamptz not null default now(),
  unique (buyer_id, product_id)
);

create index storepromo_product_threads_buyer on public.storepromo_product_threads (buyer_id, updated_at desc);
create index storepromo_product_threads_store on public.storepromo_product_threads (store_id, updated_at desc);

create table public.storepromo_product_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.storepromo_product_threads(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index storepromo_product_messages_thread
  on public.storepromo_product_messages (thread_id, created_at desc, id);

alter table public.storepromo_product_threads enable row level security;
alter table public.storepromo_product_messages enable row level security;

revoke all on public.storepromo_product_threads, public.storepromo_product_messages from public, anon, authenticated;
grant select on public.storepromo_product_threads, public.storepromo_product_messages to authenticated;

create policy storepromo_product_thread_participants
  on public.storepromo_product_threads for select to authenticated
  using (buyer_id = (select auth.uid()) or store_id in (select id from public.storepromo_my_store()));
create policy storepromo_product_message_participants
  on public.storepromo_product_messages for select to authenticated
  using (exists (select 1 from public.storepromo_product_threads t where t.id = thread_id));

create function public.storepromo_send_product_message(p_thread uuid, p_product uuid, p_body text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  thread uuid := p_thread;
begin
  if actor is null then raise insufficient_privilege; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 2000
    or (p_thread is null) = (p_product is null) then
    raise invalid_parameter_value;
  end if;

  if thread is null then
    insert into public.storepromo_product_threads (buyer_id, store_id, product_id, store_name, product_name)
    select actor, s.id, p.id, s.name, p.name
    from public.storepromo_products p
    join public.storepromo_stores s on s.id = p.store_id
    where p.id = p_product and p.active and s.status = 'approved' and s.owner_id <> actor
    on conflict (buyer_id, product_id) do update set updated_at = now()
    returning id into thread;
  else
    update public.storepromo_product_threads t set updated_at = now()
    where t.id = thread and (t.buyer_id = actor or exists (
      select 1 from public.storepromo_stores s where s.id = t.store_id and s.owner_id = actor
    ));
    if not found then raise insufficient_privilege; end if;
  end if;

  if thread is null then raise no_data_found; end if;
  insert into public.storepromo_product_messages (thread_id, sender_id, body)
  values (thread, actor, btrim(p_body));
  return thread;
end;
$$;

revoke all on function public.storepromo_send_product_message(uuid, uuid, text) from public;
grant execute on function public.storepromo_send_product_message(uuid, uuid, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.storepromo_product_threads, public.storepromo_product_messages;
  end if;
end;
$$;

notify pgrst, 'reload schema';
commit;
