-- Pick & Pack orders go straight into stock when they are received, so the same step records when
-- they arrived. Everything else is unchanged.
create or replace function public.set_order_stage(p_order uuid, p_stage order_stage, p_note text default null::text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_order orders;
begin
  if not public.is_staff() then raise exception 'staff only'; end if;

  select * into v_order from orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;

  if v_order.type = '3pl' and p_stage = 'in_storage' and v_order.stocked_at is null then
    if exists (select 1 from order_items where order_id = p_order and received_qty is null) then
      raise exception 'count every SKU before adding it to inventory';
    end if;

    insert into products (client_id, sku, name)
    select v_order.client_id, i.sku, i.product_name
    from order_items i where i.order_id = p_order and i.product_id is null
    on conflict (client_id, sku) do nothing;

    update order_items i set product_id = p.id
    from products p
    where i.order_id = p_order and i.product_id is null
      and p.client_id = v_order.client_id and p.sku = i.sku;

    insert into inventory_movements (product_id, client_id, qty, kind, order_id)
    select i.product_id, v_order.client_id, i.received_qty - i.damaged_qty, 'receipt', p_order
    from order_items i
    where i.order_id = p_order and i.received_qty - i.damaged_qty > 0;

    update orders set stocked_at = now(), received_at = coalesce(received_at, now()) where id = p_order;
  end if;

  perform set_config('app.stage_note', coalesce(p_note, ''), true);
  update orders set stage = p_stage where id = p_order;
end;
$function$;
