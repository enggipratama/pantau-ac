/**
 * The one month X-axis for every chart (Hari ini status bars, Tren): every month labelled, short Indonesian
 * month name ("Jan", "Feb" … or "Jan 26"), 10px on phones / 12px from 640px, no axis or tick line.
 * Spread onto <XAxis {...monthAxisProps(narrow)} dataKey="…" />.
 */
export function monthAxisProps(narrow: boolean) {
  return {
    interval: 0 as const,
    tick: { fontSize: narrow ? 10 : 12 },
    height: 30,
    axisLine: false,
    tickLine: false,
  };
}
