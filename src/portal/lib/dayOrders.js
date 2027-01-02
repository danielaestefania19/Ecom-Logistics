// Start and end (exclusive) of a local calendar day given as YYYY-MM-DD.
export function dayRange(day) {
  const [y, m, d] = day.split("-").map(Number);
  return [new Date(y, m - 1, d), new Date(y, m - 1, d + 1)];
}

const within = (value, [from, to]) => {
  if (!value) return false;
  const at = new Date(value);
  return at >= from && at < to;
};

/** Per product: how many orders and units came in on a day, and how many units shipped that day. */
export function dayTotals(orders, day) {
  const range = dayRange(day);
  const totals = {};
  for (const order of orders) {
    if (order.status === "cancelled") continue;
    const placed = within(order.created_at, range);
    const shipped = order.status === "shipped" && within(order.shipped_at, range);
    const units = {};
    for (const l of order.fulfillment_lines ?? []) units[l.product_id] = (units[l.product_id] ?? 0) + l.qty;
    for (const [id, qty] of Object.entries(units)) {
      const row = (totals[id] ??= { orders: 0, ordered: 0, shipped: 0 });
      if (placed) {
        row.orders += 1;
        row.ordered += qty;
      }
      if (shipped) row.shipped += qty;
    }
  }
  return totals;
}
