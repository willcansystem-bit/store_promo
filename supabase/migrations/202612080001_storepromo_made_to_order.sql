begin;

alter table public.storepromo_products
  add column made_to_order boolean not null default false,
  add constraint storepromo_made_to_order_without_stock check (not made_to_order or stock = 0);

grant select (made_to_order) on public.storepromo_products to anon, authenticated;
grant insert (made_to_order), update (made_to_order)
  on public.storepromo_products to authenticated;

create function public.storepromo_check_made_to_order()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.made_to_order and exists (
    select 1 from public.storepromo_checkout_orders o
    where o.product_id = old.id and o.status = 'pending' and o.expires_at > now()
  ) then
    raise object_not_in_prerequisite_state using message = 'Este produto tem pagamento pendente.';
  end if;

  new.inventory_revision := old.inventory_revision + 1;
  return new;
end;
$$;

revoke execute on function public.storepromo_check_made_to_order() from public, anon, authenticated;

create trigger storepromo_check_made_to_order
  before update of made_to_order on public.storepromo_products
  for each row when (old.made_to_order is distinct from new.made_to_order)
  execute function public.storepromo_check_made_to_order();

create or replace function public.storepromo_admin_metrics()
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
    select p.store_id, count(*) as published, count(*) filter (where p.stock = 0 and not p.made_to_order) as out_of_stock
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

notify pgrst, 'reload schema';

commit;
