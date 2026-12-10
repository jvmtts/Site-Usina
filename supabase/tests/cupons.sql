-- Roteiro de conferência dos cupons (migração 20261211100000_loja_cupons.sql).
-- Rodar inteiro no SQL Editor do Supabase depois da migração. Tudo fica dentro de begin … rollback: os tokens,
-- usuários, cupons e pedidos de teste somem no fim. Esperado: a mensagem "Roteiro de cupons: tudo certo." e nenhum erro.
begin;

-- Tokens conhecidos só por este roteiro (o rollback devolve os verdadeiros).
insert into shop_private.checkout_credentials (singleton, token_hash)
values (true, sha256(convert_to(repeat('c', 43), 'UTF8')))
on conflict (singleton) do update set token_hash = excluded.token_hash;
insert into shop_private.portal_credentials (singleton, token_hash)
values (true, sha256(convert_to(repeat('p', 43), 'UTF8')))
on conflict (singleton) do update set token_hash = excluded.token_hash;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'cupom-a@teste.invalid'),
  ('00000000-0000-0000-0000-00000000000b', 'cupom-b@teste.invalid');

do $$
declare
  checkout text := repeat('c', 43);
  portal text := repeat('p', 43);
  user_a uuid := '00000000-0000-0000-0000-00000000000a';
  user_b uuid := '00000000-0000-0000-0000-00000000000b';
  order1 uuid := gen_random_uuid();
  order2 uuid := gen_random_uuid();
  order3 uuid := gen_random_uuid();
  order4 uuid := gen_random_uuid();
  stock jsonb := '[{"erp_id": "TESTE-CUPOM-ERP", "quantity": 1, "available": 99}]';
  -- Produto de R$ 100,00 com 10% de desconto e frete de R$ 20,00: total R$ 110,00.
  details jsonb := '{"customerName": "Teste Cupom", "customerEmail": "cupom-a@teste.invalid", "customerCpf": "11111111111",
    "shippingAddress": {}, "shippingService": "PAC", "freightCents": 2000,
    "items": [{"productId": "teste-cupom", "optionId": "", "quantity": 1, "unitCents": 10000, "discountCents": 1000}],
    "couponCode": "TESTE-UM", "discountCents": 1000, "freightDiscountCents": 0}';
  saved_coupon jsonb;
  first_coupon uuid;
  refusal text;
  outcome text;
