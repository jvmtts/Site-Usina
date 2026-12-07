begin;

-- High-value orders (above R$ 6.000) wait for the team before payment: they are created in 'review', the team approves
-- (back to 'pending', with approved_at) or rejects ('cancelled') in the Portal, and only then the customer pays.
alter table public.shop_orders drop constraint shop_orders_status_check;
alter table public.shop_orders add constraint shop_orders_status_check
  check (status in ('review','pending','paid','preparing','packed','shipped','delivered','cancelled'));
alter table public.shop_orders add column approved_at timestamptz;

-- Orders in review hold their units for 3 days; an approval gives the customer 2 more days to pay.
drop function public.shop_create_order(uuid, integer, text, jsonb, jsonb);
create function public.shop_create_order(p_order uuid, p_total integer, p_token text, p_details jsonb, p_stock jsonb,
  p_review boolean default false)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  line record;
  held integer;
  saved_reference text;
begin
  perform shop_private.check_checkout_token(p_token);
  if jsonb_typeof(p_stock) is distinct from 'array' or jsonb_array_length(p_stock) not between 1 and 40 or p_review is null then
    raise invalid_parameter_value;
  end if;

  -- One lock per ERP product, taken in a fixed order, so two buyers of the last unit are served one at a time.
  for line in
    select s.erp_id, s.quantity, s.available
    from jsonb_to_recordset(p_stock) as s(erp_id text, quantity integer, available integer)
    order by s.erp_id
  loop
    if line.erp_id is null or line.quantity is null or line.quantity < 1 or line.available is null then
      raise invalid_parameter_value;
    end if;
    perform pg_advisory_xact_lock(hashtextextended('stock:' || line.erp_id, 0));
    select coalesce(sum(r.quantity), 0) into held
    from shop_private.stock_reservations r
    where r.erp_id = line.erp_id and r.order_id <> p_order and (r.expires_at is null or r.expires_at > now());
    if line.available - held < line.quantity then
      raise sqlstate 'PT409' using message = 'Estoque insuficiente.';
    end if;
  end loop;

  saved_reference := shop_private.insert_order(auth.uid(), p_order, 'US-' || upper(left(replace(p_order::text, '-', ''), 10)),
    case when p_review then 'review' else 'pending' end, p_total, p_details);

  delete from shop_private.stock_reservations where order_id = p_order;
  insert into shop_private.stock_reservations (order_id, erp_id, quantity, expires_at)
  select p_order, s.erp_id, s.quantity, now() + case when p_review then interval '3 days' else interval '35 minutes' end
  from jsonb_to_recordset(p_stock) as s(erp_id text, quantity integer);
  return saved_reference;
