import { describe, expect, it } from "vitest";
import { dayRange, placedOn, shippedOn } from "./dayOrders";

const at = (d, h) => new Date(2027, 0, d, h).toISOString();

describe("placedOn and shippedOn", () => {
  it("go by the local calendar day", () => {
    expect(placedOn({ status: "pending", created_at: at(2, 0) }, "2027-01-02")).toBe(true);
    expect(placedOn({ status: "pending", created_at: at(3, 0) }, "2027-01-02")).toBe(false);
    const late = { status: "shipped", created_at: at(1, 9), shipped_at: at(2, 10) };
    expect([placedOn(late, "2027-01-02"), shippedOn(late, "2027-01-02")]).toEqual([false, true]);
  });
  it("leave out cancelled orders and ones not shipped yet", () => {
    expect(placedOn({ status: "cancelled", created_at: at(2, 9) }, "2027-01-02")).toBe(false);
    expect(shippedOn({ status: "packed", shipped_at: null }, "2027-01-02")).toBe(false);
  });
  it("cover the last day of a month", () => {
    expect(dayRange("2027-01-31")[1]).toEqual(new Date(2027, 1, 1));
  });
});
