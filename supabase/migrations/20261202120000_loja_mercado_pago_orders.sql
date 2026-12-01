begin;

-- Checkout Pro now runs on the Orders API, whose ids are alphanumeric (e.g. ORDTST01K...), not numeric payment ids.
create or replace function public.shop_settle_order(p_token text, p_order uuid, p_payment_id text, p_status text, p_amount_cents integer)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  saved public.shop_orders%rowtype;
begin
  perform shop_private.check_checkout_token(p_token);
  if p_order is null or p_payment_id !~ '^[A-Za-z0-9]{1,40}$' or p_status not in ('paid', 'cancelled') or p_amount_cents is null then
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

commit;
