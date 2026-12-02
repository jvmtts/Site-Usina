begin;

alter table public.shop_cart add column saved_item jsonb
  check (saved_item is null or (jsonb_typeof(saved_item) = 'object' and char_length(saved_item::text) <= 2500));

create or replace function public.shop_merge_cart(lines jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise insufficient_privilege;
  end if;
  if jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) > 100 then
    raise invalid_parameter_value;
  end if;
  if exists (
    select from jsonb_to_recordset(lines) as entry(product_id text, option_id text, quantity smallint)
    where entry.quantity is null or entry.quantity not between 1 and 99
  ) then
    raise invalid_parameter_value;
  end if;

  insert into public.shop_cart (user_id, product_id, option_id, quantity, saved_item)
  select owner_id, entry.product_id, coalesce(entry.option_id, ''), max(entry.quantity),
    (array_agg(entry.saved_item order by entry.quantity desc, entry.saved_item::text)
      filter (where entry.saved_item is not null))[1]
  from jsonb_to_recordset(lines) as entry(product_id text, option_id text, quantity smallint, saved_item jsonb)
  group by entry.product_id, coalesce(entry.option_id, '')
  order by entry.product_id, coalesce(entry.option_id, '')
  on conflict (user_id, product_id, option_id) do update
  set quantity = greatest(shop_cart.quantity, excluded.quantity),
      saved_item = coalesce(shop_cart.saved_item, excluded.saved_item);
end;
$$;

notify pgrst, 'reload schema';
commit;
