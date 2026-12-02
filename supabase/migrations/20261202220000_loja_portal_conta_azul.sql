begin;

-- The Portal shows the Conta Azul sale of each order and opens on the orders the team still has to work on
-- ('active' = paid up to shipped).
drop function public.shop_portal_orders(text, text, text, timestamptz, uuid);
drop function public.shop_portal_progress(text, uuid, uuid, text, text, text, text);

create function public.shop_portal_orders(p_token text, p_status text, p_search text, p_before timestamptz, p_before_id uuid)
returns table (
  id uuid, reference text, status text, total_cents integer, tracking_code text, created_at timestamptz,
  customer_name text, customer_email text, shipping_address jsonb, shipping_service text, freight_cents integer, items jsonb,
  customer_cpf text, erp_sale_number bigint, erp_error text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform shop_private.check_portal_token(p_token);
  if (p_before is null) <> (p_before_id is null) or char_length(p_search) > 60 or
    (p_status is not null and p_status not in ('active', 'pending', 'paid', 'preparing', 'packed', 'shipped', 'delivered', 'cancelled')) then
    raise sqlstate 'PT400' using message = 'Filtros de pedidos inválidos.';
  end if;
  return query
    select o.id, o.reference, o.status, o.total_cents, o.tracking_code, o.created_at,
      o.customer_name, o.customer_email, o.shipping_address, o.shipping_service, o.freight_cents, o.items, o.customer_cpf,
      o.erp_sale_number, o.erp_error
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

create function public.shop_portal_progress(
  p_token text, p_id uuid, p_actor uuid, p_expected_status text, p_expected_tracking text, p_next_status text, p_tracking text
)
returns table (
  id uuid, reference text, status text, total_cents integer, tracking_code text, created_at timestamptz,
  customer_name text, customer_email text, shipping_address jsonb, shipping_service text, freight_cents integer, items jsonb,
  customer_cpf text, erp_sale_number bigint, erp_error text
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
    saved.customer_cpf, saved.erp_sale_number, saved.erp_error;
end;
$$;

revoke all on function public.shop_portal_orders(text, text, text, timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.shop_portal_orders(text, text, text, timestamptz, uuid) to anon;
grant execute on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) to anon;

commit;
