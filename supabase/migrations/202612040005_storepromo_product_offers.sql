begin;

alter table public.storepromo_products
  add column category text check (category in (
    'gastronomia', 'casa', 'turismo', 'experiencias', 'beleza', 'servicos', 'outros'
  )),
  add column sale_price_cents integer check (
    sale_price_cents > 0 and sale_price_cents < price_cents
  );

grant select (category, sale_price_cents)
  on public.storepromo_products to anon, authenticated;
grant insert (category, sale_price_cents), update (category, sale_price_cents)
  on public.storepromo_products to authenticated;

notify pgrst, 'reload schema';

commit;
