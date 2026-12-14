begin;

-- Uma linha de pedido por produto/variante. A primeira identifica o pagamento.
alter table public.storepromo_checkout_orders
  add column payment_group uuid references public.storepromo_checkout_orders(id),
  add column cart_fingerprint bytea,
  add column payment_total_cents bigint,
  drop constraint storepromo_checkout_orders_provider_order_id_key;

grant select (payment_group,payment_total_cents) on public.storepromo_checkout_orders to authenticated, service_role;

create unique index storepromo_provider_payment on public.storepromo_checkout_orders(provider_order_id)
  where payment_group is null or payment_group = id;
create index storepromo_payment_lines on public.storepromo_checkout_orders(payment_group)
  where payment_group is not null;

-- Também protege os caminhos antigos de compra direta e de retirada.
alter function public.storepromo_reserve_checkout_order(uuid, uuid, uuid, uuid, integer, text, text, jsonb)
  rename to storepromo_reserve_line;
revoke execute on function public.storepromo_reserve_line(uuid, uuid, uuid, uuid, integer, text, text, jsonb)
  from public, anon, authenticated, service_role;

create function public.storepromo_reserve_checkout_order(
  p_buyer uuid, p_store uuid, p_product uuid, p_variant uuid, p_quantity integer, p_recipient text,
  p_method text, p_address jsonb
) returns setof public.storepromo_checkout_orders
language plpgsql security definer set search_path = '' as $$
declare
  item public.storepromo_checkout_orders%rowtype;
begin
  select * into strict item from public.storepromo_reserve_line(
    p_buyer,p_store,p_product,p_variant,p_quantity,p_recipient,p_method,p_address
  );
  if item.payment_group is not null then
    raise check_violation using message = 'Este item já faz parte de um pagamento pendente. Confira Meus pedidos.';
  end if;
  return next item;
end;
$$;

create function public.storepromo_reserve_cart(
  p_buyer uuid, p_store uuid, p_recipient text, p_items jsonb,
  p_address jsonb, p_pickup jsonb, p_note text
) returns setof public.storepromo_checkout_orders
language plpgsql security definer set search_path = '' as $$
declare
  line record;
  item public.storepromo_checkout_orders%rowtype;
  ids uuid[] := '{}';
  fingerprint bytea;
  canonical jsonb;
  pending public.storepromo_checkout_orders%rowtype;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 2 and 20 then
    raise invalid_parameter_value;
  end if;
  select jsonb_agg(to_jsonb(i) order by i.product, i.variant) into canonical
    from jsonb_to_recordset(p_items) i(product uuid, variant uuid, quantity integer, method text);
  if exists (select 1 from jsonb_array_elements(canonical) x
      group by x->'product', x->'variant' having count(*) > 1)
    or exists (select 1 from jsonb_array_elements(canonical) x
      where coalesce(x->>'method','') not in ('pickup','delivery')) then
    raise invalid_parameter_value;
  end if;
  fingerprint := sha256(convert_to(jsonb_build_array(p_store,p_recipient,canonical,p_address,p_pickup,p_note)::text,'UTF8'));

  -- Bloqueia todos os produtos na mesma ordem usada pela confirmação.
  perform p.id from public.storepromo_products p
    where p.id in (select (x->>'product')::uuid from jsonb_array_elements(canonical) x)
    order by p.id for update;
  select o.* into pending from public.storepromo_checkout_orders o
    join jsonb_to_recordset(canonical) i(product uuid, variant uuid)
      on o.product_id = i.product and o.variant_id is not distinct from i.variant
    where o.buyer_id = p_buyer and o.status = 'pending' and o.expires_at > now() limit 1;
  if found then
    if pending.cart_fingerprint is distinct from fingerprint or pending.payment_group is null then
      raise check_violation using message = 'Há um pagamento pendente para um dos itens. Confira Meus pedidos.';
    end if;
    return query select o.* from public.storepromo_checkout_orders o
      where o.payment_group = pending.payment_group order by o.product_id,o.variant_id;
    return;
  end if;

  for line in select * from jsonb_to_recordset(canonical) i(product uuid, variant uuid, quantity integer, method text)
    order by product,variant
  loop
    if line.method = 'pickup' then
      select * into strict item from public.storepromo_reserve_pickup(
        p_buyer,p_store,line.product,line.variant,line.quantity,p_recipient,
        p_pickup->>'name',(p_pickup->>'date')::date,p_pickup->>'time',p_note);
    elsif nullif(btrim(p_note),'') is not null then
      select * into strict item from public.storepromo_reserve_checkout_with_note(
        p_buyer,p_store,line.product,line.variant,line.quantity,p_recipient,'delivery',p_address,p_note);
    else
      select * into strict item from public.storepromo_reserve_checkout_order(
        p_buyer,p_store,line.product,line.variant,line.quantity,p_recipient,'delivery',p_address);
    end if;
    ids := array_append(ids,item.id);
  end loop;
  update public.storepromo_checkout_orders set payment_group = ids[1], cart_fingerprint = fingerprint,
    payment_total_cents = (select sum(total_cents) from public.storepromo_checkout_orders where id = any(ids))
    where id = any(ids);
  return query select o.* from public.storepromo_checkout_orders o
    where o.payment_group = ids[1] order by o.product_id,o.variant_id;
