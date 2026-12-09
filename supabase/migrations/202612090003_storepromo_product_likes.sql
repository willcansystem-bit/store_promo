begin;

create table public.storepromo_product_likes (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.storepromo_products(id) on delete cascade,
  primary key (product_id, user_id)
);

create index storepromo_product_likes_user_idx on public.storepromo_product_likes (user_id);

alter table public.storepromo_product_likes enable row level security;
revoke all on public.storepromo_product_likes from public, anon, authenticated, service_role;

create function public.storepromo_product_like_counts(p_product_ids uuid[])
returns table (product_id uuid, likes_count bigint, liked boolean)
language sql stable security definer set search_path = ''
as $$
  select product.id,
         count(reaction.user_id),
         coalesce(bool_or(reaction.user_id = (select auth.uid())), false)
  from public.storepromo_products as product
  join public.storepromo_stores as store on store.id = product.store_id
  left join public.storepromo_product_likes as reaction on reaction.product_id = product.id
  where product.id = any(p_product_ids) and product.active and store.status = 'approved'
  group by product.id
$$;

create function public.storepromo_set_product_like(p_product_id uuid, p_liked boolean)
returns table (product_id uuid, likes_count bigint, liked boolean)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  buyer uuid := auth.uid();
begin
  if buyer is null then
    raise exception 'Autenticação necessária' using errcode = '42501';
  end if;
  if p_liked is null then
    raise exception 'Informe se o produto foi curtido' using errcode = '22004';
  end if;

  perform 1
    from public.storepromo_products as product
    join public.storepromo_stores as store on store.id = product.store_id
    where product.id = p_product_id and product.active and store.status = 'approved'
    for share of product, store;
  if not found then
    raise exception 'Produto indisponível' using errcode = '42501';
  end if;

  if p_liked then
    insert into public.storepromo_product_likes (product_id, user_id)
      values (p_product_id, buyer)
      on conflict on constraint storepromo_product_likes_pkey do nothing;
  else
    delete from public.storepromo_product_likes as reaction
      where reaction.product_id = p_product_id and reaction.user_id = buyer;
  end if;

  return query select * from public.storepromo_product_like_counts(array[p_product_id]);
end;
$$;

revoke all on function public.storepromo_product_like_counts(uuid[]) from public, anon, authenticated;
grant execute on function public.storepromo_product_like_counts(uuid[]) to anon, authenticated;
revoke all on function public.storepromo_set_product_like(uuid, boolean) from public, anon, authenticated;
grant execute on function public.storepromo_set_product_like(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';

commit;