begin
  -- Cupom aberto de 1 uso; o Portal digita o código de qualquer jeito.
  saved_coupon := public.shop_portal_save_coupon(portal, user_a,
    '{"code": " teste-um ", "name": "Teste um uso", "kind": "cart", "valueType": "percent", "value": 10, "maxUses": 1}');
  assert saved_coupon->>'code' = 'TESTE-UM', saved_coupon::text;
  first_coupon := (saved_coupon->>'id')::uuid;

  -- Cliente A acha o cupom e cria o pedido 1 com ele.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', user_a, 'email', 'cupom-a@teste.invalid', 'role', 'authenticated')::text, true);
  assert public.shop_find_coupon('teste-um', '111.111.111-11')->>'code' = 'TESTE-UM', 'shop_find_coupon não achou TESTE-UM';
  perform public.shop_create_order(order1, 11000, checkout, details, stock, false, ' teste-um');
  assert (select u.state from shop_private.coupon_uses u where u.order_id = order1) = 'held', 'uso do pedido 1 não ficou held';
  assert (select o.coupon_code || '/' || o.discount_cents || '/' || o.freight_discount_cents from public.shop_orders o where o.id = order1)
    = 'TESTE-UM/1000/0', 'pedido 1 sem as colunas do cupom';

  -- Cliente A largou o Mercado Pago e volta: o próprio uso em aberto não barra e passa para o pedido novo.
  assert public.shop_find_coupon('TESTE-UM', '11111111111')->>'code' = 'TESTE-UM', 'uso em aberto do próprio cliente barrou';
  perform public.shop_create_order(order3, 11000, checkout, details, stock, false, 'TESTE-UM');
  assert not exists (select 1 from shop_private.coupon_uses u where u.order_id = order1), 'uso não saiu do pedido 1';
  assert (select u.state from shop_private.coupon_uses u where u.order_id = order3) = 'held', 'uso não foi para o pedido 3';
  assert (select o.status from public.shop_orders o where o.id = order1) = 'cancelled', 'pedido 1 não foi cancelado com a troca';
  assert not exists (select 1 from shop_private.stock_reservations r where r.order_id = order1), 'reserva do pedido 1 ficou';

  -- Cliente B: o único uso está preso no pedido 3.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', user_b, 'email', 'cupom-b@teste.invalid', 'role', 'authenticated')::text, true);
  begin
    perform public.shop_create_order(order2, 11000, checkout, details || '{"customerCpf": "22222222222"}', stock, false, 'TESTE-UM');
    raise exception 'pedido 2 deveria ser recusado';
  exception when sqlstate 'PT422' then
    get stacked diagnostics refusal = message_text;
    assert refusal = 'Este cupom esgotou.', refusal;
  end;

  -- Os pedidos 1 e 3 nunca chegaram ao Mercado Pago: a conferência agendada cancela e solta o uso.
  update public.shop_orders set created_at = now() - interval '2 hours' where id in (order1, order3);
  perform * from public.shop_checkout_housekeeping(checkout);
  assert (select o.status from public.shop_orders o where o.id = order3) = 'cancelled', 'pedido 3 não foi cancelado';
  assert not exists (select 1 from shop_private.coupon_uses u where u.order_id in (order1, order3)), 'uso do pedido 3 não foi solto';

  -- O servidor repete a criação do pedido 3 já cancelado (ainda como A): nenhum uso volta a ficar preso.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', user_a, 'email', 'cupom-a@teste.invalid', 'role', 'authenticated')::text, true);
  perform public.shop_create_order(order3, 11000, checkout, details, stock, false, 'TESTE-UM');
  assert not exists (select 1 from shop_private.coupon_uses u where u.order_id = order3), 'repetição prendeu uso em pedido cancelado';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', user_b, 'email', 'cupom-b@teste.invalid', 'role', 'authenticated')::text, true);

  -- Agora B consegue.
  perform public.shop_create_order(order2, 11000, checkout, details || '{"customerCpf": "22222222222"}', stock, false, 'TESTE-UM');
  assert (select u.state from shop_private.coupon_uses u where u.order_id = order2) = 'held', 'uso do pedido 2 não ficou held';

  -- O Mercado Pago aprova o pedido 1 atrasado: o uso volta como used e o pedido ganha o aviso.
  outcome := public.shop_settle_order(checkout, order1, 'ORDTESTE1', 'paid', 11000);
  assert outcome = 'paid', outcome;
  assert (select u.state from shop_private.coupon_uses u where u.order_id = order1) = 'used', 'uso do pedido 1 não voltou';
  assert (select o.coupon_over_limit from public.shop_orders o where o.id = order1), 'pedido 1 sem coupon_over_limit';
  assert not (select o.coupon_over_limit from public.shop_orders o where o.id = order2), 'pedido 2 com coupon_over_limit';

  -- Pago, o uso de A conta: A não usa de novo.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', user_a, 'email', 'cupom-a@teste.invalid', 'role', 'authenticated')::text, true);
  begin
    perform public.shop_create_order(gen_random_uuid(), 11000, checkout, details, stock, false, 'TESTE-UM');
    raise exception 'A deveria ser recusado depois de pagar';
  exception when sqlstate 'PT422' then
    get stacked diagnostics refusal = message_text;
    assert refusal = 'Você já usou este cupom.', refusal;
  end;

  -- Cupom usado não pode ser excluído.
  begin
    perform public.shop_portal_delete_coupon(portal, first_coupon);
    raise exception 'exclusão deveria ser recusada';
  exception when sqlstate 'PT409' then null;
  end;

  -- Cupom de ganhador (produto de graça com frete): e-mail certo e CPF errado recusa.
  perform public.shop_portal_save_coupon(portal, user_a,
    '{"code": "GANHADOR-TESTE", "name": "Sorteio teste", "kind": "products", "valueType": "percent", "value": 100,
      "productIds": ["teste-cupom"], "productNames": ["Produto teste"], "includesShipping": true, "maxUses": 1,
      "boundEmail": "Cupom-A@Teste.invalid", "boundCpf": "111.111.111-11"}');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', user_a, 'email', 'CUPOM-A@teste.invalid', 'role', 'authenticated')::text, true);
  begin
    perform public.shop_find_coupon('GANHADOR-TESTE', '33333333333');
    raise exception 'CPF errado deveria ser recusado';
  exception when sqlstate 'PT422' then
    get stacked diagnostics refusal = message_text;
    assert refusal = 'Este cupom é de outra pessoa.', refusal;
  end;
  assert public.shop_find_coupon('ganhador-teste', '11111111111')->'productNames' = '["Produto teste"]', 'ganhador certo recusado';

  -- Pedido que zera: não passa pelo Mercado Pago.
  perform public.shop_create_order(order4, 0, checkout,
    details || '{"couponCode": "GANHADOR-TESTE", "discountCents": 10000, "freightDiscountCents": 2000,
      "items": [{"productId": "teste-cupom", "optionId": "", "quantity": 1, "unitCents": 10000, "discountCents": 10000}]}',
    stock, false, 'GANHADOR-TESTE');
  insert into public.shop_cart_coupon (user_id, code) values (user_a, 'GANHADOR-TESTE');
  outcome := public.shop_confirm_free_order(checkout, order4);
  assert not exists (select 1 from public.shop_cart_coupon k where k.user_id = user_a), 'cupom do carrinho ficou';
  assert exists (select 1 from public.shop_checkout_housekeeping(checkout) h where h.payment_id = 'CUPOM:' || order4),
    'pedido grátis sem venda não volta na conferência agendada';
  assert (select e.coupon_code from public.shop_email_batch(checkout) e where e.reference = 'US-' || upper(left(replace(order4::text, '-', ''), 10)))
    = 'GANHADOR-TESTE', 'e-mail sem o cupom';
  assert outcome = 'paid', outcome;
  assert (select o.payment_id from public.shop_orders o where o.id = order4) = 'CUPOM', 'pedido grátis sem CUPOM';
  assert (select u.state from shop_private.coupon_uses u where u.order_id = order4) = 'used', 'uso do pedido grátis não virou used';
  assert (select r.expires_at is null from shop_private.stock_reservations r where r.order_id = order4), 'reserva do pedido grátis expira';
  assert exists (select 1 from shop_private.email_outbox e where e.order_id = order4 and e.kind = 'paid'), 'e-mail do pedido grátis';

  -- Total 0 sem cupom é recusado.
  begin
    perform public.shop_create_order(gen_random_uuid(), 0, checkout, details - 'couponCode' - 'discountCents', stock, false, null);
    raise exception 'total 0 sem cupom deveria ser recusado';
  exception when invalid_parameter_value then null;
  end;

  -- 10 códigos errados em 10 minutos; o 11º pedido de cupom é barrado.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', user_b, 'email', 'cupom-b@teste.invalid', 'role', 'authenticated')::text, true);
  for i in 1..10 loop
    assert public.shop_find_coupon('NAO-EXISTE-' || i, null) is null, 'código inexistente devolveu cupom';
  end loop;
  begin
    perform public.shop_find_coupon('TESTE-UM', null);
    raise exception 'a 11ª tentativa deveria ser barrada';
  exception when sqlstate 'PT429' then null;
  end;

  raise notice 'Roteiro de cupons: tudo certo.';
end;
$$;

rollback;
