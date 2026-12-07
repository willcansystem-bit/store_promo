begin;

alter table public.storepromo_products
  add column variants jsonb not null default '[]'::jsonb,
  add column inventory_revision integer not null default 0;

create function public.storepromo_check_product_inventory()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  option_data jsonb;
  option_id text;
  option_name text;
  option_ids text[] := '{}';
  option_names text[] := '{}';
  total_stock integer := 0;
begin
  if jsonb_typeof(new.variants) is distinct from 'array' then
    raise check_violation using message = 'Product variants must be an array';
  end if;
  if jsonb_array_length(new.variants) > 20 then
    raise check_violation using message = 'A product may have at most 20 variants';
  end if;

  for option_data in select value from jsonb_array_elements(new.variants) loop
    if jsonb_typeof(option_data) is distinct from 'object'
      or jsonb_typeof(option_data->'id') is distinct from 'string'
      or jsonb_typeof(option_data->'name') is distinct from 'string'
      or jsonb_typeof(option_data->'stock') is distinct from 'number'
    then
      raise check_violation using message = 'Invalid product variant';
    end if;

    option_id := option_data->>'id';
    option_name := option_data->>'name';
    if option_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or char_length(option_name) not between 1 and 60
      or option_name <> btrim(option_name)
      or option_name !~ '[^[:space:]]'
      or (option_data->>'stock') !~ '^[0-9]{1,6}$|^1000000$'
      or option_data - array['id', 'name', 'stock'] <> '{}'::jsonb
      or option_id = any(option_ids)
      or lower(option_name) = any(option_names)
    then
      raise check_violation using message = 'Invalid or duplicate product variant';
    end if;

    total_stock := total_stock + (option_data->>'stock')::integer;
    option_ids := array_append(option_ids, option_id);
    option_names := array_append(option_names, lower(option_name));
  end loop;

  if cardinality(option_ids) > 0 then
    new.stock := total_stock;
  end if;

  if tg_op = 'UPDATE' and
      (new.stock is distinct from old.stock or new.variants is distinct from old.variants) then
    new.inventory_revision := old.inventory_revision + 1;
  end if;
  return new;
end;
$$;

revoke execute on function public.storepromo_check_product_inventory() from public, anon, authenticated;

create trigger storepromo_check_product_inventory
  before insert or update of variants, stock on public.storepromo_products
  for each row execute function public.storepromo_check_product_inventory();

grant select (variants) on public.storepromo_products to anon, authenticated;
grant select (inventory_revision), update (variants, stock)
  on public.storepromo_products to authenticated;

notify pgrst, 'reload schema';

commit;
