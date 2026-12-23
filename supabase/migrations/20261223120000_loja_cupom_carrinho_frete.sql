begin;

-- Cart coupons may also give free freight (e.g. 5% + frete grátis). Only 'shipping' coupons keep the flag off:
-- the whole freight is already their discount.
do $$
declare
  rule text;
begin
  -- The original check has an automatic name, so it is found by the column it guards.
  select c.conname into strict rule from pg_constraint c
  where c.conrelid = 'shop_private.coupons'::regclass and c.contype = 'c'
    and pg_get_constraintdef(c.oid) like '%includes_shipping%';
  execute format('alter table shop_private.coupons drop constraint %I', rule);
end;
$$;
alter table shop_private.coupons add constraint coupons_freight_kind check (kind <> 'shipping' or not includes_shipping);

commit;
