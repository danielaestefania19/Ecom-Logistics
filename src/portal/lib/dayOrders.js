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

export const placedOn = (order, day) => order.status !== "cancelled" && within(order.created_at, dayRange(day));
export const shippedOn = (order, day) => order.status === "shipped" && within(order.shipped_at, dayRange(day));

/** Per product: how many orders and units came in on a day, and how many units shipped that day. */
export function dayTotals(orders, day) {
  const totals = {};
  for (const order of orders) {
    const placed = placedOn(order, day);
    const shipped = shippedOn(order, day);
    if (!placed && !shipped) continue;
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
