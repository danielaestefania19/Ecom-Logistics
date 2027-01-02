-- Staff fix what the client typed wrong (ASIN, name, UPC) on a Pick & Pack inbound before it is added
-- to stock. The order line, the client's catalog and the scanner codes change together, so the units
-- always end up on the right product.
create or replace function public.correct_inbound_item(p_item uuid, p_sku text, p_name text, p_upc text, p_old_upc text default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_item order_items;
  v_order orders;
  v_old products;
  v_target uuid;
  v_sku text := upper(trim(p_sku));
  v_name text := nullif(trim(p_name), '');
  v_upc text := nullif(upper(regexp_replace(coalesce(p_upc, ''), '\s', '', 'g')), '');
  v_old_upc text := nullif(upper(trim(p_old_upc)), '');
  v_shared boolean := false;
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  if coalesce(v_sku, '') = '' then raise exception 'ASIN is required'; end if;

  select * into v_item from order_items where id = p_item;
  if not found then raise exception 'item not found'; end if;
  -- Same lock as set_order_stage, so a correction can't cross with the units being added to stock.
  select * into v_order from orders where id = v_item.order_id for update;
  select * into v_item from order_items where id = p_item for update;
  if not found then raise exception 'item not found'; end if;
  if v_order.type <> '3pl' or v_order.stocked_at is not null or v_order.stage in ('paid', 'cancelled') then
    raise exception 'this product can no longer be corrected here';
  end if;
  -- Unchanged codes keep their exact spelling.
  if v_sku = upper(v_item.sku) then v_sku := v_item.sku; end if;
  if exists (select 1 from order_items where order_id = v_order.id and id <> p_item and sku = v_sku) then
    raise exception 'that ASIN is already on this order';
  end if;
  if v_upc is not null and exists (
    select 1 from sku_barcodes where client_id = v_order.client_id and code = v_upc and sku not in (v_item.sku, v_sku)
  ) then
    raise exception 'that UPC belongs to another product';
  end if;

  select * into v_old from products
  where client_id = v_order.client_id and (id = v_item.product_id or (v_item.product_id is null and sku = v_item.sku))
  for update;

  if v_old.id is not null and v_old.sku = v_sku then
    v_target := v_old.id;
  else
    select id into v_target from products where client_id = v_order.client_id and sku = v_sku for update;
    v_shared := v_old.id is not null and (
      exists (select 1 from order_items where product_id = v_old.id and id <> p_item)
      or exists (select 1 from inventory_movements where product_id = v_old.id)
      or exists (select 1 from fulfillment_lines where product_id = v_old.id)
    );
    if v_target is null and v_old.id is not null and not v_shared then
      update products set sku = v_sku where id = v_old.id;
      v_target := v_old.id;
    elsif v_target is null then
      insert into products (client_id, sku, name) values (v_order.client_id, v_sku, v_name) returning id into v_target;
    end if;
  end if;

  update order_items set sku = v_sku, product_name = v_name, product_id = v_target where id = p_item;

  -- The mistyped product was only ever on this line: don't leave it in the client's inventory.
  if v_old.id is not null and v_old.id <> v_target and not v_shared then
    delete from products where id = v_old.id;
  end if;

  if v_sku <> v_item.sku and not v_shared then
    update sku_barcodes set sku = v_sku where client_id = v_order.client_id and sku = v_item.sku;
  end if;
  if v_old_upc is not null and v_old_upc is distinct from v_upc then
    delete from sku_barcodes where client_id = v_order.client_id and code = v_old_upc and kind = 'upc' and sku = v_sku;
  end if;
  if v_upc is not null then
    insert into sku_barcodes (client_id, code, sku, kind) values (v_order.client_id, v_upc, v_sku, 'upc')
    on conflict (client_id, code) do update set sku = excluded.sku, kind = 'upc';
  end if;

  update products
  set name = coalesce(v_name, name),
      active = true,
      barcode = case when v_upc is not null then v_upc when barcode = v_old_upc then null else barcode end
  where id = v_target;
end;
$function$;

revoke execute on function public.correct_inbound_item(uuid, text, text, text, text) from public, anon;
grant execute on function public.correct_inbound_item(uuid, text, text, text, text) to authenticated;