end;
$$;
revoke all on function public.shop_create_order(uuid, integer, text, jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.shop_create_order(uuid, integer, text, jsonb, jsonb, boolean) to authenticated;

-- An approved order may get a new Mercado Pago checkout when the previous one expired.
create or replace function public.shop_attach_payment(p_token text, p_order uuid, p_payment_id text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform shop_private.check_checkout_token(p_token);
  if p_order is null or p_payment_id !~ '^[A-Za-z0-9]{1,40}$' then
    raise invalid_parameter_value;
  end if;
  update public.shop_orders set payment_id = p_payment_id
  where id = p_order and status = 'pending' and (payment_id is null or approved_at is not null);
end;
$$;

create or replace function public.shop_settle_order(p_token text, p_order uuid, p_payment_id text, p_status text, p_amount_cents integer)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  saved public.shop_orders%rowtype;
begin
  perform shop_private.check_checkout_token(p_token);
  if p_order is null or p_payment_id !~ '^[A-Za-z0-9]{1,40}$' or p_status not in ('paid', 'cancelled', 'refunded')
    or p_amount_cents is null then
    raise invalid_parameter_value;
  end if;

  select o.* into saved from public.shop_orders o where o.id = p_order for update;
  if not found then raise no_data_found; end if;

  if p_status = 'refunded' then
    if saved.status not in ('paid', 'preparing', 'packed', 'shipped', 'delivered') then return saved.status; end if;
    update public.shop_orders set status = 'cancelled', payment_id = p_payment_id,
      erp_error = left('Pagamento devolvido ao cliente no Mercado Pago (estorno ou contestação). Não envie o pedido.' ||
        case when saved.erp_sale_number is not null
          then ' Cancele a venda nº ' || saved.erp_sale_number || ' no Conta Azul e volte o estoque.' else '' end, 500)
    where id = p_order;
    delete from shop_private.stock_reservations where order_id = p_order;
    return 'refunded';
  end if;

  -- An approved order whose checkout expired stays open, so the customer can pay again without a new review.
  if p_status = 'cancelled' and saved.status = 'pending' and saved.approved_at > now() - interval '2 days' then
    update public.shop_orders set payment_id = null where id = p_order and payment_id = p_payment_id;
    return 'pending';
  end if;

  -- Only an order closed before any sale existed can turn paid again (never one the team cancelled after the sale).
  if not (saved.status = 'pending' or (saved.status = 'cancelled' and p_status = 'paid' and saved.erp_sale_id is null))
  then return saved.status; end if;
  if p_status = 'paid' and p_amount_cents <> saved.total_cents then
    raise sqlstate 'PT409' using message = 'Valor pago diferente do pedido.';
  end if;

  update public.shop_orders set status = p_status, payment_id = p_payment_id where id = p_order;
  if p_status = 'paid' then
    perform shop_private.clear_bought_lines(saved.user_id, saved.items);
    -- A late approval has no hold left; the Conta Azul sale still lowers the stock.
    update shop_private.stock_reservations set expires_at = null where order_id = p_order;
  else
    delete from shop_private.stock_reservations where order_id = p_order;
  end if;
  return p_status;
end;
$$;

create or replace function public.shop_checkout_housekeeping(p_token text)
returns table (payment_id text)
language plpgsql security definer set search_path = '' as $$
begin
  perform shop_private.check_checkout_token(p_token);

  -- Checkouts that never reached Mercado Pago close after 1 hour; approved orders after 2 days without payment;
  -- orders nobody reviewed after 7 days.
  with stale as (
    update public.shop_orders o set status = 'cancelled'
    where o.reference like 'US-%' and (
      (o.status = 'pending' and o.payment_id is null and o.approved_at is null and o.created_at < now() - interval '1 hour')
      or (o.status = 'pending' and o.payment_id is null and o.approved_at < now() - interval '2 days')
      or (o.status = 'review' and o.created_at < now() - interval '7 days'))
    returning o.id
  )
  delete from shop_private.stock_reservations r using stale where r.order_id = stale.id;

  return query
    select o.payment_id from public.shop_orders o
    where o.payment_id like 'ORD%' and o.reference like 'US-%' and o.created_at > now() - interval '9 days'
      and (o.status = 'pending' or (o.status <> 'cancelled' and o.erp_sale_id is null))
    order by o.created_at
    limit 20;
end;
$$;

drop function public.shop_portal_orders(text, text, text, timestamptz, uuid);
drop function public.shop_portal_progress(text, uuid, uuid, text, text, text, text);

create function public.shop_portal_orders(p_token text, p_status text, p_search text, p_before timestamptz, p_before_id uuid)
returns table (
  id uuid, reference text, status text, total_cents integer, tracking_code text, created_at timestamptz,
  customer_name text, customer_email text, shipping_address jsonb, shipping_service text, freight_cents integer, items jsonb,
  customer_cpf text, erp_sale_number bigint, erp_error text, approved_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform shop_private.check_portal_token(p_token);
  if (p_before is null) <> (p_before_id is null) or char_length(p_search) > 60 or
    (p_status is not null and p_status not in
      ('active', 'review', 'pending', 'paid', 'preparing', 'packed', 'shipped', 'delivered', 'cancelled')) then
    raise sqlstate 'PT400' using message = 'Filtros de pedidos inválidos.';
  end if;
  return query
    select o.id, o.reference, o.status, o.total_cents, o.tracking_code, o.created_at,
      o.customer_name, o.customer_email, o.shipping_address, o.shipping_service, o.freight_cents, o.items, o.customer_cpf,
      o.erp_sale_number, o.erp_error, o.approved_at
    from public.shop_orders o
    where (p_status is null or o.status = p_status or (p_status = 'active' and o.status in ('paid', 'preparing', 'packed', 'shipped')))
      and (p_search is null or strpos(lower(o.reference), lower(p_search)) > 0
        or strpos(lower(coalesce(o.customer_name, '')), lower(p_search)) > 0
        or strpos(lower(coalesce(o.customer_email, '')), lower(p_search)) > 0
        or (p_search ~ '^[0-9][0-9.\- ]{2,}$' and strpos(coalesce(o.customer_cpf, ''), regexp_replace(p_search, '\D', '', 'g')) > 0))
      and (p_before is null or (o.created_at, o.id) < (p_before, p_before_id))
    order by o.created_at desc, o.id desc
    limit 31;
end;
$$;

-- Besides the shipping steps, the team approves ('review' -> 'pending') or rejects ('review' -> 'cancelled') an order.
create function public.shop_portal_progress(
  p_token text, p_id uuid, p_actor uuid, p_expected_status text, p_expected_tracking text, p_next_status text, p_tracking text
)
returns table (
  id uuid, reference text, status text, total_cents integer, tracking_code text, created_at timestamptz,
  customer_name text, customer_email text, shipping_address jsonb, shipping_service text, freight_cents integer, items jsonb,
  customer_cpf text, erp_sale_number bigint, erp_error text, approved_at timestamptz
)
language plpgsql security definer set search_path = '' as $$
declare
  saved public.shop_orders%rowtype;
  requested_tracking text;
  next_step text;
  review_step boolean;
begin
  perform shop_private.check_portal_token(p_token);
  if p_id is null or p_actor is null or p_expected_status is null or p_next_status is null or
    p_next_status not in ('pending', 'cancelled', 'preparing', 'packed', 'shipped', 'delivered') then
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

    review_step := saved.status = 'review' and p_next_status in ('pending', 'cancelled');
    next_step := case saved.status
      when 'paid' then 'preparing'
      when 'preparing' then 'packed'
      when 'packed' then 'shipped'
      when 'shipped' then 'delivered'
    end;
    if not review_step and p_next_status is distinct from next_step and not
      (p_next_status = saved.status and saved.status in ('shipped', 'delivered') and p_tracking is not null) then
      raise sqlstate 'PT400' using message = 'Avance uma etapa por vez.';
    end if;

    insert into shop_private.order_history (order_id, portal_user_id, previous_status, next_status, changed_tracking)
    values (p_id, p_actor, saved.status, p_next_status, saved.tracking_code is distinct from requested_tracking);

    update public.shop_orders o set status = p_next_status, tracking_code = requested_tracking,
      approved_at = case when review_step and p_next_status = 'pending' then now() else o.approved_at end
    where o.id = p_id returning o.* into saved;

    if review_step and p_next_status = 'pending' then
      update shop_private.stock_reservations set expires_at = now() + interval '2 days' where order_id = p_id;
    elsif review_step then
      delete from shop_private.stock_reservations where order_id = p_id;
    end if;
  end if;

  return query select saved.id, saved.reference, saved.status, saved.total_cents, saved.tracking_code, saved.created_at,
    saved.customer_name, saved.customer_email, saved.shipping_address, saved.shipping_service, saved.freight_cents, saved.items,
    saved.customer_cpf, saved.erp_sale_number, saved.erp_error, saved.approved_at;
end;
$$;

revoke all on function public.shop_portal_orders(text, text, text, timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.shop_portal_orders(text, text, text, timestamptz, uuid) to anon;
grant execute on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) to anon;

commit;
