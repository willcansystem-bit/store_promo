begin;

alter table public.storepromo_checkout_orders
  add column buyer_note text check (buyer_note is null or char_length(btrim(buyer_note)) between 1 and 300);

grant select (buyer_note) on public.storepromo_checkout_orders to authenticated, service_role;

create function public.storepromo_reserve_checkout_with_note(
  p_buyer uuid, p_store uuid, p_product uuid, p_variant uuid, p_quantity integer, p_recipient text,
  p_method text, p_address jsonb, p_note text
)
returns setof public.storepromo_checkout_orders
language plpgsql security definer set search_path = ''
as $$
declare
  result public.storepromo_checkout_orders%rowtype;
  note text := nullif(btrim(p_note), '');
begin
  if note is null or char_length(note) > 300 then raise invalid_parameter_value; end if;
  select * into strict result from public.storepromo_reserve_checkout_order(
    p_buyer, p_store, p_product, p_variant, p_quantity, p_recipient, p_method, p_address
  );

  if result.buyer_note is not null and result.buyer_note <> note then
    raise check_violation using message = 'Já existe um pagamento pendente com outro recado para este item.';
  end if;
  if result.buyer_note is null then
    update public.storepromo_checkout_orders set buyer_note = note
      where id = result.id and status = 'pending'
      returning * into result;
    if not found then raise check_violation using message = 'O pedido já teve seu status atualizado.'; end if;
  end if;
  return next result;
end;
$$;

revoke all on function public.storepromo_reserve_checkout_with_note(uuid, uuid, uuid, uuid, integer, text, text, jsonb, text) from public;
grant execute on function public.storepromo_reserve_checkout_with_note(uuid, uuid, uuid, uuid, integer, text, text, jsonb, text) to service_role;

notify pgrst, 'reload schema';
commit;
