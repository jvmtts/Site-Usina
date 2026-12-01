begin;

create schema shop_private;
revoke all on schema shop_private from public, anon, authenticated;

create table shop_private.portal_credentials (
  singleton boolean primary key default true check (singleton),
  token_hash bytea not null check (octet_length(token_hash) = 32)
);

create table shop_private.order_history (
  id bigint generated always as identity primary key,
  order_id uuid not null,
  portal_user_id uuid not null,
  previous_status text not null,
  next_status text not null,
  changed_tracking boolean not null,
  created_at timestamptz not null default now()
);

revoke all on shop_private.portal_credentials, shop_private.order_history from public, anon, authenticated;
create index shop_orders_portal_page on public.shop_orders (created_at desc, id desc);

create function shop_private.check_portal_token(p_token text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43,128}$' or not exists (
    select 1 from shop_private.portal_credentials c
    where c.singleton and c.token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8'))
  ) then
    raise sqlstate 'PT403' using message = 'Acesso à operação da loja não autorizado.';
  end if;
end;
$$;

revoke all on function shop_private.check_portal_token(text) from public, anon, authenticated;

create function public.shop_portal_orders(p_token text, p_status text, p_search text, p_before timestamptz, p_before_id uuid)
returns table (id uuid, reference text, status text, total_cents integer, tracking_code text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform shop_private.check_portal_token(p_token);
  if (p_before is null) <> (p_before_id is null) or char_length(p_search) > 60 or
    (p_status is not null and p_status not in ('pending', 'paid', 'preparing', 'packed', 'shipped', 'delivered', 'cancelled')) then
    raise sqlstate 'PT400' using message = 'Filtros de pedidos inválidos.';
  end if;
  return query
    select o.id, o.reference, o.status, o.total_cents, o.tracking_code, o.created_at
    from public.shop_orders o
    where (p_status is null or o.status = p_status)
      and (p_search is null or strpos(lower(o.reference), lower(p_search)) > 0)
      and (p_before is null or (o.created_at, o.id) < (p_before, p_before_id))
    order by o.created_at desc, o.id desc
    limit 31;
end;
$$;

create function public.shop_portal_progress(
  p_token text, p_id uuid, p_actor uuid, p_expected_status text, p_expected_tracking text, p_next_status text, p_tracking text
)
returns table (id uuid, reference text, status text, total_cents integer, tracking_code text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  saved public.shop_orders%rowtype;
  requested_tracking text;
  next_step text;
begin
  perform shop_private.check_portal_token(p_token);
  if p_id is null or p_actor is null or p_expected_status is null or p_next_status is null or
    p_next_status not in ('preparing', 'packed', 'shipped', 'delivered') then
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

  if saved.status = p_next_status and saved.tracking_code is not distinct from requested_tracking then
    return query select saved.id, saved.reference, saved.status, saved.total_cents, saved.tracking_code, saved.created_at;
    return;
  end if;
  if saved.status is distinct from p_expected_status or saved.tracking_code is distinct from p_expected_tracking then
    raise sqlstate 'PT409' using message = 'Pedido alterado por outra pessoa.';
  end if;

  next_step := case saved.status
    when 'paid' then 'preparing'
    when 'preparing' then 'packed'
    when 'packed' then 'shipped'
    when 'shipped' then 'delivered'
  end;
  if p_next_status is distinct from next_step and not
    (p_next_status = saved.status and saved.status in ('shipped', 'delivered') and p_tracking is not null) then
    raise sqlstate 'PT400' using message = 'Avance uma etapa por vez.';
  end if;

  insert into shop_private.order_history (order_id, portal_user_id, previous_status, next_status, changed_tracking)
  values (p_id, p_actor, saved.status, p_next_status, saved.tracking_code is distinct from requested_tracking);

  update public.shop_orders o set status = p_next_status, tracking_code = requested_tracking
  where o.id = p_id returning o.* into saved;
  return query select saved.id, saved.reference, saved.status, saved.total_cents, saved.tracking_code, saved.created_at;
end;
$$;

revoke all on function public.shop_portal_orders(text, text, text, timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.shop_portal_orders(text, text, text, timestamptz, uuid) to anon;
grant execute on function public.shop_portal_progress(text, uuid, uuid, text, text, text, text) to anon;

commit;
