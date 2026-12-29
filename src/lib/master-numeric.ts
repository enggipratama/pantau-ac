/** Decimal HM/day value: plain decimal with Indonesian comma OR dot.
 * Reject grouping, whitespace inside numbers, signs, exponent and mixed
 * separators instead of silently coercing invalid input. */
export function parseHmPerDay(raw:string):number {
  const text=raw.trim();
  if(!/^\d+(?:[.,]\d+)?$/.test(text))return NaN;
  const n=Number(text.replace(",","."));
  return Number.isFinite(n)&&n>=0&&n<=24?n:NaN;
}
