-- A liberação não publica o produto em nome da loja.
alter table public.storepromo_products
  add column moderation_blocked boolean not null default false,
  add constraint storepromo_product_moderation_check check (not moderation_blocked or not active);

grant select (moderation_blocked) on public.storepromo_products to authenticated;

create function public.storepromo_admin_products(p_blocked boolean, p_search text)
returns table (
  id uuid, store_id uuid, store_name text, name text, description text, price_cents integer,
  image_path text, video_path text, revision text, reason text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.storepromo_admin_can('stores') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select p.id, p.store_id, s.name, p.name, p.description, p.price_cents,
      p.image_path, p.video_path, p.xmin::text,
      case when p_blocked then (
        select a.details->>'reason' from public.storepromo_admin_audit a
        where a.subject_id = p.id and a.action = 'product_block' order by a.id desc limit 1
      ) end
    from public.storepromo_products p
    join public.storepromo_stores s on s.id = p.store_id
    where p.moderation_blocked = p_blocked and (p_blocked or p.active)
      and strpos(lower(p.name || ' ' || s.name), lower(trim(coalesce(p_search, '')))) > 0;
end;
$$;

create function public.storepromo_moderate_product(
  p_id uuid, p_revision text, p_blocked boolean, p_reason text
) returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.storepromo_admin_can('stores') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_blocked is null or length(trim(coalesce(p_reason, ''))) not between 3 and 500 then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;
  update public.storepromo_products p
    set active = false, moderation_blocked = p_blocked
    where p.id = p_id and p.xmin::text = p_revision
      and p.moderation_blocked <> p_blocked and (p.active or p.moderation_blocked);
  if not found then
    raise exception 'stale_product' using errcode = '40001';
  end if;
  insert into public.storepromo_admin_audit(actor_id, action, subject_id, details)
  values (auth.uid(), case when p_blocked then 'product_block' else 'product_release' end,
    p_id, jsonb_build_object('reason', trim(p_reason), 'revision', p_revision));
end;
$$;

revoke all on function public.storepromo_admin_products(boolean,text),
  public.storepromo_moderate_product(uuid,text,boolean,text) from public, anon;
grant execute on function public.storepromo_admin_products(boolean,text),
  public.storepromo_moderate_product(uuid,text,boolean,text) to authenticated;
