begin;

alter table public.shop_orders
  add column erp_sale_id text check (char_length(erp_sale_id) <= 64),
  add column erp_sale_number bigint,
  add column erp_claimed_at timestamptz,
  add column erp_error text check (char_length(erp_error) <= 500);

-- Units held for an order while the customer pays. A null expiry means the order is paid and the hold lasts until
-- the sale is registered in Conta Azul (which then lowers the ERP balance itself).
create table shop_private.stock_reservations (
  order_id uuid not null references public.shop_orders(id) on delete cascade,
  erp_id text not null check (char_length(erp_id) between 1 and 64),
  quantity integer not null check (quantity between 1 and 999),
  expires_at timestamptz,
  primary key (order_id, erp_id)
);
alter table shop_private.stock_reservations enable row level security;
revoke all on shop_private.stock_reservations from public, anon, authenticated;
create index stock_reservations_erp on shop_private.stock_reservations (erp_id);

drop function public.shop_create_order(uuid, integer, text, jsonb);

-- p_stock: [{ "erpId": "...", "quantity": 2, "available": 5 }] with the balance the server just read from Conta Azul.
create function public.shop_create_order(p_order uuid, p_total integer, p_token text, p_details jsonb, p_stock jsonb)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  line record;
  held integer;
  saved_reference text;
begin
  perform shop_private.check_checkout_token(p_token);
  if jsonb_typeof(p_stock) is distinct from 'array' or jsonb_array_length(p_stock) not between 1 and 40 then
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
    'pending', p_total, p_details);

  delete from shop_private.stock_reservations where order_id = p_order;
  insert into shop_private.stock_reservations (order_id, erp_id, quantity, expires_at)
  select p_order, s.erp_id, s.quantity, now() + interval '35 minutes'
  from jsonb_to_recordset(p_stock) as s(erp_id text, quantity integer);
  return saved_reference;
end;
$$;
revoke all on function public.shop_create_order(uuid, integer, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.shop_create_order(uuid, integer, text, jsonb, jsonb) to authenticated;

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
    update shop_private.stock_reservations set expires_at = null where order_id = p_order;
  else
    delete from shop_private.stock_reservations where order_id = p_order;
  end if;
  return p_status;
end;
$$;

-- Hands a paid order to one worker for the ERP sale; another caller gets null for 10 minutes, so no duplicate sale.
create function public.shop_claim_erp(p_token text, p_order uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved public.shop_orders%rowtype;
begin
  perform shop_private.check_checkout_token(p_token);
  update public.shop_orders o set erp_claimed_at = now()
  where o.id = p_order and o.erp_sale_id is null and o.reference like 'US-%'
    and o.status in ('paid', 'preparing', 'packed', 'shipped', 'delivered')
    and (o.erp_claimed_at is null or o.erp_claimed_at < now() - interval '10 minutes')
  returning o.* into saved;
  if not found then return null; end if;
  return to_jsonb(saved) - 'user_id';
end;
$$;
revoke all on function public.shop_claim_erp(text, uuid) from public, anon, authenticated;
grant execute on function public.shop_claim_erp(text, uuid) to anon;

create function public.shop_finish_erp(p_token text, p_order uuid, p_sale_id text, p_sale_number bigint, p_error text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform shop_private.check_checkout_token(p_token);
  if p_sale_id is not null then
    update public.shop_orders set erp_sale_id = p_sale_id, erp_sale_number = p_sale_number, erp_error = null
    where id = p_order and erp_sale_id is null;
    delete from shop_private.stock_reservations where order_id = p_order;
  else
    update public.shop_orders set erp_error = left(p_error, 500), erp_claimed_at = null
    where id = p_order and erp_sale_id is null;
  end if;
end;
$$;
revoke all on function public.shop_finish_erp(text, uuid, text, bigint, text) from public, anon, authenticated;
grant execute on function public.shop_finish_erp(text, uuid, text, bigint, text) to anon;

commit;
