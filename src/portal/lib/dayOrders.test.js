import { describe, expect, it } from "vitest";
import { dayRange, dayTotals } from "./dayOrders";

const at = (d, h) => new Date(2027, 0, d, h).toISOString();
const line = (product_id, qty) => ({ product_id, qty });

describe("dayTotals", () => {
  it("counts a day's orders and shipments per product", () => {
    const orders = [
      { status: "pending", created_at: at(2, 0), fulfillment_lines: [line("a", 2), line("b", 1)] },
      { status: "shipped", created_at: at(2, 9), shipped_at: at(2, 15), fulfillment_lines: [line("a", 3)] },
      { status: "shipped", created_at: at(1, 9), shipped_at: at(2, 10), fulfillment_lines: [line("b", 4)] },
      { status: "cancelled", created_at: at(2, 9), fulfillment_lines: [line("a", 50)] },
      { status: "pending", created_at: at(3, 0), fulfillment_lines: [line("a", 9)] },
    ];
    expect(dayTotals(orders, "2027-01-02")).toEqual({
      a: { orders: 2, ordered: 5, shipped: 3 },
      b: { orders: 1, ordered: 1, shipped: 4 },
    });
  });
  it("counts an order once when a product is on two lines", () => {
    const orders = [{ status: "pending", created_at: at(2, 9), fulfillment_lines: [line("a", 1), line("a", 2)] }];
    expect(dayTotals(orders, "2027-01-02").a).toEqual({ orders: 1, ordered: 3, shipped: 0 });
  });
  it("covers the last day of a month", () => {
    expect(dayRange("2027-01-31")[1]).toEqual(new Date(2027, 1, 1));
  });
});
