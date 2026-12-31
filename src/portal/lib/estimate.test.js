import { describe, expect, it } from "vitest";
import { estimateMonth, estimateOrder, invoiceLines, volumeDiscount } from "./estimate";

describe("volumeDiscount", () => {
  it("follows the public tiers", () => {
    expect(volumeDiscount(500)).toBe(0);
    expect(volumeDiscount(501)).toBe(0.1);
    expect(volumeDiscount(1499)).toBe(0.1);
    expect(volumeDiscount(1500)).toBe(0.15);
  });
});

describe("estimateOrder", () => {
  it("prices a typical small order (N&M SHOP style)", () => {
    const est = estimateOrder({
      items: [
        { expected_qty: 200, prep_type: "polybag" },
        { expected_qty: 118, prep_type: "standard" },
      ],
      totalCases: 28,
      pallets: 1,
      extras: ["pallet"],
    });
    // 118×0.70 + 200×0.95 + 28×3 + 1×15 + 1×20
    expect(est.units).toBe(318);
    expect(est.total).toBe(391.6);
  });

  it("applies the floored tier rate like the pricing page", () => {
    expect(estimateOrder({ items: [{ expected_qty: 600 }] }).lines[0].rate).toBe(0.63);
    expect(estimateOrder({ items: [{ expected_qty: 1500 }] }).lines[0].rate).toBe(0.59);
    expect(estimateOrder({ items: [{ expected_qty: 1500 }] }).total).toBe(885);
  });

  it("charges per-unit extras on total units and pallet extras at least once", () => {
    const est = estimateOrder({ items: [{ expected_qty: 10 }], extras: ["coupon_insert", "pallet_wrap"] });
    expect(est.lines.map((l) => l.key)).toEqual(["prep_standard", "pallet_wrap", "coupon_insert"]);
    expect(est.total).toBe(10 * 0.7 + 20 + 10 * 0.5);
  });

  it("ignores empty or invalid quantities", () => {
    expect(estimateOrder({ items: [{ expected_qty: "" }, { expected_qty: -3 }] })).toMatchObject({ units: 0, total: 0 });
  });
});

describe("custom label", () => {
  it("bills only the units of the SKUs marked for it", () => {
    const est = estimateOrder({
      items: [
        { expected_qty: 100, custom_label: true },
        { expected_qty: 40 },
      ],
      extras: ["custom_label"],
    });
    expect(est.lines.find((l) => l.key === "custom_label")).toEqual({ key: "custom_label", qty: 100, rate: 0.3, total: 30 });
  });
});

describe("invoiceLines", () => {
  const labels = { prep_standard: "Prep", case_receiving: "Cases" };

  it("bills good units counted at receiving, else expected, ignoring a partial FNSKU scan", () => {
    const lines = invoiceLines(
      {
        type: "prep",
        total_cases: 2,
        pallets: 0,
        order_items: [
          { expected_qty: 100, received_qty: 98, damaged_qty: 1, prepped_qty: 5 },
          { expected_qty: 50, received_qty: 0, prepped_qty: 0 },
          { expected_qty: 10, received_qty: null, prepped_qty: 0 },
        ],
      },
      labels,
    );
    expect(lines).toEqual([
      { key: "prep_standard", description: "Prep", quantity: 107, unit_amount: 70 },
      { key: "case_receiving", description: "Cases", quantity: 2, unit_amount: 300 },
    ]);
  });

  it("keeps the volume discount of the full received order (order #1012 case)", () => {
    const lines = invoiceLines(
      {
        type: "prep",
        total_cases: 8,
        order_items: [
          { expected_qty: 1000, received_qty: 1000, damaged_qty: 1, prepped_qty: 1 },
          { expected_qty: 250, received_qty: 250, prepped_qty: 250 },
        ],
      },
      labels,
    );
    expect(lines[0]).toEqual({ key: "prep_standard", description: "Prep", quantity: 1249, unit_amount: 63 });
  });

  it("leaves prep off 3PL inbound orders", () => {
    const lines = invoiceLines({ type: "3pl", total_cases: 3, order_items: [{ expected_qty: 40 }] }, labels);
    expect(lines.map((l) => l.description)).toEqual(["Cases"]);
  });

  it("uses accepted quote prices on received quantities and adds its custom lines", () => {
    const order = {
      type: "prep",
      total_cases: 2,
      order_items: [{ expected_qty: 100, received_qty: 90, prepped_qty: 0 }],
      quote_status: "accepted",
      order_quote_lines: [
        { key: "prep_standard", description: "Prep", quantity: 100, unit_amount: 55 },
        { key: "prep_polybag", description: "Poly", quantity: 10, unit_amount: 90 },
        { key: "prod_MASTERBOX", description: "Master box", quantity: 3, unit_amount: 400 },
        { key: null, description: "Discount", quantity: 1, unit_amount: -1000 },
      ],
    };
    // Quoted polybag units never arrived, so they aren't billed; the Stripe product added by hand is.
    expect(invoiceLines(order, labels)).toEqual([
      { key: "prep_standard", description: "Prep", quantity: 90, unit_amount: 55 },
      { key: "case_receiving", description: "Cases", quantity: 2, unit_amount: 300 },
      { key: "prod_MASTERBOX", description: "Master box", quantity: 3, unit_amount: 400 },
      { key: null, description: "Discount", quantity: 1, unit_amount: -1000 },
    ]);
    // A quote that was only sent doesn't change the invoice.
    expect(invoiceLines({ ...order, quote_status: "sent" }, labels)[0].unit_amount).toBe(70);
  });
});

describe("estimateMonth", () => {
  it("prices pick & pack per order plus monthly storage", () => {
    const est = estimateMonth({
      shippedPackagings: ["small_medium_box", "small_medium_box", "poly_mailer"],
      bins: 2,
      pallets: 1,
    });
    // 2×3.00 + 1×1.60 + 2×10 + 1×45
    expect(est.orders).toBe(3);
    expect(est.total).toBe(72.6);
  });

  it("applies the volume tier by monthly order count", () => {
    const est = estimateMonth({ shippedPackagings: Array(600).fill("large_box") });
    expect(est.lines[0].rate).toBe(3.15);
  });

  it("keeps exact cents when a discount lands on a whole cent", () => {
    const est = estimateMonth({ shippedPackagings: Array(1500).fill("small_medium_box") });
    expect(est.lines[0].rate).toBe(2.55);
  });
});
