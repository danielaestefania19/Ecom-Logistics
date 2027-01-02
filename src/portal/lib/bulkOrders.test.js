import { describe, expect, it } from "vitest";
import { buildOrders, tidyOrderNumber } from "./bulkOrders";

const row = (id, over) => ({ id, ref: "111-1234567-1234567", product_id: "a", qty: "1", tracking: "", label: null, ...over });

describe("tidyOrderNumber", () => {
  it("adds the dashes back and leaves anything else alone", () => {
    expect(tidyOrderNumber("11112345671234567")).toBe("111-1234567-1234567");
    expect(tidyOrderNumber(" 111-1234567-1234567 ")).toBe("111-1234567-1234567");
    expect(tidyOrderNumber("1234")).toBe("1234");
  });
});

describe("buildOrders", () => {
  it("joins lines of the same order and keeps its tracking and label", () => {
    const { orders, problems } = buildOrders([
      row(1, { qty: "2", tracking: " 9400 ", carrier: "USPS", packaging: "poly_mailer" }),
      row(2, { ref: "11112345671234567", product_id: "b", label: "file" }),
      row(3, { ref: "222-1234567-1234567" }),
    ]);
    expect(problems).toEqual({});
    expect(orders).toHaveLength(2);
    expect(orders[0]).toEqual({
      ref: "111-1234567-1234567", tracking: "9400", carrier: "USPS", packaging: "poly_mailer", labels: ["file"], rowIds: [1, 2],
      lines: [{ product_id: "a", qty: 2 }, { product_id: "b", qty: 1 }],
    });
  });
  it("skips blank lines but not ones missing only the order number", () => {
    expect(buildOrders([row(1, { ref: "" })])).toEqual({ orders: [], problems: {} });
    expect(buildOrders([row(1, { ref: "", tracking: "9400" })]).problems).toEqual({ 1: "badAmazonOrder" });
  });
  it("says what is wrong with each line", () => {
    const { problems } = buildOrders([row(1, { ref: "12" }), row(2, { product_id: "" }), row(3, { qty: "0" })]);
    expect(problems).toEqual({ 1: "badAmazonOrder", 2: "noProduct", 3: "noQty" });
  });
});
