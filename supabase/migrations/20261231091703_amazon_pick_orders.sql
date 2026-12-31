-- Amazon pick, pack & ship orders: the date Amazon expects them out, and who gets the shipping label
-- (the client uploads it, or our team buys it in the client's Seller Central).
alter table public.fulfillment_orders
  add column ship_by date,
  add column label_source text not null default 'client' check (label_source in ('client', 'warehouse'));

create or replace function public.create_fulfillment_order(p_order jsonb, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  -- Clients always create for themselves, whatever client_id they send.
  v_client uuid := case when public.is_staff() then nullif(p_order->>'client_id', '')::uuid else auth.uid() end;
  v_id uuid;
  v_line jsonb;
  v_product uuid;
  v_short boolean := false;
begin
  if v_client is null or not exists (select 1 from clients where id = v_client and '3pl' = any(services)) then
    raise exception '3PL is not active for this client';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'at least one product line is required';
  end if;

  insert into fulfillment_orders (client_id, channel, external_ref, recipient_name, ship_to, packaging, carrier, tracking_number, notes, ship_by, label_source)
  values (
    v_client,
    coalesce(p_order->>'channel', 'shopify'),
    nullif(trim(p_order->>'external_ref'), ''),
    trim(p_order->>'recipient_name'),
    nullif(trim(p_order->>'ship_to'), ''),
    coalesce(p_order->>'packaging', 'small_medium_box'),
    nullif(trim(p_order->>'carrier'), ''),
    nullif(upper(trim(p_order->>'tracking_number')), ''),
    nullif(trim(p_order->>'notes'), ''),
    nullif(p_order->>'ship_by', '')::date,
    coalesce(nullif(p_order->>'label_source', ''), 'client')
  )
  returning id into v_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_product := (v_line->>'product_id')::uuid;
    -- Lock the product so concurrent orders can't both claim the last units.
    perform 1 from products where id = v_product and client_id = v_client for update;
    if not found then raise exception 'product does not belong to this client'; end if;
    insert into fulfillment_lines (fulfillment_id, product_id, qty) values (v_id, v_product, (v_line->>'qty')::int);
  end loop;

  -- Lines are already counted as reserved, so availability below zero means we're short.
  select exists (
    select 1 from fulfillment_lines l
    where l.fulfillment_id = v_id and public.available_units(l.product_id) < 0
  ) into v_short;

  if v_short then
    update fulfillment_orders set status = 'on_hold' where id = v_id;
  end if;

  insert into fulfillment_events (fulfillment_id, to_status, note)
  values (v_id, case when v_short then 'on_hold'::fulfillment_status else 'pending' end,
          case when v_short then 'insufficient_stock' else 'order_created' end);

  return v_id;
end;
$$;
