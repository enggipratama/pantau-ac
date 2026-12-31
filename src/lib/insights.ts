import { addMonthsISO, monthKey, monthLabel, type PartRow, type StatusName } from "@/lib/engine";

export const STATUS_ORDER: StatusName[] = ["OVERDUE", "CEK HM", "URGENT PREPARE", "PREPARE PART", "AMAN"];

const SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export const MONTH_SHORT = SHORT;

export type StatusCounts = Record<StatusName, number>;

export function emptyCounts(): StatusCounts {
  return { AMAN: 0, "PREPARE PART": 0, "URGENT PREPARE": 0, "CEK HM": 0, OVERDUE: 0 };
}

export function countStatus(parts: PartRow[]): StatusCounts {
  const counts = emptyCounts();
  for (const part of parts) {
    if (part.status) counts[part.status] += 1;
  }
  return counts;
}

export function sumCounts(counts: StatusCounts): number {
  return STATUS_ORDER.reduce((sum, key) => sum + counts[key], 0);
}

export function percent(part: number, total: number): string {
  if (!total) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

export {wholePercentages} from "./status-percent.ts";

export function daysFrom(today: string, iso: string): number {
  const [y, m, d] = today.split("-").map(Number);
  const [y2, m2, d2] = iso.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y, m - 1, d)) / 86400000);
}

export function relativeDay(days: number): string {
  if (days === 0) return "hari ini";
  if (days > 0) return `${days.toLocaleString("id-ID")} hari lagi`;
  return `lewat ${Math.abs(days).toLocaleString("id-ID")} hari`;
}

export function shortMonth(isoMonth: string): string {
  const [year, month] = isoMonth.split("-").map(Number);
  return `${SHORT[month - 1]} ${String(year).slice(2)}`;
}

export type PeriodStatusCounts = StatusCounts & { unclassified: number };

/** Missing status is a real cohort, not a zero or absent installation record. */
function emptyPeriodCounts(): PeriodStatusCounts {
  return { ...emptyCounts(), unclassified:0 };
}

export type MonthStatus = PeriodStatusCounts & {
  month: string;
  label: string;
  phase: "lalu" | "ini" | "depan";
  total: number;
};

function monthWindow(today: string, from: number, to: number): MonthStatus[] {
  const current = monthKey(today);
  const months: MonthStatus[] = [];
  for (let offset = from; offset <= to; offset += 1) {
    const key = monthKey(addMonthsISO(today, offset));
    months.push({
      month: key,
      label: shortMonth(key),
      phase: key < current ? "lalu" : key > current ? "depan" : "ini",
      total: 0,
      ...emptyPeriodCounts(),
    });
  }
  return months;
}

function fillMonths(months: MonthStatus[], parts: PartRow[], dateOf: (part: PartRow) => string | null, includeUnclassified = false) {
  const index = new Map(months.map((month, at) => [month.month, at]));
  for (const part of parts) {
    if (!part.aktif || (!part.status && !includeUnclassified)) continue;
    const date = dateOf(part);
    if (!date) continue;
    const slot = index.get(monthKey(date));
    if (slot == null) continue;
    const month = months[slot];
    if (part.status) month[part.status] += 1;
    else month.unclassified += 1;
    month.total += 1;
  }
}

export function installedMonths(parts: PartRow[], today: string): { months: MonthStatus[]; older: number } {
  const months = monthWindow(today, -6, 0);
  const aktif = parts.filter((part) => part.aktif);
  fillMonths(months, aktif, (part) => part.tglGanti,true);
  const first = months[0]?.month ?? monthKey(today);
  const older = aktif.filter((part) => monthKey(part.tglGanti) < first).length;
  return { months, older };
}

export function yearStatus(parts: PartRow[], year: number, today: string, dateOf: (part: PartRow) => string | null, includeUnclassified = false): MonthStatus[] {
  const current = monthKey(today);
  const months: MonthStatus[] = MONTH_SHORT.map((label, index) => {
    const key = `${year}-${String(index + 1).padStart(2, "0")}`;
    return {
      month: key,
      label,
      phase: key < current ? "lalu" : key > current ? "depan" : "ini",
      total: 0,
      ...emptyPeriodCounts(),
    };
  });
  fillMonths(months, parts, dateOf,includeUnclassified);
  return months;
}

export type NameStatus = PeriodStatusCounts & { name: string; total: number };

export function namesInMonth(
  parts: PartRow[],
  month: string,
  dateOf: (part: PartRow) => string | null,
  nameOf: (part: PartRow) => string,
  includeUnclassified = false,
): NameStatus[] {
  const map = new Map<string, NameStatus>();
  for (const part of parts) {
    if (!part.aktif || (!part.status && !includeUnclassified)) continue;
    const date = dateOf(part);
    if (!date || monthKey(date) !== month) continue;
    const name = nameOf(part).trim() || "Lainnya";
    const row = map.get(name) ?? { name, total: 0, ...emptyPeriodCounts() };
    if (part.status) row[part.status] += 1;
    else row.unclassified += 1;
    row.total += 1;
    map.set(name, row);
  }
  return [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "id"));
}

