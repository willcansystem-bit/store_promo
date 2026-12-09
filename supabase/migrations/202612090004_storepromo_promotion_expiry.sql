begin;

alter table public.storepromo_products
  add column promotion_expires_at timestamptz,
  add constraint storepromo_promotion_expiry_requires_offer check (
    promotion_expires_at is null or (
      (sale_price_cents is not null or promotion_date is not null)
      and (
        promotion_date is null
        or promotion_expires_at > (promotion_date::timestamp at time zone 'America/Sao_Paulo')
      )
    )
  );

grant select (promotion_expires_at) on public.storepromo_products to anon, authenticated;
grant insert (promotion_expires_at), update (promotion_expires_at)
  on public.storepromo_products to authenticated;

create or replace function public.storepromo_reserve_checkout(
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
    case
      when product.sale_price_cents is not null
        and (product.promotion_expires_at is null or product.promotion_expires_at > clock_timestamp())
        then product.sale_price_cents
      else product.price_cents
    end,
    p_recipient
  ) returning * into existing;
  return next existing;
end;
$$;

notify pgrst, 'reload schema';

commit;
