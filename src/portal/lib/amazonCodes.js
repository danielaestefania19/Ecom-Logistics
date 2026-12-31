import { normalizeCode } from "./scan";

// A book's ASIN is its ISBN-10: nine digits plus a check digit (0–9 or X).
const isIsbn10 = (code) =>
  /^\d{9}[\dX]$/.test(code) &&
  [...code].reduce((sum, c, i) => sum + (c === "X" ? 10 : Number(c)) * (10 - i), 0) % 11 === 0;

const isAsin = (code) => /^B0[A-Z0-9]{8}$/.test(code) || isIsbn10(code);

/** Why a code can't be an ASIN (a key under newOrder.codes), or null when it's fine. */
export function asinProblem(raw) {
  const code = normalizeCode(raw);
  if (!code) return "asinMissing";
  if (isAsin(code)) return null;
  return code.startsWith("X0") ? "asinIsFnsku" : "asinBad";
}

/** Why a code can't be an FNSKU, or null. With the manufacturer barcode, Amazon shows the ASIN as the FNSKU. */
export function fnskuProblem(raw) {
  const code = normalizeCode(raw);
  if (!code) return "fnskuMissing";
  return /^X00[A-Z0-9]{7}$/.test(code) || isAsin(code) ? null : "fnskuBad";
}
