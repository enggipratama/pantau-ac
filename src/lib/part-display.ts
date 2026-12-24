import { daysFrom } from "@/lib/insights";
import { addMonthsISO, type Kpis, type PartRow, type StatusName } from "@/lib/engine";

/**
 * Numbers for the Daftar card. The engine keeps Excel's clamped values
 * (umur aktual and sisa HM never below 0, sisa hari counted from the base
 * date), which read as "0 HM, 0%, sisa 0 hari" on a part that is long overdue
 * or whose unit HM has not been updated since install. The card shows today's
 * view instead: ACTUAL wear from the last reading as the primary figure, the
 * stale-HM estimate as a separate secondary figure, signed remaining HM for
 * both, and signed days to the planned date (negative = plan date past).
 */
export type CardNumbers = {
  used: number | null;
  estimated: boolean;
  percent: number | null;
  sisaHm: number | null;
  sisaHari: number | null;
};

export function cardNumbers(part: PartRow, today: string): CardNumbers {
  const hmUpdated =
    part.hmTerakhir != null &&
    part.hmGanti != null &&
    (part.hmTerakhir > part.hmGanti || (part.tglHm != null && part.tglHm > part.tglGanti));
  const estimated = !hmUpdated && part.estimasi != null && part.estimasi > (part.aktual ?? 0);
  // Primary figure is always the actual wear; the estimate is shown separately.
  const used = part.aktual;
  const spo = part.spoHm && part.spoHm > 0 ? part.spoHm : null;
  return {
    used,
    estimated,
    percent: spo != null && used != null ? Math.round((used / spo) * 100) : null,
    sisaHm: spo != null && used != null ? Math.round(spo - used) : part.sisaHm, // actual remaining, signed
    sisaHari: part.tglPlan ? daysFrom(today, part.tglPlan) : null,
  };
}

/** "-32 hari" for overdue, "14 hari" ahead. */
export function signedDays(days: number | null): string {
  if (days == null) return "-";
  return `${days < 0 ? "−" : ""}${Math.abs(days).toLocaleString("id-ID")} hari`;
}

export function signedHm(value: number | null): string {
  if (value == null) return "-";
  return `${value < 0 ? "−" : ""}${Math.abs(Math.round(value)).toLocaleString("id-ID")}`;
}

/** One display value for Sisa HM across dashboard lists and unit Part cards. */
export function displaySisaHm(part: PartRow, today: string): number | null {
  const figure = hmFigure(part, today);
  return figure?.actualSisaHm ?? cardNumbers(part, today).sisaHm;
}

/** Sort by the signed actual value shown in the list. The planning value stops at zero. */
export function compareRemainingHm(a: PartRow, b: PartRow, today: string): number {
  const left = displaySisaHm(a, today) ?? Infinity;
  const right = displaySisaHm(b, today) ?? Infinity;
  return left === right ? a.cn.localeCompare(b.cn, "id") : left - right;
}

/** Estimated remaining HM when the reading is stale; null when fresh. */
export function displaySisaEstimasiHm(part: PartRow, today: string): number | null {
  return hmFigure(part, today)?.estimatedSisaHm ?? null;
}

/* ------------------------------------------------------------------------ */
/* One primary HM figure per part (DISPLAY ONLY: status and KPIs still come  */
/* from the engine, which matches Excel v6).                                 */
/* ------------------------------------------------------------------------ */

/** A unit HM reading older than this many days is projected forward. */
export const STALE_HM_DAYS = 7;
/** Flag the HM/hari average when the last stretch of readings is off by more than this. */
export const AVG_CHECK_TOLERANCE = 0.25;

export type HmFigure = {
  kind: "aktual" | "estimasi";
  /** Wear shown on the card: actual, or actual + HM/hari x days since the reading. */
  used: number;
  /** The last real reading, and the date it was taken (unit HM, not wear). */
  actualUsed: number;
  actualDate: string;
  unitHmActual: number | null;
  unitHmNow: number | null;
  days: number;
  avg: number | null;
  spo: number | null;
  percent: number | null;
  sisaHm: number | null;
  /** Actual indicator: wear/percent/remaining from the last real reading. */
  actualPercent: number | null;
  actualSisaHm: number | null;
  /** Estimate indicator: only when the reading is stale, else null. */
  estimatedUsed: number | null;
  estimatedPercent: number | null;
  estimatedSisaHm: number | null;
};

export function hmFigure(part: PartRow, today: string): HmFigure | null {
  if (part.aktual == null || part.hmGanti == null) return null;
  const days = Math.max(0, daysFrom(part.tglDasar, today));
  const stale = days > STALE_HM_DAYS && part.avg != null && part.avg > 0;
  const used = stale ? Math.round(part.aktual + (part.avg as number) * days) : part.aktual;
  const unitHmActual = part.tglDasar === part.tglHm && part.hmTerakhir != null && part.tglHm >= part.tglGanti ? part.hmTerakhir : part.hmGanti;
  const spo = part.spoHm && part.spoHm > 0 ? part.spoHm : null;
  return {
    kind: stale ? "estimasi" : "aktual",
    used,
    actualUsed: part.aktual,
    actualDate: part.tglDasar,
    unitHmActual,
    unitHmNow: unitHmActual == null ? null : stale ? Math.round(unitHmActual + (part.avg as number) * days) : unitHmActual,
    days,
    avg: part.avg,
    spo,
    percent: spo == null ? null : Math.round((used / spo) * 100),
    sisaHm: spo == null ? null : Math.round(spo - used),
    actualPercent: spo == null ? null : Math.round((part.aktual / spo) * 100),
    actualSisaHm: spo == null ? null : Math.round(spo - part.aktual),
    estimatedUsed: stale ? used : null,
    estimatedPercent: stale && spo != null ? Math.round((used / spo) * 100) : null,
    estimatedSisaHm: stale && spo != null ? Math.round(spo - used) : null,
  };
}

