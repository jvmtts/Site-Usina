begin;

-- The Portal may mark a packed order as delivered without a tracking code. Only that step changes; the signature is
-- the same, so the grants stay.
create or replace function public.shop_portal_progress(
  p_token text, p_id uuid, p_actor uuid, p_expected_status text, p_expected_tracking text, p_next_status text, p_tracking text
)
returns table (
  id uuid, reference text, status text, total_cents integer, tracking_code text, created_at timestamptz,
  customer_name text, customer_email text, shipping_address jsonb, shipping_service text, freight_cents integer, items jsonb,
  customer_cpf text, erp_sale_number bigint, erp_error text, approved_at timestamptz,
  coupon_code text, discount_cents integer, freight_discount_cents integer, coupon_over_limit boolean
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

    -- review -> pending approves; review or pending (not paid yet) -> cancelled rejects or cancels and frees the stock.
    review_step := (saved.status = 'review' and p_next_status in ('pending', 'cancelled'))
      or (saved.status = 'pending' and p_next_status = 'cancelled');
    next_step := case saved.status
      when 'paid' then 'preparing'
      when 'preparing' then 'packed'
      when 'packed' then 'shipped'
      when 'shipped' then 'delivered'
    end;
    -- packed -> delivered closes an order whose tracking code was lost; it never passes through shipped, so no e-mail.
    if not review_step and p_next_status is distinct from next_step and not
      (saved.status = 'packed' and p_next_status = 'delivered') and not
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
      delete from shop_private.coupon_uses where order_id = p_id;
    end if;
  end if;

  return query select saved.id, saved.reference, saved.status, saved.total_cents, saved.tracking_code, saved.created_at,
    saved.customer_name, saved.customer_email, saved.shipping_address, saved.shipping_service, saved.freight_cents, saved.items,
    saved.customer_cpf, saved.erp_sale_number, saved.erp_error, saved.approved_at,
    saved.coupon_code, saved.discount_cents, saved.freight_discount_cents, saved.coupon_over_limit;
end;
$$;

commit;
