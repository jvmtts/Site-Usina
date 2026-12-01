begin;

create table shop_private.checkout_test_credentials (
  singleton boolean primary key default true check (singleton),
  token_hash bytea not null check (octet_length(token_hash) = 32)
);

create function public.shop_save_test_order(p_order uuid, p_total integer, p_token text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  order_ref text := 'TESTE-' || upper(p_order::text);
  saved_reference text;
begin
  if owner_id is null or p_token is null or char_length(p_token) not between 43 and 128
    or not exists (
      select 1 from shop_private.checkout_test_credentials
      where token_hash = sha256(convert_to(p_token, 'UTF8'))
    ) then
    raise insufficient_privilege;
  end if;

  if p_order is null or p_total is null or p_total <= 0 then
    raise invalid_parameter_value;
  end if;

  insert into public.shop_orders (id, user_id, reference, status, total_cents)
  values (p_order, owner_id, order_ref, 'paid', p_total)
  on conflict (id) do nothing
  returning reference into saved_reference;

  if not found then
    select o.reference into saved_reference from public.shop_orders o
    where o.id = p_order and o.user_id = owner_id and o.reference = order_ref;
    if not found then
      raise insufficient_privilege;
    end if;
  end if;

  return saved_reference;
end;
$$;

revoke all on shop_private.checkout_test_credentials from public, anon, authenticated;
revoke execute on function public.shop_save_test_order(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.shop_save_test_order(uuid, integer, text) to authenticated;

commit;
