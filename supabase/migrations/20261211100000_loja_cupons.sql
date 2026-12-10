begin;

-- Discount coupons. The team manages them in the Portal; the site server validates them at every step and the
-- order keeps one use per coupon ('held' while unpaid, 'used' once paid; deleted when the order is cancelled).
create table shop_private.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9-]{3,30}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null check (kind in ('cart', 'products', 'shipping')),
  value_type text,
  value integer,
  product_ids text[],
  -- Filled by the Portal on save, for the "Este cupom vale para: …" refusal.
  product_names text[],
  includes_shipping boolean not null default false,
  max_uses integer check (max_uses > 0),
  bound_email text check (bound_email = lower(bound_email) and char_length(bound_email) between 3 and 254),
  bound_cpf text check (bound_cpf ~ '^[0-9]{11}$'),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid not null,
  check (coalesce(case when kind = 'shipping' then value_type is null and value is null
    else (value_type = 'percent' and value between 1 and 100) or (value_type = 'fixed' and value between 1 and 100000000) end,
    false)),
  check ((kind = 'products') = (product_ids is not null and cardinality(product_ids) between 1 and 100)),
  check (cardinality(product_names) is not distinct from cardinality(product_ids)),
  check (kind = 'products' or not includes_shipping),
  check ((bound_email is null) = (bound_cpf is null)),
  check (starts_at is null or ends_at is null or starts_at < ends_at)
);

create table shop_private.coupon_uses (
  order_id uuid primary key references public.shop_orders(id) on delete cascade,
  coupon_id uuid not null references shop_private.coupons(id),
  user_id uuid not null,
  cpf text check (cpf ~ '^[0-9]{11}$'),
  state text not null check (state in ('held', 'used')),
  created_at timestamptz not null default now()
);
create index coupon_uses_coupon on shop_private.coupon_uses (coupon_id);

-- Unknown codes typed by each account, for the 10-in-10-minutes limit against guessing.
create table shop_private.coupon_attempts (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index coupon_attempts_user on shop_private.coupon_attempts (user_id, at);

alter table shop_private.coupons enable row level security;
alter table shop_private.coupon_uses enable row level security;
alter table shop_private.coupon_attempts enable row level security;
revoke all on shop_private.coupons, shop_private.coupon_uses, shop_private.coupon_attempts from public, anon, authenticated;

-- The coupon the customer chose, kept with the account's cart until payment.
create table public.shop_cart_coupon (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9-]{3,30}$'),
  updated_at timestamptz not null default now()
);
alter table public.shop_cart_coupon enable row level security;
create policy shop_cart_coupon_owner on public.shop_cart_coupon for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.shop_cart_coupon from public, anon, authenticated;
grant select, insert, update, delete on public.shop_cart_coupon to authenticated;

-- total_cents = items - discount_cents + freight_cents - freight_discount_cents.
alter table public.shop_orders
  add column coupon_code text check (coupon_code ~ '^[A-Z0-9-]{3,30}$'),
  add column discount_cents integer not null default 0 check (discount_cents >= 0),
  add column freight_discount_cents integer not null default 0 check (freight_discount_cents >= 0),
  add column coupon_over_limit boolean not null default false;