export type AvgCheck = {
  fromDate: string;
  fromHm: number;
  toDate: string;
  toHm: number;
  days: number;
  /** What the HM/hari average predicted for the stretch vs what the hour meter showed. */
  predicted: number;
  actual: number;
  measuredRate: number;
  diffPct: number;
  suspect: boolean;
};

type HmEvent = { cn: string; tanggal: string; hm: number | null };

/**
 * Back-test the HM/hari average on the unit's own readings: from the newest
 * reading, go back to the latest one at least STALE_HM_DAYS earlier, and
 * compare the predicted rise (avg x days) with the real rise.
 */
export function avgCheck(events: HmEvent[], cn: string, avg: number | null): AvgCheck | null {
  if (avg == null || avg <= 0) return null;
  const byDate = new Map<string, number>();
  for (const e of events) {
    if (e.cn !== cn || e.hm == null) continue;
    const prev = byDate.get(e.tanggal);
    if (prev === undefined || e.hm > prev) byDate.set(e.tanggal, e.hm);
  }
  const dates = [...byDate.keys()].sort();
  if (dates.length < 2) return null;
  const toDate = dates[dates.length - 1];
  let fromDate: string | null = null;
  for (let i = dates.length - 2; i >= 0; i--) {
    if (daysFrom(dates[i], toDate) >= STALE_HM_DAYS) {
      fromDate = dates[i];
      break;
    }
  }
  if (!fromDate) return null;
  const days = daysFrom(fromDate, toDate);
  const fromHm = byDate.get(fromDate)!;
  const toHm = byDate.get(toDate)!;
  const actual = toHm - fromHm;
  const predicted = avg * days;
  if (actual < 0 || predicted <= 0) return null;
  const diffPct = Math.abs(actual - predicted) / predicted;
  return { fromDate, fromHm, toDate, toHm, days, predicted: Math.round(predicted), actual, measuredRate: actual / days, diffPct, suspect: diffPct > AVG_CHECK_TOLERANCE };
}

/** One check per unit, for lists that render many cards. */
export function avgChecksByUnit(events: HmEvent[], parts: PartRow[]): Map<string, AvgCheck | null> {
  const out = new Map<string, AvgCheck | null>();
  for (const part of parts) {
    if (!out.has(part.cn)) out.set(part.cn, avgCheck(events, part.cn, part.avg));
  }
  return out;
}

/* ------------------------------------------------------------------------ */
/* PREPARED, OFF: status from the worst-case figure. Waiting for the owner's  */
/* decision because it changes status counts versus Excel v6. Nothing reads   */
/* this unless the flag is turned on.                                        */
/* ------------------------------------------------------------------------ */

export const STATUS_USES_WORST_CASE = false;

/**
 * Worst case = the highest wear among: the actual reading, the estimate with
 * the HM/hari in use, and the estimate with the unit's own measured HM/hari.
 * The plan date is projected from today at the rate that produced it.
 */
export function worstCaseStatus(part: PartRow, today: string, measuredRate: number | null): StatusName | null {
  if (part.aktual == null || part.spoHm == null || part.spoHm <= 0) return part.status;
  const days = Math.max(0, daysFrom(part.tglDasar, today));
  const options: { used: number; rate: number }[] = [];
  if (part.avg != null && part.avg > 0) options.push({ used: part.aktual + part.avg * days, rate: part.avg });
  if (measuredRate != null && measuredRate > 0) options.push({ used: part.aktual + measuredRate * days, rate: measuredRate });
  if (!options.length) return part.status;
  const worst = options.reduce((a, b) => (b.used > a.used ? b : a));
  const planDays = (part.spoHm - worst.used) / worst.rate;
  const monthOut = daysFrom(today, addMonthsISO(today, 1));
  const twoMonthsOut = daysFrom(today, addMonthsISO(today, 2));
  if (planDays < 0) return "OVERDUE";
  if (planDays <= monthOut) return "URGENT PREPARE";
  if (planDays <= twoMonthsOut) return "PREPARE PART";
  return "AMAN";
}

/** Status the UI should show: the engine's, unless the worst-case flag is on. */
export function displayStatus(part: PartRow, today: string, measuredRate: number | null): StatusName | null {
  return STATUS_USES_WORST_CASE ? worstCaseStatus(part, today, measuredRate) : part.status;
}

/**
 * With STATUS_USES_WORST_CASE on, re-derive status, plan date and the status
 * KPIs from the worst-case figure. Called once in the loader; a no-op when off.
 */
export function applyWorstCase<R extends { kpis: Kpis; parts: PartRow[] }>(report: R, measured: Map<string, number | null>, today: string, force = false): R {
  if (!STATUS_USES_WORST_CASE && !force) return report;
  const parts = report.parts.map((part) => {
    if (!part.aktif) return part;
    const status = worstCaseStatus(part, today, measured.get(part.cn) ?? null);
    if (status === part.status) return part;
    return { ...part, status };
  });
  const aktif = parts.filter((part) => part.aktif);
  const count = (s: StatusName) => aktif.filter((part) => part.status === s).length;
  return {
    ...report,
    parts,
    kpis: { ...report.kpis, aman: count("AMAN"), prepare: count("PREPARE PART"), urgent: count("URGENT PREPARE"), cekHm: count("CEK HM"), overdue: count("OVERDUE") },
  };
}