export function allYearStatus(parts: PartRow[], dateOf: (part: PartRow) => string | null, includeUnclassified = false): YearStatus[] {
  const years = new Set<number>();
  for (const part of parts) {
    if (!part.aktif || (!part.status && !includeUnclassified)) continue;
    const date = dateOf(part);
    if (!date) continue;
    const year = Number(date.slice(0, 4));
    if (year > 2000 && year < 2100) years.add(year);
  }
  const rows: YearStatus[] = [...years].sort((a, b) => a - b).map((year) => ({
    year,
    label: String(year),
    total: 0,
    ...emptyPeriodCounts(),
  }));
  const index = new Map(rows.map((row, at) => [row.year, at]));
  for (const part of parts) {
    if (!part.aktif || (!part.status && !includeUnclassified)) continue;
    const date = dateOf(part);
    if (!date) continue;
    const slot = index.get(Number(date.slice(0, 4)));
    if (slot == null) continue;
    const row = rows[slot];
    if (part.status) row[part.status] += 1;
    else row.unclassified += 1;
    row.total += 1;
  }
  return rows;
}

export type YearStatus = PeriodStatusCounts & { year: number; label: string; total: number };

/** A period is a year or month prefix; an empty prefix means all dated records. */
export function matchesPeriod(date: string | null | undefined, period: string): boolean {
  return !period || Boolean(date?.startsWith(period));
}

/** Daily counts for exactly one calendar month (including leap days). */
export function monthDayCounts(dates: string[], year: number, month: number): MonthPoint[] {
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  const counts = new Map<string, number>();
  for (const date of dates) if (matchesPeriod(date, prefix)) counts.set(date, (counts.get(date) ?? 0) + 1);
  return Array.from({length: new Date(Date.UTC(year, month, 0)).getUTCDate()}, (_, i) => {
    const day = i + 1;
    const key = `${prefix}-${String(day).padStart(2, "0")}`;
    return { month: key, label: `${day} ${monthLabel(prefix)}`, short: String(day), count: counts.get(key) ?? 0 };
  });
}

export function allYearCounts(dates: string[]): MonthPoint[] {
  const counts = new Map<string, number>();
  for (const iso of dates) {
    if (!iso) continue;
    const year = iso.slice(0, 4);
    counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([year, count]) => ({ month: year, label: year, short: year, count }));
}

export function yearCounts(dates: string[], year: number): MonthPoint[] {
  const counts = new Map(MONTH_SHORT.map((_, index) => [`${year}-${String(index + 1).padStart(2, "0")}`, 0]));
  for (const iso of dates) {
    if (!iso) continue;
    const key = monthKey(iso);
    if (!counts.has(key)) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return MONTH_SHORT.map((short, index) => {
    const month = `${year}-${String(index + 1).padStart(2, "0")}`;
    return { month, label: monthLabel(month), short, count: counts.get(month) ?? 0 };
  });
}

export type RankRow = {
  name: string;
  counts: StatusCounts;
  total: number;
  risk: number;
  attention: number;
  unclassified: number;
};

export function rankGroups(parts: PartRow[], keyOf: (part: PartRow) => string): RankRow[] {
  const map = new Map<string, { counts: StatusCounts; total: number }>();
  for (const part of parts) {
    if (!part.aktif) continue;
    const name = keyOf(part).trim() || "Belum diisi";
    const row = map.get(name) ?? { counts: emptyCounts(), total: 0 };
    row.total++;
    if (part.status) row.counts[part.status] += 1;
    map.set(name, row);
  }
  return [...map.entries()]
    .map(([name, {counts,total}]) => ({
      name, counts, total,
      attention: counts.OVERDUE + counts["CEK HM"] + counts["URGENT PREPARE"] + counts["PREPARE PART"],
      unclassified: total - sumCounts(counts),
      risk: counts.OVERDUE * 3 + counts["CEK HM"] * 2 + counts["URGENT PREPARE"] * 2 + counts["PREPARE PART"],
    }))
    .sort((a, b) => b.attention - a.attention || b.unclassified - a.unclassified || b.total - a.total || a.name.localeCompare(b.name, "id"));
}

export type MonthPoint = { month: string; label: string; short: string; count: number };

export function bucketByMonth(dates: string[]): MonthPoint[] {
  const map = new Map<string, number>();
  for (const iso of dates) {
    if (!iso) continue;
    const key = monthKey(iso);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, count]) => ({
      month,
      label: monthLabel(month),
      short: shortMonth(month),
      count,
    }));
}

export function withAverage<T extends { count: number }>(rows: T[], window = 3): (T & { rata: number })[] {
  return rows.map((row, index) => {
    const slice = rows.slice(Math.max(0, index - window + 1), index + 1);
    const sum = slice.reduce((total, item) => total + item.count, 0);
    return { ...row, rata: Math.round((sum / slice.length) * 10) / 10 };
  });
}

export function trendStats(rows: { label: string; count: number }[]) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const months = rows.length;
  const peak = rows.reduce<{ label: string; count: number } | null>((best, row) => {
    if (row.count > 0 && (!best || row.count > best.count)) return { label: row.label, count: row.count };
    return best;
  }, null);
  return {
    total,
    months,
    avg: months ? total / months : 0,
    peak,
    last3: rows.slice(-3).reduce((sum, row) => sum + row.count, 0),
    prev3: rows.slice(-6, -3).reduce((sum, row) => sum + row.count, 0),
  };
}

export function trendSentence(stats: ReturnType<typeof trendStats>, noun: string, unit: "hari" | "bulan" | "tahun" = "bulan"): string {
  if (stats.months === 0) return `Belum ada ${noun} pada filter ini.`;
  const avg = Number.isInteger(stats.avg) ? String(stats.avg) : stats.avg.toLocaleString("id-ID", { maximumFractionDigits: 1 });
  const peak = stats.peak ? ` · terbanyak ${stats.peak.label} (${stats.peak.count.toLocaleString("id-ID")})` : "";
  return `${stats.total.toLocaleString("id-ID")} ${noun} / ${stats.months} ${unit} · rata-rata ${avg}/${unit}${peak}.`;
}
