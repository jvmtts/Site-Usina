begin;

-- Customer e-mails. Every status change that the customer must hear about queues one e-mail here (once per order and
-- kind); the site sends the queue right after its own changes and every 15 minutes, so changes made in the Portal
-- (approval, shipping) also go out without the Portal knowing about e-mail.
create table shop_private.email_outbox (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.shop_orders(id) on delete cascade,
  kind text not null check (kind in ('review', 'approved', 'rejected', 'paid', 'shipped', 'refunded')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts integer not null default 0,
  last_error text check (char_length(last_error) <= 500),
  unique (order_id, kind)
);
alter table shop_private.email_outbox enable row level security;
revoke all on shop_private.email_outbox from public, anon, authenticated;
create index email_outbox_waiting on shop_private.email_outbox (created_at) where sent_at is null;

create function shop_private.queue_order_email() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kind text;
  previous text := case when tg_op = 'UPDATE' then old.status end;
begin
  if new.reference not like 'US-%' or new.customer_email is null then return new; end if;
  if previous is not distinct from new.status then return new; end if;
  kind := case
    when new.status = 'review' then 'review'
    when previous = 'review' and new.status = 'pending' then 'approved'
    when previous = 'review' and new.status = 'cancelled' then 'rejected'
    when new.status = 'paid' then 'paid'
    when new.status = 'shipped' then 'shipped'
    when new.status = 'cancelled' and previous in ('paid', 'preparing', 'packed', 'shipped', 'delivered') then 'refunded'
  end;
  if kind is not null then
    insert into shop_private.email_outbox (order_id, kind) values (new.id, kind) on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger shop_orders_queue_email after insert or update of status on public.shop_orders
for each row execute function shop_private.queue_order_email();

-- Hands up to 20 waiting e-mails to one sender; another caller skips them for 10 minutes. Gives up after 5 tries or
-- 3 days, so a bad address never blocks the queue.
create function public.shop_email_batch(p_token text)
returns table (
  id bigint, kind text, reference text, customer_name text, customer_email text, total_cents integer,
  freight_cents integer, shipping_service text, shipping_address jsonb, items jsonb, tracking_code text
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
      o.shipping_service, o.shipping_address, o.items, o.tracking_code
    from claimed c join public.shop_orders o on o.id = c.order_id;
end;
$$;

create function public.shop_email_done(p_token text, p_id bigint, p_error text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform shop_private.check_checkout_token(p_token);
  if p_error is null then
    update shop_private.email_outbox set sent_at = now(), last_error = null where id = p_id;
  else
    update shop_private.email_outbox set attempts = attempts + 1, claimed_at = null, last_error = left(p_error, 500)
    where id = p_id;
  end if;
end;
$$;

revoke all on function public.shop_email_batch(text) from public, anon, authenticated;
revoke all on function public.shop_email_done(text, bigint, text) from public, anon, authenticated;
grant execute on function public.shop_email_batch(text) to anon;
grant execute on function public.shop_email_done(text, bigint, text) to anon;

commit;
