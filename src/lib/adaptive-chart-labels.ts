/** Select labels with conservative horizontal spacing; never remove chart data. */
export function adaptiveLabels(values: readonly (number | null)[], plotWidth: number, format: (value: number) => string, centered = false): Set<number> {
  const valid = values.flatMap((v, i) => v != null && Number.isFinite(v) ? [i] : []);
  if (!valid.length || plotWidth <= 0) return new Set();
  const spacing = Math.max(32, ...valid.map(i => format(values[i]!).length * 7 + 12));
  const step = plotWidth / Math.max(1, centered ? values.length : values.length - 1);
  const first = valid[0], last = valid[valid.length - 1];
  const min = valid.reduce((a,b) => values[a]! <= values[b]! ? a : b);
  const max = valid.reduce((a,b) => values[a]! >= values[b]! ? a : b);
  const selected = new Set<number>();
  for (const i of [last, first, min, max, ...valid]) {
    if ([...selected].every(j => Math.abs(i-j)*step >= spacing)) selected.add(i);
  }
  return selected;
}
export const chartNumber = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 1 });

/** Compact visible units without changing the metric or its tooltip. */
export function compactChartUnit(unit: string): string {
  if (/^catatan(?: |$)/i.test(unit)) return "catatan";
  if (/^part(?: |$)/i.test(unit)) return "part";
  return unit;
}
export function chartValueLabel(value: number, unit: string, format = chartNumber): string {
  const suffix = compactChartUnit(unit);
  return format(value) + (suffix ? " " + suffix : "");
}
