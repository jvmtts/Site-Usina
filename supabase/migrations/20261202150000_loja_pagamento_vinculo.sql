begin;

-- Stores the Mercado Pago order id right after checkout, so the site can check the payment without the webhook.
create function public.shop_attach_payment(p_token text, p_order uuid, p_payment_id text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform shop_private.check_checkout_token(p_token);
  if p_order is null or p_payment_id !~ '^[A-Za-z0-9]{1,40}$' then
    raise invalid_parameter_value;
  end if;
  update public.shop_orders set payment_id = p_payment_id
  where id = p_order and status = 'pending' and payment_id is null;
end;
$$;
revoke all on function public.shop_attach_payment(text, uuid, text) from public, anon, authenticated;
grant execute on function public.shop_attach_payment(text, uuid, text) to anon;

commit;
