begin;

-- Run by the 15-minute job: closes checkouts that never reached Mercado Pago and lists the orders whose payment
-- or Conta Azul sale still needs checking, so nothing depends on the customer coming back to the site.
create function public.shop_checkout_housekeeping(p_token text)
returns table (payment_id text)
language plpgsql security definer set search_path = '' as $$
begin
  perform shop_private.check_checkout_token(p_token);

  with stale as (
    update public.shop_orders o set status = 'cancelled'
    where o.status = 'pending' and o.payment_id is null and o.reference like 'US-%'
      and o.created_at < now() - interval '1 hour'
    returning o.id
  )
  delete from shop_private.stock_reservations r using stale where r.order_id = stale.id;

  return query
    select o.payment_id from public.shop_orders o
    where o.payment_id like 'ORD%' and o.reference like 'US-%' and o.created_at > now() - interval '3 days'
      and (o.status = 'pending' or (o.status <> 'cancelled' and o.erp_sale_id is null))
    order by o.created_at
    limit 20;
end;
$$;
revoke all on function public.shop_checkout_housekeeping(text) from public, anon, authenticated;
grant execute on function public.shop_checkout_housekeeping(text) to anon;

commit;
