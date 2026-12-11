begin;

alter table public.storepromo_checkout_orders
  add column fulfillment_method text not null default 'pickup'
    check (fulfillment_method in ('pickup', 'delivery')),
  add column delivery_address jsonb,
  add column fulfillment_status text not null default 'preparing'
    check (fulfillment_status in ('preparing', 'ready', 'shipped', 'picked_up', 'delivered')),
  add column fulfillment_updated_at timestamptz,
  add constraint storepromo_checkout_address_check check (
    (fulfillment_method = 'pickup' and delivery_address is null) or
    (fulfillment_method = 'delivery' and delivery_address is not null
      and jsonb_typeof(delivery_address) = 'object'
      and coalesce(delivery_address->>'postal_code' ~ '^[0-9]{8}$', false)
      and delivery_address ?& array['full_name', 'street', 'street_number', 'neighborhood', 'city', 'state'])
  );

create index storepromo_checkout_store_history
  on public.storepromo_checkout_orders (store_id, created_at desc) where status = 'paid';
create index storepromo_checkout_sold
  on public.storepromo_checkout_orders (product_id) include (quantity) where status = 'paid';

create function public.storepromo_product_sold_counts(p_product_ids uuid[])
returns table (product_id uuid, sold_count bigint)
language sql stable security definer set search_path = ''
as $$
  select p.id, coalesce(sum(o.quantity), 0)
  from public.storepromo_products p
  join public.storepromo_stores s on s.id = p.store_id
  left join public.storepromo_checkout_orders o on o.product_id = p.id and o.status = 'paid'
  where p.id = any(p_product_ids) and p.active and s.status = 'approved'
  group by p.id;
$$;

revoke all on function public.storepromo_product_sold_counts(uuid[]) from public;
grant execute on function public.storepromo_product_sold_counts(uuid[]) to anon, authenticated;

create function public.storepromo_reserve_checkout_order(
  p_buyer uuid, p_store uuid, p_product uuid, p_variant uuid, p_quantity integer, p_recipient text,
  p_method text, p_address jsonb
)
returns setof public.storepromo_checkout_orders
language plpgsql security definer set search_path = ''
as $$
declare
  product public.storepromo_products%rowtype;
  existing public.storepromo_checkout_orders%rowtype;
  option_data jsonb;
  units integer;
  reserved bigint;
  title text;
  shop_name text;
begin
  if p_buyer is null or p_quantity is null or p_quantity not between 1 and 20
    or p_recipient is null or p_recipient !~ '^[0-9]{1,20}$'
    or p_method is null or p_method not in ('pickup', 'delivery')
    or (p_method = 'delivery') <> (p_address is not null) then
    raise invalid_parameter_value;
  end if;

  select p.* into product from public.storepromo_products p
    join public.storepromo_stores s on s.id = p.store_id
    where p.id = p_product and p.store_id = p_store and p.active and not p.made_to_order
      and s.status = 'approved'
      and case p_method when 'pickup' then s.pickup else s.delivery end
    for update of p;
  if not found then raise no_data_found; end if;

  select o.* into existing from public.storepromo_checkout_orders o
    where o.buyer_id = p_buyer and o.product_id = p_product
      and o.variant_id is not distinct from p_variant and o.status = 'pending'
      and o.expires_at > now()
    order by o.created_at desc limit 1;
  if found then
    if existing.quantity <> p_quantity or existing.recipient_id <> p_recipient
      or existing.fulfillment_method <> p_method or existing.delivery_address is distinct from p_address then
      raise check_violation using message = 'Já existe um pagamento pendente para este item com dados diferentes.';
    end if;
    return next existing;
    return;
  end if;

  select s.name into shop_name from public.storepromo_stores s where s.id = p_store;
  title := product.name;
  units := product.stock;
  if jsonb_array_length(product.variants) > 0 then
    select v.value into option_data from jsonb_array_elements(product.variants) v
      where v.value->>'id' = p_variant::text;
    if not found then raise invalid_parameter_value; end if;
    units := (option_data->>'stock')::integer;
    title := title || ' · ' || (option_data->>'name');
  elsif p_variant is not null then
    raise invalid_parameter_value;
  end if;

  select coalesce(sum(o.quantity), 0) into reserved from public.storepromo_checkout_orders o
    where o.product_id = p_product and o.variant_id is not distinct from p_variant
      and o.status = 'pending' and o.expires_at > now();
  if units - reserved < p_quantity then
    raise check_violation using message = 'A quantidade solicitada não está disponível.';
  end if;

  insert into public.storepromo_checkout_orders (
    buyer_id, store_id, product_id, variant_id, store_name, item_name, quantity, unit_price_cents,
    recipient_id, fulfillment_method, delivery_address
  ) values (
    p_buyer, p_store, p_product, p_variant, shop_name, title, p_quantity,
    case
      when product.sale_price_cents is not null
        and (product.promotion_expires_at is null or product.promotion_expires_at > clock_timestamp())
        then product.sale_price_cents
      else product.price_cents
    end,
    p_recipient, p_method, p_address
  ) returning * into existing;
  return next existing;
end;
$$;

create or replace function public.storepromo_reserve_checkout(
  p_buyer uuid, p_store uuid, p_product uuid, p_variant uuid, p_quantity integer, p_recipient text
)
returns setof public.storepromo_checkout_orders
language sql security definer set search_path = ''
as $$
  select * from public.storepromo_reserve_checkout_order(
    p_buyer, p_store, p_product, p_variant, p_quantity, p_recipient, 'pickup', null
  );
$$;

revoke all on function public.storepromo_reserve_checkout_order(uuid, uuid, uuid, uuid, integer, text, text, jsonb) from public;
grant execute on function public.storepromo_reserve_checkout_order(uuid, uuid, uuid, uuid, integer, text, text, jsonb) to service_role;

create policy storepromo_checkout_participants_read
  on public.storepromo_checkout_orders for select to authenticated
  using (
    buyer_id = (select auth.uid()) or
    (status = 'paid' and store_id in (select id from public.storepromo_my_store()))
  );

grant select (id, buyer_id, store_id, store_name, item_name, quantity, total_cents, status,
  created_at, fulfillment_method, fulfillment_status, fulfillment_updated_at, delivery_address)
  on public.storepromo_checkout_orders to authenticated;

create function public.storepromo_advance_fulfillment(p_order uuid, p_expected text, p_next text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  update public.storepromo_checkout_orders o
  set fulfillment_status = p_next, fulfillment_updated_at = now()
  where o.id = p_order and o.status = 'paid' and o.fulfillment_status = p_expected
    and exists (select 1 from public.storepromo_stores s
      where s.id = o.store_id and s.owner_id = (select auth.uid()))
    and (
      (p_expected = 'preparing' and p_next =
        case o.fulfillment_method when 'pickup' then 'ready' else 'shipped' end)
      or (o.fulfillment_method = 'pickup' and p_expected = 'ready' and p_next = 'picked_up')
      or (o.fulfillment_method = 'delivery' and p_expected = 'shipped' and p_next = 'delivered')
    );
  return found;
end;
$$;

revoke all on function public.storepromo_advance_fulfillment(uuid, text, text) from public;
grant execute on function public.storepromo_advance_fulfillment(uuid, text, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.storepromo_checkout_orders;
  end if;
end;
$$;

notify pgrst, 'reload schema';
commit;
