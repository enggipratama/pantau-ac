import type { EventRec, PartRow } from "./engine";

export function serviceWindow(target: number | null, last: number | null) {
  if (target == null || last == null || target <= last || last < 0) return null;
  const hm = Math.floor(target / 250) * 250;
  if (hm <= last) return null;
  const tier = hm % 2000 === 0 ? 4 : hm % 1000 === 0 ? 3 : hm % 500 === 0 ? 2 : 1;
  return { hm, tier };
}

export function serviceFlags(parts: PartRow[], events: EventRec[], today: string) {
  const counts = new Map<string, number>();
  const start = Date.parse(today) - 29 * 86400000;
  for (const e of events) {
    if (e.jenis !== "GANTI KOMPONEN" || e.tanggal > today || Date.parse(e.tanggal) < start)
      continue;
    if (
      !/\b(BUS|BD|breakdown|unscheduled?|AC panas)\b/i.test(e.problem || "") ||
      /\b(GOH|midlife|PS\s*\d*|scheduled)\b/i.test(e.problem || "")
    )
      continue;
    counts.set(e.cn, (counts.get(e.cn) || 0) + 1);
  }
  return {
    repeated: [...counts].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]),
    early: parts.filter(
      (p) =>
        !p.aktif &&
        p.lifetimeRiwayat != null &&
        p.lifetimeRiwayat >= 0 &&
        p.spoHm != null &&
        p.lifetimeRiwayat < p.spoHm * 0.8,
    ),
  };
}
export function forecastDays(today: string, plan: string | null) {
  return plan ? (Date.parse(plan) - Date.parse(today)) / 86400000 : NaN;
}
