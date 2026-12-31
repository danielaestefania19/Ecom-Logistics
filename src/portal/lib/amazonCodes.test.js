import { describe, expect, it } from "vitest";
import { asinProblem, fnskuProblem } from "./amazonCodes";

describe("asinProblem", () => {
  it("accepts B0 codes and book ISBN-10s, ignoring case and spaces", () => {
    for (const ok of ["B0CXYZ1234", " b0cxyz1234 ", "0306406152", "080442957X"]) expect(asinProblem(ok)).toBe(null);
  });

  it("explains what is wrong", () => {
    expect(asinProblem(" ")).toBe("asinMissing");
    expect(asinProblem("X001AB2CD3")).toBe("asinIsFnsku");
    for (const bad of ["B0CXYZ123", "B0CXYZ12345", "MUG-BLUE", "0306406153", "B1CXYZ1234"]) expect(asinProblem(bad)).toBe("asinBad");
  });
});

describe("fnskuProblem", () => {
  it("accepts X00 codes, and ASINs for products on the manufacturer barcode", () => {
    expect(fnskuProblem("x001ab2cd3")).toBe(null);
    expect(fnskuProblem("")).toBe("fnskuMissing");
    expect(fnskuProblem("B0CXYZ1234")).toBe(null);
    for (const bad of ["X001AB2CD34", "X001AB2CD", "X101AB2CD3", "012345678905"]) expect(fnskuProblem(bad)).toBe("fnskuBad");
  });
});
