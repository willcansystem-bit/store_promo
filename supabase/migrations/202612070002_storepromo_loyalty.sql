begin;

alter table public.storepromo_stores
  add column loyalty_earn_bps integer not null default 0 check (loyalty_earn_bps between 0 and 1000),
  add column loyalty_revision integer not null default 0;
grant select (loyalty_earn_bps) on public.storepromo_stores to anon, authenticated;

create table public.storepromo_loyalty_purchases (
  store_id uuid not null references public.storepromo_stores(id),
  receipt text not null check (char_length(receipt) between 1 and 80),
  buyer_id uuid references auth.users(id) on delete set null,
  recorded_by uuid references auth.users(id) on delete set null,
  subtotal_cents integer not null check (subtotal_cents between 1 and 100000000),
  earn_bps integer not null check (earn_bps between 0 and 1000),
  points_used integer not null check (points_used between 0 and subtotal_cents),
  points_earned integer not null check (
    points_earned = (subtotal_cents::bigint - points_used) * earn_bps / 10000
  ),
  created_at timestamptz not null default now(),
  primary key (store_id, receipt)
);

create index storepromo_loyalty_purchases_buyer_idx
  on public.storepromo_loyalty_purchases (buyer_id, store_id);

alter table public.storepromo_loyalty_purchases enable row level security;
revoke all on public.storepromo_loyalty_purchases from public, anon, authenticated;

create function public.storepromo_admin_loyalty_rule(p_store_id uuid)
returns table (earn_bps integer, revision integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.storepromo_admin_can('settings') then
    raise insufficient_privilege;
  end if;
  return query select s.loyalty_earn_bps, s.loyalty_revision
  from public.storepromo_stores s where s.id = p_store_id;
end;
$$;

create function public.storepromo_admin_save_loyalty_rule(
  p_store_id uuid, p_earn_bps integer, p_revision integer
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  previous public.storepromo_stores%rowtype;
begin
  if not public.storepromo_admin_can('settings') then
    raise insufficient_privilege;
  end if;
  if p_earn_bps is null or p_earn_bps not between 0 and 1000 then
    raise check_violation using message = 'O percentual de pontos deve estar entre 0 e 10%.';
  end if;

  select s.* into previous from public.storepromo_stores s
  where s.id = p_store_id for no key update;
  if not found or previous.loyalty_revision is distinct from p_revision then
    raise serialization_failure using message = 'A regra da loja mudou. Consulte o percentual atual.';
  end if;
  if previous.loyalty_earn_bps = p_earn_bps then return; end if;

  update public.storepromo_stores
  set loyalty_earn_bps = p_earn_bps, loyalty_revision = loyalty_revision + 1
  where id = p_store_id;
  insert into public.storepromo_admin_audit (actor_id, action, subject_id, details)
  values (auth.uid(), 'loyalty_rule', p_store_id, jsonb_build_object(
    'previous_earn_bps', previous.loyalty_earn_bps, 'earn_bps', p_earn_bps
  ));
end;
$$;

create function public.storepromo_admin_record_loyalty_purchase(
  p_store_id uuid, p_receipt text, p_buyer_id uuid, p_subtotal_cents integer, p_points_used integer
)
returns table (discount_cents integer, points_credited integer, paid_cents integer)
language plpgsql security definer set search_path = ''
as $$
declare
  store public.storepromo_stores%rowtype;
  sale public.storepromo_loyalty_purchases%rowtype;
  receipt_key text := lower(btrim(p_receipt));
  available_points bigint;
  earned integer;
begin
  if not public.storepromo_admin_can('settings') then
    raise insufficient_privilege;
  end if;
  if receipt_key is null or char_length(receipt_key) not between 1 and 80
    or receipt_key !~ '[^[:space:]]'
    or p_buyer_id is null
    or p_subtotal_cents is null or p_subtotal_cents not between 1 and 100000000
    or p_points_used is null or p_points_used not between 0 and p_subtotal_cents
  then
    raise invalid_parameter_value using message = 'Confira o código, a referência e os valores da compra.';
  end if;

  -- Serializa resgates, novos registros e alterações da regra da mesma loja.
  select s.* into store from public.storepromo_stores s
  where s.id = p_store_id for no key update;
  if not found then
    raise no_data_found using message = 'A loja não foi encontrada.';
  end if;

  select p.* into sale from public.storepromo_loyalty_purchases p
  where p.store_id = p_store_id and p.receipt = receipt_key;
  if found then
    if sale.buyer_id is distinct from p_buyer_id or sale.subtotal_cents <> p_subtotal_cents
      or sale.points_used <> p_points_used then
      raise unique_violation using message = 'Esta referência já foi usada em outra compra da loja.';
    end if;
    return query select sale.points_used, sale.points_earned, sale.subtotal_cents - sale.points_used;
    return;
  end if;

  if store.status <> 'approved' or (store.loyalty_earn_bps = 0 and p_points_used = 0) then
    raise check_violation using message = 'A loja precisa estar aprovada e ter uma regra ativa ou um resgate.';
  end if;

  if not exists (select 1 from auth.users u where u.id = p_buyer_id and u.email_confirmed_at is not null) then
    raise invalid_parameter_value using message = 'O código não pertence a um cliente com conta confirmada.';
  end if;

  select coalesce(sum(p.points_earned - p.points_used), 0) into available_points
  from public.storepromo_loyalty_purchases p
  where p.store_id = p_store_id and p.buyer_id = p_buyer_id;
  if available_points < p_points_used then
    raise check_violation using message = 'O cliente não tem pontos suficientes nesta loja.';
  end if;

  earned := ((p_subtotal_cents::bigint - p_points_used) * store.loyalty_earn_bps / 10000)::integer;
  insert into public.storepromo_loyalty_purchases (
    store_id, receipt, buyer_id, recorded_by, subtotal_cents, earn_bps, points_used, points_earned
  ) values (
    p_store_id, receipt_key, p_buyer_id, auth.uid(), p_subtotal_cents,
    store.loyalty_earn_bps, p_points_used, earned
  );
  return query select p_points_used, earned, p_subtotal_cents - p_points_used;
end;
$$;

create function public.storepromo_my_loyalty()
returns table (store_id uuid, store_name text, points bigint, can_redeem boolean)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.name, sum(p.points_earned - p.points_used), s.status = 'approved'
  from public.storepromo_loyalty_purchases p
  join public.storepromo_stores s on s.id = p.store_id
  where p.buyer_id = (select auth.uid())
  group by s.id
  order by s.name, s.id;
$$;

revoke execute on function public.storepromo_admin_loyalty_rule(uuid),
  public.storepromo_admin_save_loyalty_rule(uuid, integer, integer),
  public.storepromo_admin_record_loyalty_purchase(uuid, text, uuid, integer, integer),
  public.storepromo_my_loyalty() from public, anon;
grant execute on function public.storepromo_admin_loyalty_rule(uuid),
  public.storepromo_admin_save_loyalty_rule(uuid, integer, integer),
  public.storepromo_admin_record_loyalty_purchase(uuid, text, uuid, integer, integer),
  public.storepromo_my_loyalty() to authenticated;

notify pgrst, 'reload schema';

commit;
