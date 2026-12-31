import { describe, expect, it } from "vitest";
import { asinProblem, fnskuProblem, isAmazonOrderNumber, upcProblem } from "./amazonCodes";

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
  it("accepts X00 codes only and spots an ASIN in the wrong box", () => {
    expect(fnskuProblem("x001ab2cd3")).toBe(null);
    expect(fnskuProblem("")).toBe("fnskuMissing");
    expect(fnskuProblem("B0CXYZ1234")).toBe("fnskuIsAsin");
    for (const bad of ["X001AB2CD34", "X001AB2CD", "X101AB2CD3", "012345678905"]) expect(fnskuProblem(bad)).toBe("fnskuBad");
  });
});

describe("upcProblem", () => {
  it("accepts UPC and EAN codes with a correct check digit", () => {
    for (const ok of ["036000291452", "0 36000 29145 2", "4006381333931", "9780306406157", "96385074"]) expect(upcProblem(ok)).toBe(null);
    expect(upcProblem("")).toBe("upcMissing");
    for (const bad of ["036000291453", "12345", "B0CXYZ1234", "0360002914"]) expect(upcProblem(bad)).toBe("upcBad");
  });
});

describe("isAmazonOrderNumber", () => {
  it("accepts only the 3-7-7 format", () => {
    expect(isAmazonOrderNumber(" 111-1234567-1234567 ")).toBe(true);
    for (const bad of ["", "#1001", "11112345671234567", "111-123456-1234567"]) expect(isAmazonOrderNumber(bad)).toBe(false);
  });
});
