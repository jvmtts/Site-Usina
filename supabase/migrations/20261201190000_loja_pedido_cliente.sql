begin;

-- Snapshot of who bought what and where to ship, frozen at checkout so later profile edits do not change the label.
alter table public.shop_orders
  add column customer_name text check (char_length(customer_name) <= 120),
  add column customer_email text check (char_length(customer_email) <= 254),
  add column shipping_address jsonb check (shipping_address is null or jsonb_typeof(shipping_address) = 'object'),
  add column shipping_service text check (shipping_service in ('PAC', 'SEDEX')),
  add column freight_cents integer check (freight_cents >= 0),
  add column items jsonb check (items is null or (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 40));

drop function public.shop_save_test_order(uuid, integer, text);

create function public.shop_save_test_order(p_order uuid, p_total integer, p_token text, p_details jsonb)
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

  if p_order is null or p_total is null or p_total <= 0 or jsonb_typeof(p_details) is distinct from 'object'
    or octet_length(p_details::text) > 32768 then
    raise invalid_parameter_value;
  end if;

  insert into public.shop_orders
    (id, user_id, reference, status, total_cents, customer_name, customer_email, shipping_address, shipping_service, freight_cents, items)
  values
    (p_order, owner_id, order_ref, 'paid', p_total, p_details->>'customerName', p_details->>'customerEmail',
     p_details->'shippingAddress', p_details->>'shippingService', (p_details->>'freightCents')::integer, p_details->'items')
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

revoke execute on function public.shop_save_test_order(uuid, integer, text, jsonb) from public, anon, authenticated;
grant execute on function public.shop_save_test_order(uuid, integer, text, jsonb) to authenticated;

-- The Portal functions return the new columns, so they are recreated with a wider row type.
drop function public.shop_portal_orders(text, text, text, timestamptz, uuid);
drop function public.shop_portal_progress(text, uuid, uuid, text, text, text, text);

create function public.shop_portal_orders(p_token text, p_status text, p_search text, p_before timestamptz, p_before_id uuid)
returns table (
  id uuid, reference text, status text, total_cents integer, tracking_code text, created_at timestamptz,
  customer_name text, customer_email text, shipping_address jsonb, shipping_service text, freight_cents integer, items jsonb
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform shop_private.check_portal_token(p_token);
  if (p_before is null) <> (p_before_id is null) or char_length(p_search) > 60 or
    (p_status is not null and p_status not in ('pending', 'paid', 'preparing', 'packed', 'shipped', 'delivered', 'cancelled')) then
    raise sqlstate 'PT400' using message = 'Filtros de pedidos inválidos.';
  end if;
  return query
    select o.id, o.reference, o.status, o.total_cents, o.tracking_code, o.created_at,
      o.customer_name, o.customer_email, o.shipping_address, o.shipping_service, o.freight_cents, o.items
    from public.shop_orders o
    where (p_status is null or o.status = p_status)
      and (p_search is null or strpos(lower(o.reference), lower(p_search)) > 0
        or strpos(lower(coalesce(o.customer_name, '')), lower(p_search)) > 0
        or strpos(lower(coalesce(o.customer_email, '')), lower(p_search)) > 0)
      and (p_before is null or (o.created_at, o.id) < (p_before, p_before_id))
    order by o.created_at desc, o.id desc
    limit 31;
end;
$$;

create function public.shop_portal_progress(
  p_token text, p_id uuid, p_actor uuid, p_expected_status text, p_expected_tracking text, p_next_status text, p_tracking text
)
returns table (
  id uuid, reference text, status text, total_cents integer, tracking_code text, created_at timestamptz,
  customer_name text, customer_email text, shipping_address jsonb, shipping_service text, freight_cents integer, items jsonb
)
language plpgsql security definer set search_path = '' as $$
declare
  saved public.shop_orders%rowtype;
  requested_tracking text;
  next_step text;
begin
  perform shop_private.check_portal_token(p_token);
  if p_id is null or p_actor is null or p_expected_status is null or p_next_status is null or
    p_next_status not in ('preparing', 'packed', 'shipped', 'delivered') then
    raise sqlstate 'PT400' using message = 'Etapa inválida.';
  end if;

  select o.* into saved from public.shop_orders o where o.id = p_id for update;
  if not found then raise sqlstate 'PT404' using message = 'Pedido não localizado.'; end if;

  requested_tracking := saved.tracking_code;
  if p_tracking is not null then
    if p_next_status not in ('shipped', 'delivered') or p_tracking !~ '^[A-Z]{2}[0-9]{9}[A-Z]{2}$' then
      raise sqlstate 'PT400' using message = 'Rastreio inválido.';
    end if;
    requested_tracking := p_tracking;
  end if;
  if p_next_status = 'shipped' and p_tracking is null then
    raise sqlstate 'PT400' using message = 'Informe o rastreio para registrar a postagem.';
  end if;

  if not (saved.status = p_next_status and saved.tracking_code is not distinct from requested_tracking) then
    if saved.status is distinct from p_expected_status or saved.tracking_code is distinct from p_expected_tracking then
      raise sqlstate 'PT409' using message = 'Pedido alterado por outra pessoa.';
    end if;

    next_step := case saved.status
      when 'paid' then 'preparing'
      when 'preparing' then 'packed'
      when 'packed' then 'shipped'
      when 'shipped' then 'delivered'
    end;
    if p_next_status is distinct from next_step and not
      (p_next_status = saved.status and saved.status in ('shipped', 'delivered') and p_tracking is not null) then
      raise sqlstate 'PT400' using message = 'Avance uma etapa por vez.';
    end if;

    insert into shop_private.order_history (order_id, portal_user_id, previous_status, next_status, changed_tracking)
    values (p_id, p_actor, saved.status, p_next_status, saved.tracking_code is distinct from requested_tracking);

    update public.shop_orders o set status = p_next_status, tracking_code = requested_tracking
    where o.id = p_id returning o.* into saved;
  end if;

  return query select saved.id, saved.reference, saved.status, saved.total_cents, saved.tracking_code, saved.created_at,
    saved.customer_name, saved.customer_email, saved.shipping_address, saved.shipping_service, saved.freight_cents, saved.items;
end;
$$;

revoke all on function public.shop_portal_orders(text, text, text, timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.shop_portal_orders(text, text, text, timestamptz, uuid) to anon;
grant execute on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) to anon;

commit;
