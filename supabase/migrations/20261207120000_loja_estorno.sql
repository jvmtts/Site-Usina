begin;

-- Two fixes to the payment outcome:
-- * a payment approved after the order was closed (late approval) still makes the order paid: the money was taken;
-- * a refund or a lost chargeback cancels the order and leaves a note for the team in the Portal.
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

commit;
