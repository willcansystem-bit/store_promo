alter table public.storepromo_products add column published_at timestamptz;

update public.storepromo_products
set published_at = created_at
where active;

grant select (published_at) on public.storepromo_products to anon, authenticated;

create index storepromo_products_publication_order
  on public.storepromo_products (published_at desc nulls last, id)
  where active;

create function public.storepromo_mark_product_publication()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.active then
    if tg_op = 'INSERT' or not old.active then
      new.published_at := statement_timestamp();
    end if;
  end if;
  return new;
end;
$$;

create trigger storepromo_product_publication
before insert or update of active on public.storepromo_products
for each row execute function public.storepromo_mark_product_publication();
