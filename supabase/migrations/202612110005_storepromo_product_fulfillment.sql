begin;

alter table public.storepromo_products
  add column fulfillment_mode text
    check (fulfillment_mode in ('pickup', 'delivery', 'both'));

grant select (fulfillment_mode) on public.storepromo_products to anon, authenticated;
grant insert (fulfillment_mode), update (fulfillment_mode)
  on public.storepromo_products to authenticated;

create function public.storepromo_check_product_fulfillment()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.storepromo_products p
    where p.id = new.product_id
      and p.fulfillment_mode in ('pickup', 'delivery')
      and p.fulfillment_mode <> new.fulfillment_method
  ) then
    raise no_data_found using message = 'Modalidade indisponível para o produto.';
  end if;
  return new;
end;
$$;

create trigger storepromo_check_product_fulfillment
  before insert on public.storepromo_checkout_orders
  for each row execute function public.storepromo_check_product_fulfillment();

revoke all on function public.storepromo_check_product_fulfillment() from public;

notify pgrst, 'reload schema';
commit;