end;
$$;

alter function public.storepromo_sync_checkout(uuid,text,text,bigint,text,timestamptz,text)
  rename to storepromo_sync_line;
revoke execute on function public.storepromo_sync_line(uuid,text,text,bigint,text,timestamptz,text)
  from public, anon, authenticated, service_role;

create function public.storepromo_sync_checkout(
  p_order uuid, p_provider text, p_recipient text, p_total bigint, p_state text,
  p_update timestamptz, p_url text default null
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  group_id uuid;
  line record;
begin
  select payment_group into group_id from public.storepromo_checkout_orders where id = p_order;
  if not found then return false; end if;
  if group_id is null then
    return public.storepromo_sync_line(p_order,p_provider,p_recipient,p_total,p_state,p_update,p_url);
  end if;
  if group_id <> p_order or p_total is distinct from
    (select sum(total_cents) from public.storepromo_checkout_orders where payment_group = group_id) then
    raise check_violation using message = 'Pagamento incompatível com o carrinho.';
  end if;
  perform p.id from public.storepromo_products p
    where p.id in (select product_id from public.storepromo_checkout_orders where payment_group = group_id)
    order by p.id for update;
  begin
    for line in select id,total_cents from public.storepromo_checkout_orders
      where payment_group = group_id order by product_id,variant_id
    loop
      perform public.storepromo_sync_line(line.id,p_provider,p_recipient,line.total_cents,p_state,p_update,p_url);
    end loop;
    if p_state = 'paid' and exists (select 1 from public.storepromo_checkout_orders
        where payment_group = group_id and status = 'review') then
      raise sqlstate 'SP001';
    end if;
  exception when sqlstate 'SP001' then
    -- Desfaz qualquer baixa parcial antes de encaminhar o pagamento inteiro para revisão.
    for line in select id,total_cents from public.storepromo_checkout_orders where payment_group = group_id loop
      perform public.storepromo_sync_line(line.id,p_provider,p_recipient,line.total_cents,'review',p_update,p_url);
    end loop;
  end;
  return true;
end;
$$;

revoke execute on function
  public.storepromo_reserve_checkout_order(uuid,uuid,uuid,uuid,integer,text,text,jsonb),
  public.storepromo_reserve_cart(uuid,uuid,text,jsonb,jsonb,jsonb,text),
  public.storepromo_sync_checkout(uuid,text,text,bigint,text,timestamptz,text)
  from public, anon, authenticated;
grant execute on function
  public.storepromo_reserve_checkout_order(uuid,uuid,uuid,uuid,integer,text,text,jsonb),
  public.storepromo_reserve_cart(uuid,uuid,text,jsonb,jsonb,jsonb,text),
  public.storepromo_sync_checkout(uuid,text,text,bigint,text,timestamptz,text)
  to service_role;
notify pgrst, 'reload schema';
commit;
