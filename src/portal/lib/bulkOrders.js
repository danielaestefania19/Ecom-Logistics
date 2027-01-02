import { isAmazonOrderNumber } from "./amazonCodes";

/** Amazon order numbers pasted without dashes get them back: 11112345671234567 → 111-1234567-1234567. */
export function tidyOrderNumber(raw) {
  const text = (raw ?? "").trim();
  const digits = text.replace(/[\s-]/g, "");
  return /^\d{17}$/.test(digits) ? `${digits.slice(0, 3)}-${digits.slice(3, 10)}-${digits.slice(10)}` : text;
}

const untouched = (r) => !r.ref.trim() && !r.tracking.trim() && !r.label;
const wholePositive = (v) => /^\d+$/.test(String(v).trim()) && Number(v) > 0;

/**
 * Turns the typed lines into orders. Lines that share an order number are one order with several
 * products. Blank lines are skipped; `problems` says what's wrong per line id.
 */
export function buildOrders(rows) {
  const problems = {};
  const byRef = new Map();
  for (const r of rows) {
    if (untouched(r)) continue;
    const ref = tidyOrderNumber(r.ref);
    if (!isAmazonOrderNumber(ref)) problems[r.id] = "badAmazonOrder";
    else if (!r.product_id) problems[r.id] = "noProduct";
    else if (!wholePositive(r.qty)) problems[r.id] = "noQty";
    if (problems[r.id]) continue;
    if (!byRef.has(ref)) byRef.set(ref, { ref, tracking: "", carrier: "", packaging: "", labels: [], lines: [], rowIds: [] });
    const order = byRef.get(ref);
    order.tracking ||= r.tracking.trim();
    order.carrier ||= r.carrier ?? "";
    order.packaging ||= r.packaging ?? "";
    if (r.label) order.labels.push(r.label);
    const line = order.lines.find((l) => l.product_id === r.product_id);
    if (line) line.qty += Number(r.qty);
    else order.lines.push({ product_id: r.product_id, qty: Number(r.qty) });
    order.rowIds.push(r.id);
  }
  return { orders: [...byRef.values()], problems };
}
