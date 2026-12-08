begin;

alter table public.storepromo_products
  add column promotion_date date,
  add column promotion_label text,
  add constraint storepromo_daily_promotion_label check (
    promotion_label is null or (
      promotion_date is not null and
      char_length(btrim(promotion_label)) between 1 and 32 and
      promotion_label !~ '[[:cntrl:]]'
    )
  );

grant select (promotion_date, promotion_label)
  on public.storepromo_products to anon, authenticated;
grant insert (promotion_date, promotion_label), update (promotion_date, promotion_label)
  on public.storepromo_products to authenticated;

notify pgrst, 'reload schema';

commit;
