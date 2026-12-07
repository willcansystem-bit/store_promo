begin;

create table public.storepromo_checkout_orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid references auth.users(id) on delete set null,
  store_id uuid not null references public.storepromo_stores(id),
  product_id uuid not null references public.storepromo_products(id),
  variant_id uuid,
  store_name text not null,
  item_name text not null,
  quantity integer not null check (quantity between 1 and 20),
  unit_price_cents integer not null check (unit_price_cents > 0),
  total_cents bigint generated always as (quantity::bigint * unit_price_cents) stored,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'canceled', 'expired', 'refunded', 'review')),
  recipient_id text not null,
  provider_order_id text unique,
  checkout_url text,
  provider_updated_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 day 10 minutes')
);

create index storepromo_checkout_reservations
  on public.storepromo_checkout_orders (product_id, variant_id, expires_at) where status = 'pending';
create index storepromo_checkout_buyer_history on public.storepromo_checkout_orders (buyer_id, created_at desc);

alter table public.storepromo_checkout_orders enable row level security;
revoke all on public.storepromo_checkout_orders from public, anon, authenticated;
grant select on public.storepromo_checkout_orders to service_role;

create function public.storepromo_reserve_checkout(
  p_buyer uuid, p_store uuid, p_product uuid, p_variant uuid, p_quantity integer, p_recipient text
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
    or p_recipient is null or p_recipient !~ '^[0-9]{1,20}$' then
    raise invalid_parameter_value;
  end if;

  select p.* into product from public.storepromo_products p
    join public.storepromo_stores s on s.id = p.store_id
    where p.id = p_product and p.store_id = p_store and p.active
      and s.status = 'approved' and s.pickup
    for update of p;
  if not found then raise no_data_found; end if;

  select o.* into existing from public.storepromo_checkout_orders o
    where o.buyer_id = p_buyer and o.product_id = p_product
      and o.variant_id is not distinct from p_variant and o.status = 'pending'
      and o.expires_at > now()
    order by o.created_at desc limit 1;
  if found then
    if existing.quantity <> p_quantity or existing.recipient_id <> p_recipient then
      raise check_violation using message = 'Já existe um pagamento pendente para este item.';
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
    buyer_id, store_id, product_id, variant_id, store_name, item_name, quantity, unit_price_cents, recipient_id
  ) values (
    p_buyer, p_store, p_product, p_variant, shop_name, title, p_quantity,
    coalesce(product.sale_price_cents, product.price_cents), p_recipient
  ) returning * into existing;
  return next existing;
end;
$$;

create function public.storepromo_sync_checkout(
  p_order uuid, p_provider text, p_recipient text, p_total bigint, p_state text,
  p_update timestamptz, p_url text default null
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  current_order public.storepromo_checkout_orders%rowtype;
  item public.storepromo_products%rowtype;
  next_status text;
  option_index integer;
  option_stock integer;
begin
  if p_state is null or p_state not in ('pending', 'paid', 'canceled', 'expired', 'refunded', 'review')
    or p_provider is null or p_update is null then
    raise invalid_parameter_value;
  end if;

  select p.* into item from public.storepromo_checkout_orders o
    join public.storepromo_products p on p.id = o.product_id where o.id = p_order for update of p;
  if not found then return false; end if;
  select * into current_order from public.storepromo_checkout_orders where id = p_order for update;

  if current_order.recipient_id is distinct from p_recipient
    or current_order.total_cents is distinct from p_total
    or (current_order.provider_order_id is not null and current_order.provider_order_id <> p_provider)
  then
    raise check_violation using message = 'O pedido do provedor não corresponde à reserva.';
  end if;

  next_status := current_order.status;
  if current_order.provider_updated_at is null or p_update >= current_order.provider_updated_at then
    if p_state = 'paid' and current_order.status = 'pending' then
      if current_order.expires_at <= now() or not item.active
        or not exists (select 1 from public.storepromo_stores s
          where s.id = current_order.store_id and s.status = 'approved')
      then
        next_status := 'review';
      elsif current_order.variant_id is null and jsonb_array_length(item.variants) = 0
        and item.stock >= current_order.quantity then
        update public.storepromo_products set stock = stock - current_order.quantity where id = item.id;
        next_status := 'paid';
      elsif current_order.variant_id is not null then
        select (v.position - 1)::integer, (v.value->>'stock')::integer into option_index, option_stock
          from jsonb_array_elements(item.variants) with ordinality v(value, position)
          where v.value->>'id' = current_order.variant_id::text;
        if option_stock >= current_order.quantity then
          update public.storepromo_products set variants = jsonb_set(
            item.variants, array[option_index::text, 'stock'], to_jsonb(option_stock - current_order.quantity)
          ) where id = item.id;
          next_status := 'paid';
        else
          next_status := 'review';
        end if;
      else
        next_status := 'review';
      end if;
    elsif p_state = 'refunded' then
      next_status := 'refunded';
    elsif p_state = 'review' and current_order.status <> 'refunded' then
      next_status := 'review';
    elsif current_order.status = 'pending' and p_state in ('canceled', 'expired') then
      next_status := p_state;
    elsif p_state = 'paid' and current_order.status in ('canceled', 'expired') then
      next_status := 'review';
    end if;
  end if;

  update public.storepromo_checkout_orders
  set provider_order_id = p_provider, checkout_url = coalesce(p_url, checkout_url),
      provider_updated_at = greatest(p_update, provider_updated_at), status = next_status
  where id = p_order;
  return true;
end;
$$;

revoke execute on function public.storepromo_reserve_checkout(uuid, uuid, uuid, uuid, integer, text),
  public.storepromo_sync_checkout(uuid, text, text, bigint, text, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.storepromo_reserve_checkout(uuid, uuid, uuid, uuid, integer, text),
  public.storepromo_sync_checkout(uuid, text, text, bigint, text, timestamptz, text)
  to service_role;

notify pgrst, 'reload schema';

commit;
