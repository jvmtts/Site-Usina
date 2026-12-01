begin;

alter table public.shop_orders
  add column customer_cpf text check (customer_cpf ~ '^[0-9]{11}$'),
  add column payment_id text check (char_length(payment_id) <= 40);

-- Only the site server knows this token, so a customer cannot create or settle orders with prices of their choosing.
create table shop_private.checkout_credentials (
  singleton boolean primary key default true check (singleton),
  token_hash bytea not null check (octet_length(token_hash) = 32)
);
revoke all on shop_private.checkout_credentials from public, anon, authenticated;

create function shop_private.check_checkout_token(p_token text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43,128}$' or not exists (
    select 1 from shop_private.checkout_credentials c
    where c.singleton and c.token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8'))
  ) then
    raise insufficient_privilege;
  end if;
end;
$$;
revoke all on function shop_private.check_checkout_token(text) from public, anon, authenticated;

-- Both test and real orders store the same customer snapshot.
create function shop_private.insert_order(p_owner uuid, p_order uuid, p_reference text, p_status text, p_total integer, p_details jsonb)
returns text
language plpgsql set search_path = '' as $$
declare
  saved_reference text;
begin
  if p_owner is null then raise insufficient_privilege; end if;
  if p_order is null or p_total is null or p_total <= 0 or jsonb_typeof(p_details) is distinct from 'object'
    or octet_length(p_details::text) > 32768 then
    raise invalid_parameter_value;
  end if;

  insert into public.shop_orders
    (id, user_id, reference, status, total_cents, customer_name, customer_email, customer_cpf, shipping_address,
     shipping_service, freight_cents, items)
  values
    (p_order, p_owner, p_reference, p_status, p_total, p_details->>'customerName', p_details->>'customerEmail',
     p_details->>'customerCpf', p_details->'shippingAddress', p_details->>'shippingService',
     (p_details->>'freightCents')::integer, p_details->'items')
  on conflict (id) do nothing
  returning reference into saved_reference;

  if not found then
    select o.reference into saved_reference from public.shop_orders o
    where o.id = p_order and o.user_id = p_owner and o.reference = p_reference;
    if not found then raise insufficient_privilege; end if;
  end if;
  return saved_reference;
end;
$$;
revoke all on function shop_private.insert_order(uuid, uuid, text, text, integer, jsonb) from public, anon, authenticated;

create or replace function public.shop_save_test_order(p_order uuid, p_total integer, p_token text, p_details jsonb)
returns text
language plpgsql security definer set search_path = '' as $$
begin
  if p_token is null or char_length(p_token) not between 43 and 128 or not exists (
    select 1 from shop_private.checkout_test_credentials
    where token_hash = sha256(convert_to(p_token, 'UTF8'))
  ) then
    raise insufficient_privilege;
  end if;
  return shop_private.insert_order(auth.uid(), p_order, 'TESTE-' || upper(p_order::text), 'paid', p_total, p_details);
end;
$$;

create function public.shop_create_order(p_order uuid, p_total integer, p_token text, p_details jsonb)
returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform shop_private.check_checkout_token(p_token);
  return shop_private.insert_order(auth.uid(), p_order, 'US-' || upper(left(replace(p_order::text, '-', ''), 10)),
    'pending', p_total, p_details);
end;
$$;
revoke all on function public.shop_create_order(uuid, integer, text, jsonb) from public, anon, authenticated;
grant execute on function public.shop_create_order(uuid, integer, text, jsonb) to authenticated;

-- Called by the payment webhook after the server re-read the payment from Mercado Pago.
create function public.shop_settle_order(p_token text, p_order uuid, p_payment_id text, p_status text, p_amount_cents integer)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  saved public.shop_orders%rowtype;
begin
  perform shop_private.check_checkout_token(p_token);
  if p_order is null or p_payment_id !~ '^[0-9]{1,40}$' or p_status not in ('paid', 'cancelled') or p_amount_cents is null then
    raise invalid_parameter_value;
  end if;

  select o.* into saved from public.shop_orders o where o.id = p_order for update;
  if not found then raise no_data_found; end if;
  if saved.status <> 'pending' then return saved.status; end if;
  if p_status = 'paid' and p_amount_cents <> saved.total_cents then
    raise sqlstate 'PT409' using message = 'Valor pago diferente do pedido.';
  end if;

  update public.shop_orders set status = p_status, payment_id = p_payment_id where id = p_order;
  return p_status;
end;
$$;
revoke all on function public.shop_settle_order(text, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.shop_settle_order(text, uuid, text, text, integer) to anon;

-- The Portal also shows the CPF, so its functions return one more column.
drop function public.shop_portal_orders(text, text, text, timestamptz, uuid);
drop function public.shop_portal_progress(text, uuid, uuid, text, text, text, text);

create function public.shop_portal_orders(p_token text, p_status text, p_search text, p_before timestamptz, p_before_id uuid)
returns table (
  id uuid, reference text, status text, total_cents integer, tracking_code text, created_at timestamptz,
  customer_name text, customer_email text, shipping_address jsonb, shipping_service text, freight_cents integer, items jsonb,
  customer_cpf text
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
      o.customer_name, o.customer_email, o.shipping_address, o.shipping_service, o.freight_cents, o.items, o.customer_cpf
    from public.shop_orders o
    where (p_status is null or o.status = p_status)
      and (p_search is null or strpos(lower(o.reference), lower(p_search)) > 0
        or strpos(lower(coalesce(o.customer_name, '')), lower(p_search)) > 0
        or strpos(lower(coalesce(o.customer_email, '')), lower(p_search)) > 0
        or (p_search ~ '^[0-9][0-9.\- ]{2,}$' and strpos(coalesce(o.customer_cpf, ''), regexp_replace(p_search, '\D', '', 'g')) > 0))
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
  customer_name text, customer_email text, shipping_address jsonb, shipping_service text, freight_cents integer, items jsonb,
  customer_cpf text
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
    saved.customer_name, saved.customer_email, saved.shipping_address, saved.shipping_service, saved.freight_cents, saved.items,
    saved.customer_cpf;
end;
$$;

revoke all on function public.shop_portal_orders(text, text, text, timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.shop_portal_orders(text, text, text, timestamptz, uuid) to anon;
grant execute on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) to anon;

commit;
