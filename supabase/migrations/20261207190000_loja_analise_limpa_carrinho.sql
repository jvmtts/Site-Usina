begin;

create or replace function public.shop_create_order(p_order uuid, p_total integer, p_token text, p_details jsonb, p_stock jsonb,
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
  -- An order sent for review leaves the cart right away, so the customer does not send it again; the payment comes
  -- from Meus pedidos once the team approves it.
  if p_review then
    perform shop_private.clear_bought_lines(auth.uid(), p_details->'items');
  end if;
  return saved_reference;
end;
$$;
commit;
