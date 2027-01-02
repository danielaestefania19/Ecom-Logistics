import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { dayRange } from "./dayOrders";
import { subscribeToChanges } from "./orders";

/**
 * Pick & Pack orders placed or shipped on a day, plus every order still open, kept live.
 * `clientId` limits them to one client; `withLocation` adds the shelf and is for staff only.
 */
export function useDayOrders({ day, clientId = "", withLocation = false }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    const [from, to] = dayRange(day).map((d) => d.toISOString());
    let q = supabase
      .from("fulfillment_orders")
      .select(`id, number, status, channel, external_ref, created_at, shipped_at, ship_by, carrier, tracking_number, clients(company), fulfillment_lines(qty, product_id, products(sku, name${withLocation ? ", location" : ""}))`)
      .or(`and(created_at.gte.${from},created_at.lt.${to}),and(shipped_at.gte.${from},shipped_at.lt.${to}),status.in.(pending,on_hold,picking,packed)`)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false });
    if (clientId) q = q.eq("client_id", clientId);
    const { data, error: err } = await q;
    setError(err?.message ?? null);
    if (!err) setOrders(data ?? []);
    setLoading(false);
  }, [day, clientId, withLocation]);

  useEffect(() => {
    load();
    return subscribeToChanges("day-orders", [{ table: "fulfillment_orders" }], load);
  }, [load]);

  return { orders, loading, error, reload: load };
}
