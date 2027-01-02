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
