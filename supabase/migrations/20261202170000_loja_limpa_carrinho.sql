begin;

-- Once an order is paid, the lines it bought leave the customer's cart; failed or cancelled payments keep the cart.
create function shop_private.clear_bought_lines(p_owner uuid, p_items jsonb)
returns void
language sql set search_path = '' as $$
  delete from public.shop_cart c
  using jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as item
  where c.user_id = p_owner
    and c.product_id = item->>'productId'
    and c.option_id = coalesce(item->>'optionId', '');
$$;
revoke all on function shop_private.clear_bought_lines(uuid, jsonb) from public, anon, authenticated;

create or replace function public.shop_save_test_order(p_order uuid, p_total integer, p_token text, p_details jsonb)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  saved_reference text;
begin
  if p_token is null or char_length(p_token) not between 43 and 128 or not exists (
    select 1 from shop_private.checkout_test_credentials
    where token_hash = sha256(convert_to(p_token, 'UTF8'))
  ) then
    raise insufficient_privilege;
  end if;
  saved_reference := shop_private.insert_order(auth.uid(), p_order, 'TESTE-' || upper(p_order::text), 'paid', p_total, p_details);
  perform shop_private.clear_bought_lines(auth.uid(), p_details->'items');
  return saved_reference;
end;
$$;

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
  if p_status = 'paid' then
    perform shop_private.clear_bought_lines(saved.user_id, saved.items);
  end if;
  return p_status;
end;
$$;

commit;