-- Every refusal rule for one coupon. Returns null when the code does not exist or is off. Left out of the counts:
-- p_order (a retried order does not refuse itself) and the caller's own held uses on unpaid orders (a customer who
-- left Mercado Pago can start again; shop_create_order moves that use to the new order).
create function shop_private.usable_coupon(p_code text, p_user uuid, p_email text, p_cpf text, p_order uuid)
returns shop_private.coupons
language plpgsql stable set search_path = '' as $$
declare
  chosen shop_private.coupons%rowtype;
  digits_cpf text := nullif(regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g'), '');
begin
  if p_user is null then
    raise sqlstate 'PT422' using message = 'Entre na sua conta para usar um cupom.';
  end if;
  select c.* into chosen from shop_private.coupons c where c.code = upper(btrim(p_code)) and c.active;
  if not found then return null; end if;

  if chosen.starts_at > now() then
    raise sqlstate 'PT422' using message = 'Este cupom ainda não começou.';
  end if;
  if chosen.ends_at <= now() then
    raise sqlstate 'PT422' using message = 'Este cupom expirou.';
  end if;
  if chosen.bound_email is not null and (lower(btrim(coalesce(p_email, ''))) <> chosen.bound_email
    or digits_cpf is distinct from chosen.bound_cpf) then
    raise sqlstate 'PT422' using message = 'Este cupom é de outra pessoa.';
  end if;
  if chosen.bound_email is null and exists (
    select 1 from shop_private.coupon_uses u
    where u.coupon_id = chosen.id and u.order_id is distinct from p_order and (u.user_id = p_user or u.cpf = digits_cpf)
      and not (u.state = 'held' and u.user_id = p_user and exists (
        select 1 from public.shop_orders o where o.id = u.order_id and o.status in ('pending', 'review')))
  ) then
    raise sqlstate 'PT422' using message = 'Você já usou este cupom.';
  end if;
  if chosen.max_uses is not null and (
    select count(*) from shop_private.coupon_uses u where u.coupon_id = chosen.id and u.order_id is distinct from p_order
      and not (u.state = 'held' and u.user_id = p_user and exists (
        select 1 from public.shop_orders o where o.id = u.order_id and o.status in ('pending', 'review')))
  ) >= chosen.max_uses then
    raise sqlstate 'PT422' using message = 'Este cupom esgotou.';
  end if;
  return chosen;
end;
$$;
revoke all on function shop_private.usable_coupon(text, uuid, text, text, uuid) from public, anon, authenticated;

-- Preview for the cart and review. An unknown code returns null instead of raising, so the attempt is kept (a raise
-- would roll it back); every other refusal raises PT422 with the message for the customer.
create function public.shop_find_coupon(p_code text, p_cpf text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  chosen shop_private.coupons%rowtype;
begin
  if caller is not null and (
    select count(*) from shop_private.coupon_attempts a where a.user_id = caller and a.at > now() - interval '10 minutes'
  ) >= 10 then
    raise sqlstate 'PT429' using message = 'Muitas tentativas. Tente de novo em alguns minutos.';
  end if;

  chosen := shop_private.usable_coupon(left(p_code, 60), caller, auth.jwt()->>'email', p_cpf, null);
  if chosen.id is null then
    delete from shop_private.coupon_attempts a where a.user_id = caller and a.at <= now() - interval '10 minutes';
    insert into shop_private.coupon_attempts (user_id) values (caller);
    return null;
  end if;
  return jsonb_build_object('code', chosen.code, 'kind', chosen.kind, 'valueType', chosen.value_type, 'value', chosen.value,
    'productIds', coalesce(to_jsonb(chosen.product_ids), '[]'::jsonb),
    'productNames', coalesce(to_jsonb(chosen.product_names), '[]'::jsonb),
    'includesShipping', chosen.includes_shipping);
end;
$$;
revoke all on function public.shop_find_coupon(text, text) from public, anon, authenticated;
grant execute on function public.shop_find_coupon(text, text) to authenticated;

-- Orders may total 0 when a coupon covers everything; they store the coupon and both discounts.
create or replace function shop_private.insert_order(p_owner uuid, p_order uuid, p_reference text, p_status text, p_total integer, p_details jsonb)
returns text
language plpgsql set search_path = '' as $$
declare
  saved_reference text;
begin
  if p_owner is null then raise insufficient_privilege; end if;
  if p_order is null or p_total is null or p_total < 0 or (p_total = 0 and p_details->>'couponCode' is null)
    or jsonb_typeof(p_details) is distinct from 'object' or octet_length(p_details::text) > 32768 then
    raise invalid_parameter_value;
  end if;

  insert into public.shop_orders
    (id, user_id, reference, status, total_cents, customer_name, customer_email, customer_cpf, shipping_address,
     shipping_service, freight_cents, items, coupon_code, discount_cents, freight_discount_cents)
  values
    (p_order, p_owner, p_reference, p_status, p_total, p_details->>'customerName', p_details->>'customerEmail',
     p_details->>'customerCpf', p_details->'shippingAddress', p_details->>'shippingService',
     (p_details->>'freightCents')::integer, p_details->'items', p_details->>'couponCode',
     coalesce((p_details->>'discountCents')::integer, 0), coalesce((p_details->>'freightDiscountCents')::integer, 0))
  on conflict (id) do nothing
  returning reference into saved_reference;

  if not found then
    select o.reference into saved_reference from public.shop_orders o
    where o.id = p_order and o.user_id = p_owner and o.reference = p_reference;
    if not found then raise insufficient_privilege; end if;
  end if;
  return saved_reference;
end;
$$;

drop function public.shop_create_order(uuid, integer, text, jsonb, jsonb, boolean);
create function public.shop_create_order(p_order uuid, p_total integer, p_token text, p_details jsonb, p_stock jsonb,
  p_review boolean default false, p_coupon text default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  line record;
  held integer;
  saved_reference text;
  wanted_code text := upper(btrim(p_coupon));
  chosen shop_private.coupons%rowtype;
begin
  perform shop_private.check_checkout_token(p_token);
  if jsonb_typeof(p_stock) is distinct from 'array' or jsonb_array_length(p_stock) not between 1 and 40 or p_review is null then
    raise invalid_parameter_value;
  end if;

  -- The server computed the discount; here the coupon is checked again under its lock, so two orders at the same
  -- time cannot pass the limit. The coupon lock always comes before the stock locks.
  if wanted_code is not null then
    if p_details->>'couponCode' is distinct from wanted_code then raise invalid_parameter_value; end if;
    perform pg_advisory_xact_lock(hashtextextended('coupon:' || wanted_code, 0));
    chosen := shop_private.usable_coupon(wanted_code, auth.uid(), auth.jwt()->>'email', p_details->>'customerCpf', p_order);
    if chosen.id is null then
      raise sqlstate 'PT422' using message = 'Cupom não encontrado.';
    end if;
  elsif p_details->>'couponCode' is not null or coalesce((p_details->>'discountCents')::integer, 0) <> 0
    or coalesce((p_details->>'freightDiscountCents')::integer, 0) <> 0 then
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
  -- A retry of an order that was already cancelled must not hold a use again. The customer's held use on another
  -- unpaid order moves here and that order is cancelled as housekeeping would (if it is paid anyway,
  -- shop_settle_order brings the use back and flags it).
  if chosen.id is not null and exists (
    select 1 from public.shop_orders o where o.id = p_order and o.status in ('pending', 'review')
  ) then
    -- Order rows first, then uses: the same lock order as shop_settle_order.
    perform 1 from public.shop_orders o
    where o.status in ('pending', 'review') and o.id <> p_order and o.id in (
      select u.order_id from shop_private.coupon_uses u
      where u.coupon_id = chosen.id and u.user_id = auth.uid() and u.state = 'held')
    order by o.id
    for update;
    with moved as (
      delete from shop_private.coupon_uses u using public.shop_orders o
      where u.coupon_id = chosen.id and u.user_id = auth.uid() and u.state = 'held' and u.order_id <> p_order
        and o.id = u.order_id and o.status in ('pending', 'review')
      returning u.order_id
    ), closed as (
      update public.shop_orders o set status = 'cancelled'
      from moved where o.id = moved.order_id and o.status in ('pending', 'review')
      returning o.id
    )
    delete from shop_private.stock_reservations r using closed where r.order_id = closed.id;
    insert into shop_private.coupon_uses (order_id, coupon_id, user_id, cpf, state)
    values (p_order, chosen.id, auth.uid(), p_details->>'customerCpf', 'held')
    on conflict (order_id) do nothing;
  end if;
  -- An order sent for review leaves the cart right away, so the customer does not send it again; the payment comes
  -- from Meus pedidos once the team approves it.
  if p_review then
    perform shop_private.clear_bought_lines(auth.uid(), p_details->'items');
    delete from public.shop_cart_coupon where user_id = auth.uid();
  end if;
  return saved_reference;
end;
$$;
revoke all on function public.shop_create_order(uuid, integer, text, jsonb, jsonb, boolean, text) from public, anon, authenticated;
grant execute on function public.shop_create_order(uuid, integer, text, jsonb, jsonb, boolean, text) to authenticated;

-- An order the coupon made free skips Mercado Pago and is paid right away (the trigger queues the 'paid' e-mail).
create function public.shop_confirm_free_order(p_token text, p_order uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  saved public.shop_orders%rowtype;
begin
  perform shop_private.check_checkout_token(p_token);
  if p_order is null then raise invalid_parameter_value; end if;

  select o.* into saved from public.shop_orders o where o.id = p_order and o.user_id = auth.uid() for update;
  if not found then raise no_data_found; end if;
  if saved.status <> 'pending' then return saved.status; end if;
  if saved.total_cents <> 0 or saved.coupon_code is null then raise invalid_parameter_value; end if;

  update public.shop_orders set status = 'paid', payment_id = 'CUPOM' where id = p_order;
  update shop_private.coupon_uses set state = 'used' where order_id = p_order;
  update shop_private.stock_reservations set expires_at = null where order_id = p_order;
  perform shop_private.clear_bought_lines(saved.user_id, saved.items);
  delete from public.shop_cart_coupon where user_id = saved.user_id;
  return 'paid';
end;
$$;
revoke all on function public.shop_confirm_free_order(text, uuid) from public, anon, authenticated;
grant execute on function public.shop_confirm_free_order(text, uuid) to authenticated;

create or replace function public.shop_settle_order(p_token text, p_order uuid, p_payment_id text, p_status text, p_amount_cents integer)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  saved public.shop_orders%rowtype;
  chosen shop_private.coupons%rowtype;
begin
  perform shop_private.check_checkout_token(p_token);
  if p_order is null or p_payment_id !~ '^[A-Za-z0-9]{1,40}$' or p_status not in ('paid', 'cancelled', 'refunded')
    or p_amount_cents is null then
    raise invalid_parameter_value;
  end if;

  select o.* into saved from public.shop_orders o where o.id = p_order for update;
  if not found then raise no_data_found; end if;

  -- A refunded order keeps its coupon use.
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
    delete from public.shop_cart_coupon where user_id = saved.user_id;
    -- A late approval has no hold left; the Conta Azul sale still lowers the stock.
    update shop_private.stock_reservations set expires_at = null where order_id = p_order;
    update shop_private.coupon_uses set state = 'used' where order_id = p_order;
    -- A late approval of a cancelled order brings its coupon use back, even past the limit; the Portal shows a warning.
    if not found and saved.coupon_code is not null then
      select c.* into chosen from shop_private.coupons c where c.code = saved.coupon_code;
      if found then
        perform pg_advisory_xact_lock(hashtextextended('coupon:' || chosen.code, 0));
        update public.shop_orders o set coupon_over_limit =
          (chosen.max_uses is not null and (
            select count(*) from shop_private.coupon_uses u where u.coupon_id = chosen.id) >= chosen.max_uses)
          or (chosen.bound_email is null and exists (
            select 1 from shop_private.coupon_uses u
            where u.coupon_id = chosen.id and (u.user_id = saved.user_id or u.cpf = saved.customer_cpf)))
        where o.id = p_order;
        insert into shop_private.coupon_uses (order_id, coupon_id, user_id, cpf, state)
        values (p_order, chosen.id, saved.user_id, saved.customer_cpf, 'used');
      end if;
    end if;
  else
    delete from shop_private.stock_reservations where order_id = p_order;
    delete from shop_private.coupon_uses where order_id = p_order;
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
  -- orders nobody reviewed after 7 days. Their stock and coupon use are freed.
  with stale as (
    update public.shop_orders o set status = 'cancelled'
    where o.reference like 'US-%' and (
      (o.status = 'pending' and o.payment_id is null and o.approved_at is null and o.created_at < now() - interval '1 hour')
      or (o.status = 'pending' and o.payment_id is null and o.approved_at < now() - interval '2 days')
      or (o.status = 'review' and o.created_at < now() - interval '7 days'))
    returning o.id
  ), freed_coupons as (
    delete from shop_private.coupon_uses u using stale where u.order_id = stale.id
  )
  delete from shop_private.stock_reservations r using stale where r.order_id = stale.id;

  -- Free orders never reach Mercado Pago; one still missing its Conta Azul sale comes back as 'CUPOM:<order id>'.
  return query
    (select o.payment_id from public.shop_orders o
    where o.payment_id like 'ORD%' and o.reference like 'US-%' and o.created_at > now() - interval '9 days'
      and (o.status = 'pending' or (o.status <> 'cancelled' and o.erp_sale_id is null))
    order by o.created_at
    limit 20)
    union all
    (select 'CUPOM:' || o.id from public.shop_orders o
    where o.payment_id = 'CUPOM' and o.reference like 'US-%' and o.created_at > now() - interval '9 days'
      and o.status <> 'cancelled' and o.erp_sale_id is null
    order by o.created_at
    limit 20);
end;
$$;

-- E-mails show the coupon line.
drop function public.shop_email_batch(text);
create function public.shop_email_batch(p_token text)
returns table (
  id bigint, kind text, reference text, customer_name text, customer_email text, total_cents integer,
  freight_cents integer, shipping_service text, shipping_address jsonb, items jsonb, tracking_code text,
  coupon_code text, discount_cents integer, freight_discount_cents integer
)
language plpgsql security definer set search_path = '' as $$
begin
  perform shop_private.check_checkout_token(p_token);
  return query
    with picked as (
      select e.id from shop_private.email_outbox e
      where e.sent_at is null and e.attempts < 5 and e.created_at > now() - interval '3 days'
        and (e.claimed_at is null or e.claimed_at < now() - interval '10 minutes')
      order by e.created_at
      limit 20
      for update skip locked
    ), claimed as (
      update shop_private.email_outbox e set claimed_at = now() from picked where e.id = picked.id
      returning e.id, e.kind, e.order_id
    )
    select c.id, c.kind, o.reference, o.customer_name, o.customer_email, o.total_cents, o.freight_cents,
      o.shipping_service, o.shipping_address, o.items, o.tracking_code,
      o.coupon_code, o.discount_cents, o.freight_discount_cents
    from claimed c join public.shop_orders o on o.id = c.order_id;
end;
$$;
revoke all on function public.shop_email_batch(text) from public, anon, authenticated;
grant execute on function public.shop_email_batch(text) to anon;

-- The Portal also shows the coupon of each order.
drop function public.shop_portal_orders(text, text, text, timestamptz, uuid);
drop function public.shop_portal_progress(text, uuid, uuid, text, text, text, text);

create function public.shop_portal_orders(p_token text, p_status text, p_search text, p_before timestamptz, p_before_id uuid)
returns table (
  id uuid, reference text, status text, total_cents integer, tracking_code text, created_at timestamptz,
  customer_name text, customer_email text, shipping_address jsonb, shipping_service text, freight_cents integer, items jsonb,
  customer_cpf text, erp_sale_number bigint, erp_error text, approved_at timestamptz,
  coupon_code text, discount_cents integer, freight_discount_cents integer, coupon_over_limit boolean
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
      o.erp_sale_number, o.erp_error, o.approved_at,
      o.coupon_code, o.discount_cents, o.freight_discount_cents, o.coupon_over_limit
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

-- The team can cancel an order that was not paid yet (in review or waiting for payment) from the Portal.
create function public.shop_portal_progress(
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
      delete from shop_private.coupon_uses where order_id = p_id;
    end if;
  end if;

  return query select saved.id, saved.reference, saved.status, saved.total_cents, saved.tracking_code, saved.created_at,
    saved.customer_name, saved.customer_email, saved.shipping_address, saved.shipping_service, saved.freight_cents, saved.items,
    saved.customer_cpf, saved.erp_sale_number, saved.erp_error, saved.approved_at,
    saved.coupon_code, saved.discount_cents, saved.freight_discount_cents, saved.coupon_over_limit;
end;
$$;

revoke all on function public.shop_portal_orders(text, text, text, timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.shop_portal_orders(text, text, text, timestamptz, uuid) to anon;
grant execute on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) to anon;

-- Portal "Cupons" page. uses = paid orders, held = orders still waiting for payment or review.
create function public.shop_portal_coupons(p_token text)
returns table (
  id uuid, code text, name text, kind text, value_type text, value integer, product_ids text[], product_names text[],
  includes_shipping boolean, max_uses integer, bound_email text, bound_cpf text, starts_at timestamptz,
  ends_at timestamptz, active boolean, created_at timestamptz, created_by uuid, uses integer, held integer
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform shop_private.check_portal_token(p_token);
  return query
    select c.id, c.code, c.name, c.kind, c.value_type, c.value, c.product_ids, c.product_names, c.includes_shipping,
      c.max_uses, c.bound_email, c.bound_cpf, c.starts_at, c.ends_at, c.active, c.created_at, c.created_by,
      (select count(*) from shop_private.coupon_uses u where u.coupon_id = c.id and u.state = 'used')::integer,
      (select count(*) from shop_private.coupon_uses u where u.coupon_id = c.id and u.state = 'held')::integer
    from shop_private.coupons c
    order by c.created_at desc, c.id desc;
end;
$$;

-- Creates a coupon, or (with "id") edits only what cannot change orders in progress: name, dates, limit and active.
create function public.shop_portal_save_coupon(p_token text, p_actor uuid, p_coupon jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved shop_private.coupons%rowtype;
begin
  perform shop_private.check_portal_token(p_token);
  if p_actor is null or jsonb_typeof(p_coupon) is distinct from 'object' then
    raise sqlstate 'PT400' using message = 'Dados do cupom inválidos.';
  end if;

  begin
    if p_coupon->>'id' is null then
      insert into shop_private.coupons (code, name, kind, value_type, value, product_ids, product_names, includes_shipping,
        max_uses, bound_email, bound_cpf, starts_at, ends_at, active, created_by)
      values (upper(btrim(p_coupon->>'code')), btrim(p_coupon->>'name'), p_coupon->>'kind', p_coupon->>'valueType',
        (p_coupon->>'value')::integer,
        case when jsonb_typeof(p_coupon->'productIds') = 'array'
          then array(select jsonb_array_elements_text(p_coupon->'productIds')) end,
        case when jsonb_typeof(p_coupon->'productNames') = 'array'
          then array(select jsonb_array_elements_text(p_coupon->'productNames')) end,
        coalesce((p_coupon->>'includesShipping')::boolean, false), (p_coupon->>'maxUses')::integer,
        nullif(lower(btrim(p_coupon->>'boundEmail')), ''),
        nullif(regexp_replace(coalesce(p_coupon->>'boundCpf', ''), '\D', '', 'g'), ''),
        (p_coupon->>'startsAt')::timestamptz, (p_coupon->>'endsAt')::timestamptz,
        coalesce((p_coupon->>'active')::boolean, true), p_actor)
      returning * into saved;
    else
      update shop_private.coupons c set name = btrim(p_coupon->>'name'),
        starts_at = (p_coupon->>'startsAt')::timestamptz, ends_at = (p_coupon->>'endsAt')::timestamptz,
        max_uses = (p_coupon->>'maxUses')::integer, active = coalesce((p_coupon->>'active')::boolean, c.active)
      where c.id = (p_coupon->>'id')::uuid
      returning c.* into saved;
      if not found then raise sqlstate 'PT404' using message = 'Cupom não localizado.'; end if;
    end if;
  exception
    when unique_violation then
      raise sqlstate 'PT409' using message = 'Já existe um cupom com este código.';
    when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format
      or datetime_field_overflow or numeric_value_out_of_range then
      raise sqlstate 'PT400' using message = 'Dados do cupom inválidos.';
  end;

  return to_jsonb(saved) || jsonb_build_object(
    'uses', (select count(*) from shop_private.coupon_uses u where u.coupon_id = saved.id and u.state = 'used'),
    'held', (select count(*) from shop_private.coupon_uses u where u.coupon_id = saved.id and u.state = 'held'));
end;
$$;

-- A coupon some order already used is deactivated instead, so the order history keeps pointing to it.
create function public.shop_portal_delete_coupon(p_token text, p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform shop_private.check_portal_token(p_token);
  if exists (select 1 from shop_private.coupon_uses u where u.coupon_id = p_id) then
    raise sqlstate 'PT409' using message = 'Este cupom já foi usado. Desative em vez de excluir.';
  end if;
  begin
    delete from shop_private.coupons c where c.id = p_id;
  exception when foreign_key_violation then
    -- An order took the coupon between the check above and the delete.
    raise sqlstate 'PT409' using message = 'Este cupom já foi usado. Desative em vez de excluir.';
  end;
  if not found then raise sqlstate 'PT404' using message = 'Cupom não localizado.'; end if;
end;
$$;

revoke all on function public.shop_portal_coupons(text) from public, anon, authenticated;
revoke all on function public.shop_portal_save_coupon(text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.shop_portal_delete_coupon(text, uuid) from public, anon, authenticated;
grant execute on function public.shop_portal_coupons(text) to anon;
grant execute on function public.shop_portal_save_coupon(text, uuid, jsonb) to anon;
grant execute on function public.shop_portal_delete_coupon(text, uuid) to anon;

commit;
