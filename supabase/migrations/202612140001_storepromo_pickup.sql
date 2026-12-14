begin;

alter table public.storepromo_checkout_orders
  add column pickup_details jsonb check (pickup_details is null or fulfillment_method = 'pickup');

grant select (pickup_details) on public.storepromo_checkout_orders to authenticated, service_role;

create function public.storepromo_reserve_pickup(
  p_buyer uuid, p_store uuid, p_product uuid, p_variant uuid, p_quantity integer, p_recipient text,
  p_name text, p_date date, p_time text, p_note text
)
returns setof public.storepromo_checkout_orders
language plpgsql security definer set search_path = ''
as $$
declare
  result public.storepromo_checkout_orders%rowtype;
  details jsonb;
begin
  if p_name is null or char_length(btrim(p_name)) not between 2 and 120
    or p_date is null or not isfinite(p_date)
    or p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise invalid_parameter_value;
  end if;
  if (p_date + p_time::time) at time zone 'America/Sao_Paulo' <= clock_timestamp() then
    raise check_violation using message = 'Escolha um horário futuro para retirada (horário de Brasília).';
  end if;
  details := jsonb_build_object('name', btrim(p_name), 'date', p_date, 'time', p_time);
  if nullif(btrim(p_note), '') is null then
    select * into strict result from public.storepromo_reserve_checkout_order(
      p_buyer, p_store, p_product, p_variant, p_quantity, p_recipient, 'pickup', null
    );
  else
    select * into strict result from public.storepromo_reserve_checkout_with_note(
      p_buyer, p_store, p_product, p_variant, p_quantity, p_recipient, 'pickup', null, p_note
    );
  end if;

  update public.storepromo_checkout_orders set pickup_details = details
    where id = result.id and status = 'pending'
      and (pickup_details is null or pickup_details = details)
    returning * into result;
  if not found then
    raise check_violation using message = 'Confira os pedidos. A reserva mudou ou já tem outra retirada agendada.';
  end if;
  return next result;
end;
$$;

revoke all on function public.storepromo_reserve_pickup(uuid, uuid, uuid, uuid, integer, text, text, date, text, text) from public;
grant execute on function public.storepromo_reserve_pickup(uuid, uuid, uuid, uuid, integer, text, text, date, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
