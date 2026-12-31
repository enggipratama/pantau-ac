import type { WorkCategory } from "./work-category.ts";
import { inferUnitCategory } from "./category-integrity.ts";
import { scanHmQuality, hmIssueInInterval, validHmReading, validHmDate, type HmQualityIssue } from "./hm-quality.ts";
import { buildLifetimeIntervals } from "./post-service.ts";
export type StatusName = "AMAN" | "PREPARE PART" | "URGENT PREPARE" | "CEK HM" | "OVERDUE";

export type UnitRec = {
  cn: string;
  model: string;
  eqType: string;
  kategori: string;
  site: string;
  section: string;
  status: string;
  avgOverride: number | null;
};

export type ComponentRec = {
  id: number;
  nama: string;
  spoHm: number;
  brand: string;
  status: string;
};

export type ProblemRec = { id: number; nama: string; workCategoryCode?:string|null; workCategory?:WorkCategory|null };

export type CategoryRec = {
  id: number;
  nama: string;
  avgHmHari: number;
  sort: number;
};

export type EventRec = {
  id: number;
  jenis: "GANTI KOMPONEN" | "UPDATE HM";
  cn: string;
  tanggal: string;
  hm: number | null;
  komponen: string | null;
  problem: string | null;
  workCategory?:WorkCategory|null;
  mechanicName?: string | null;
  mechanicNameDisplay?: string | null;
  mechanics?: {id:number;name:string;nrp:string;rawName?:string;rawNames?:string[]}[];
  note?: string | null;
};

export type PartRow = {
  id: number;
  cn: string;
  model: string;
  eqType: string;
  kategori: string;
  site: string;
  section: string;
  unitStatus?: string;
  komponen: string;
  problem: string;
  mechanicName?: string | null;
  spoHm: number | null;
  tglGanti: string;
  hmGanti: number | null;
  hmTerakhir: number | null;
  tglHm: string;
  aktual: number | null;
  estimasi: number | null;
  sisaHm: number | null;
  avg: number | null;
  avgSumber: "unit" | "kategori" | "kosong";
  sisaHari: number | null;
  tglDasar: string;
  tglPlan: string | null;
  /** Basis tanggal saat target HM tercapai; interpolasi bukan tanggal pasti. */
  targetDateBasis?: "observed" | "interpolated" | "forecast";
  hmPlanNext: number | null;
  status: StatusName | null;
  cek: string;
  ket: "Aktif" | "Riwayat (sudah diganti lagi)" | "Tanggal perlu dicek";
  aktif: boolean;
  lifetimeRiwayat: number | null;
  lifetimeReplacementDate?: string | null;
  lifetimeReplacementHm?: number | null;
  lifetimeIssue?: string | null;
  /** Suspect HM, kept visible as raw history but excluded from derived calculations. */
  hmQualityIssue?: string | null;
};

export type Kpis = {
  today: string;
  totalGanti: number;
  partAktif: number;
  aman: number;
  prepare: number;
  urgent: number;
  cekHm: number;
  overdue: number;
  bulanDepan: number;
  bulanDepanLabel: string;
  unitTerdaftar: number;
  unitDipantau: number;
};

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function addMonthsISO(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const idx = m - 1 + months;
  const year = y + Math.floor(idx / 12);
  const month = ((idx % 12) + 12) % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(d, last);
  const dt = new Date(Date.UTC(year, month, day));
  return dt.toISOString().slice(0, 10);
}

function utcMidnight(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function daysBetween(from: string, to: string): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / 86400000);
}

function isoFromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function monthLabel(isoMonth: string): string {
  const [y, m] = isoMonth.split("-").map(Number);
  return `${BULAN[m - 1]} ${y}`;
}

function cekBaris(event: EventRec, unit: UnitRec | undefined, knownPart: boolean, today: string, events: EventRec[]): string {
  if (!unit) return "Unit ini belum ada di data master.";
  if (!event.komponen || !knownPart) return "Komponen ini belum ada di data master.";
  if (!event.tanggal || event.hm == null || !Number.isFinite(event.hm)) return "Angka HM belum diisi. Isi lewat Catat, tombol Ubah.";
  if (event.tanggal > today) return "Tanggal masih di depan.";
  const turun = events.some(
    (other) =>
      other.cn === event.cn &&
      other.id !== event.id &&
      other.hm != null &&
      other.tanggal < event.tanggal &&
      other.hm > event.hm!,
  );
  if (turun) return "Angka HM lebih kecil dari catatan tanggal sebelumnya.";
  return "OK";
}

export type PlanThresholds = { prepareMonths: number; urgentMonths: number };
export const DEFAULT_PLAN_THRESHOLDS: PlanThresholds = { prepareMonths: 2, urgentMonths: 1 };

/** HM reading older than this (days) is stale: plan past = CEK HM, not OVERDUE. */
export const STALE_HM_STATUS_DAYS = 7;

function statusOf(planMs: number, today: string, thresholds: PlanThresholds, hmAgeDays: number): StatusName {
  const todayMs = utcMidnight(today);
  // OVERDUE is decided by actual HM reaching SPO (handled by caller), never
  // by the forecast date alone: a unit idle with stale HM reads CEK HM.
  if (planMs < todayMs) return hmAgeDays > STALE_HM_STATUS_DAYS ? "CEK HM" : "URGENT PREPARE";
  if (planMs <= utcMidnight(addMonthsISO(today, thresholds.urgentMonths))) return "URGENT PREPARE";
  if (planMs <= utcMidnight(addMonthsISO(today, thresholds.prepareMonths))) return "PREPARE PART";
  return "AMAN";
}

export function measuredAvg(events: EventRec[], cn: string): number | null {
  const points = new Map<string, number>();
  for (const e of events) {
    if (e.cn !== cn || !validHmReading(e.hm) || !isRealIsoDate(e.tanggal)) continue;
    const prev = points.get(e.tanggal);
    if (prev === undefined || e.hm > prev) points.set(e.tanggal, e.hm);
  }
  const dates = [...points.keys()].sort();
  if (dates.length < 2) return null;
  const first = dates[0], last = dates[dates.length - 1];
  const span = daysBetween(first, last), delta = points.get(last)! - points.get(first)!;
  if (span < 7 || delta <= 0 || hmIssueInInterval(scanHmQuality(events).get(cn),first,last)) return null;
  return delta / span;
}

/** Earliest observed crossing since installation. Use consecutive dated readings
 * rather than clamp negative remaining HM to zero at the latest reading. */
export function estimateTargetCrossing(points: readonly {tanggal:string;hm:number}[], installation:{tanggal:string;hm:number}, target:number) {
  let prev=installation;
  for(const cur of points){
    if(cur.tanggal<installation.tanggal || (cur.tanggal===installation.tanggal&&cur.hm<installation.hm))continue;
    if(cur.hm<prev.hm)return null; // reset/inconsistent meter: never invent a crossing
    if(cur.hm>=target){
      if(cur.hm===target||cur.tanggal===prev.tanggal)
        return {date:cur.tanggal,basis:"observed" as const};
      const fraction=(target-prev.hm)/(cur.hm-prev.hm);
      const span=utcMidnight(cur.tanggal)-utcMidnight(prev.tanggal);
      return {date:isoFromMs(utcMidnight(prev.tanggal)+fraction*span),basis:"interpolated" as const};
    }
    prev=cur;
  }
  return null;
}

export function buildReport(input: {
  today: string;
  units: UnitRec[];
  components: ComponentRec[];
  categories: CategoryRec[];
  events: EventRec[];
  thresholds?: PlanThresholds;
}): { kpis: Kpis; parts: PartRow[]; trend: { month: string; label: string; count: number }[] } {
  const { today, units, components, categories, events } = input;
  const thresholds = input.thresholds ?? DEFAULT_PLAN_THRESHOLDS;
  const unitMap = new Map(units.map((u) => [u.cn, u]));
  const spoMap = new Map(components.map((c) => [c.nama, c.spoHm]));
  const catMap = new Map(categories.map((c) => [c.nama, c.avgHmHari]));

  const latest = latestHmByUnit(events,today);
  const meterQuality = scanHmQuality(events,today);
  const lifetimeByInstallation = new Map(buildLifetimeIntervals(events,components,today).map(i=>[i.installed.id,i]));
  // One chronological HM series per unit; use highest valid reading per day.
  const pointMaps=new Map<string,Map<string,number>>();
  for(const e of events){
    if(!validHmReading(e.hm)||!isRealIsoDate(e.tanggal)||e.tanggal>today)continue;
    const dates=pointMaps.get(e.cn)??new Map<string,number>();
    dates.set(e.tanggal,Math.max(e.hm,dates.get(e.tanggal)??e.hm));
    pointMaps.set(e.cn,dates);
  }
  const pointsByUnit=new Map([...pointMaps].map(([cn,dates])=>[cn,[...dates].sort(([a],[b])=>a.localeCompare(b)).map(([tanggal,hm])=>({tanggal,hm}))]));

  const ganti = events.filter((e) => e.jenis === "GANTI KOMPONEN" && e.komponen);
  const groups = new Map<string, EventRec[]>();
  for (const e of ganti) {
    const key = `${e.cn}||${e.komponen}`;
    const list = groups.get(key);
    if (list) list.push(e);
    else groups.set(key, [e]);
  }

  const parts: PartRow[] = ganti.map((e) => {
    const unit = unitMap.get(e.cn);
    const siblings = groups.get(`${e.cn}||${e.komponen}`) ?? [];
    const dateValid = isRealIsoDate(e.tanggal) && e.tanggal <= today;
    // Future/invalid records stay in the audit history but cannot displace a
    // real current installation or be interpreted as physically installed.
    const aktif = dateValid && !siblings.some((o) => isRealIsoDate(o.tanggal) && o.tanggal <= today && o.tanggal > e.tanggal);
    const lifetime = lifetimeByInstallation.get(e.id);
    const last = latest.get(e.cn);
    const tglHm = last?.tanggal ?? e.tanggal;
    const hmTerakhir = last?.hm ?? null;
    const missingHm = e.hm == null;
    const useLast = !missingHm && hmTerakhir != null && tglHm >= e.tanggal;
    const dasarHm = useLast ? hmTerakhir : e.hm;
    const tglDasar = useLast ? tglHm : e.tanggal;
    const invalidReading = !missingHm && dasarHm != null && dasarHm < e.hm!;
    const quality = aktif ? hmIssueInInterval(meterQuality.get(e.cn), e.tanggal, today) : null;
    const hmQualityIssue = !dateValid ? "Tanggal HM tidak valid atau belum tiba."
      : !missingHm && !validHmReading(e.hm) ? "HM saat ganti tidak valid."
      : aktif && invalidReading ? "HM terbaru lebih kecil dari HM saat ganti."
      : quality ? quality.label + ": " + quality.detail : null;
    // Historical parts have a closed lifetime only. Continuing to calculate
    // 'actual' wear or forecast to today's meter would exaggerate their age.
    const aktual = !aktif || missingHm || hmQualityIssue || dasarHm == null ? null : dasarHm - e.hm!;
    const spoRaw = spoMap.get(e.komponen ?? "");
    // SPO 0 (data lama) = belum ada target, bukan target 0 HM.
    const spoHm = spoRaw != null && spoRaw > 0 ? spoRaw : null;
    let avg: number | null = null;
    let avgSumber: PartRow["avgSumber"] = "kosong";
    // Excel v6 MONITORING!P takes AVG HM/hari from the unit's category only (the
    // HM_LOG average in HM_TERAKHIR is informative, not used for the plan). The
    // web adds an optional per-unit override; with none set this equals Excel.
    if (unit?.avgOverride != null && unit.avgOverride > 0 && unit.avgOverride <= 24) {
      avg = unit.avgOverride;
      avgSumber = "unit";
    } else if (unit?.kategori && catMap.has(unit.kategori)) {
      const categoryAvg = catMap.get(unit.kategori)!;
      if (categoryAvg >= 0 && categoryAvg <= 24) {avg = categoryAvg;avgSumber = "kategori";}
    }
    const elapsed = !missingHm && tglDasar < today ? daysBetween(tglDasar, today) : 0;
    const estimasi = aktual == null ? null : Math.round(aktual + (avg ? elapsed * avg : 0));
    let sisaHm: number | null = null;
    let sisaHari: number | null = null;
    let tglPlan: string | null = null;
    let status: StatusName | null = null;
    let targetDateBasis: PartRow["targetDateBasis"];
    // Sisa HM/plan keep Excel v6 arithmetic. Status split (owner decision
    // 2026-12-22, development first): OVERDUE only when actual wear reaches
    // SPO, same day; PREPARE/URGENT from the plan forecast; plan past with
    // actual below SPO and stale HM = CEK HM (unit may be idle).
    if (!missingHm && spoHm != null && aktual != null) sisaHm = Math.max(0, spoHm - aktual);
    if (sisaHm != null && avg != null && avg > 0) {
      sisaHari = sisaHm / avg;
      const planMs = utcMidnight(tglDasar) + sisaHari * 86400000;
      tglPlan = isoFromMs(planMs);
      targetDateBasis = "forecast";
      status = statusOf(planMs, today, thresholds, elapsed);
    }
    if (!missingHm && spoHm != null && aktual != null && aktual >= spoHm) {
      status = "OVERDUE";
      const crossing=estimateTargetCrossing(pointsByUnit.get(e.cn)??[],{tanggal:e.tanggal,hm:e.hm!},e.hm!+spoHm);
      // Actual HM proves target reached even if a dated crossing cannot be estimated.
      tglPlan=crossing?.date??null;
      targetDateBasis=crossing?.basis;
    }
    if (hmQualityIssue && aktif) status = "CEK HM";
    // Keep the numerical installation/actual readings for review; do not
    // publish a guessed absolute target or service date from a suspect meter.
    const hmPlanNext = !aktif || spoHm == null || e.hm == null || hmQualityIssue ? null : e.hm + spoHm;
    return {
      id: e.id,
      cn: e.cn,
      model: unit?.model ?? "",
      eqType: unit?.eqType ?? "",
      kategori: unit?.kategori ?? "",
      site: unit?.site ?? "",
      section: unit?.section ?? "",
      unitStatus: unit?.status,
      komponen: e.komponen ?? "",
      problem: e.problem ?? "",
      mechanicName: e.mechanicNameDisplay ?? e.mechanicName ?? null,
      spoHm,
      tglGanti: e.tanggal,
      hmGanti: e.hm,
      hmTerakhir,
      tglHm,
      aktual,
      estimasi,
      sisaHm,
      avg,
      avgSumber,
      sisaHari,
      tglDasar,
      tglPlan,
      targetDateBasis,
      hmPlanNext,
      status,
      cek: hmQualityIssue ? hmQualityIssue : cekBaris(e, unit, spoRaw != null, today, events),
      ket: aktif ? "Aktif" : dateValid ? "Riwayat (sudah diganti lagi)" : "Tanggal perlu dicek",
      aktif,
      hmQualityIssue,
      // One interval source for Dashboard, history, reports, PICA evaluation and KPI.
      lifetimeRiwayat: lifetime?.lifetimeHm ?? null,
      lifetimeReplacementDate: lifetime?.replaced.date ?? null,
      lifetimeReplacementHm: lifetime?.replaced.hm ?? null,
      lifetimeIssue: lifetime?.issue || null,
    };
  });

  const aktifParts = parts.filter((p) => p.aktif);
  const nextMonth = monthKey(addMonthsISO(today, 1));
  const count = (s: StatusName) => aktifParts.filter((p) => p.status === s).length;
  const monitored = new Set(ganti.map((e) => e.cn));

  const trendMap = new Map<string, number>();
  for (const e of ganti) {
    if(!isRealIsoDate(e.tanggal)||e.tanggal>today)continue;
    const key = monthKey(e.tanggal);
    trendMap.set(key, (trendMap.get(key) ?? 0) + 1);
  }
  const trend = [...trendMap.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([month, n]) => ({ month, label: monthLabel(month), count: n }));

  return {
    kpis: {
      today,
      totalGanti: ganti.length,
      partAktif: aktifParts.length,
      aman: count("AMAN"),
      prepare: count("PREPARE PART"),
      urgent: count("URGENT PREPARE"),
      cekHm: count("CEK HM"),
      overdue: count("OVERDUE"),
      bulanDepan: aktifParts.filter((p) => p.tglPlan && monthKey(p.tglPlan) === nextMonth).length,
      bulanDepanLabel: monthLabel(nextMonth),
      unitTerdaftar: units.length,
      unitDipantau: monitored.size,
    },
    parts,
    trend,
  };
}

/**
 * Latest HM reading per unit, as Excel v6 HM_TERAKHIR!E/F: the newest date that
 * has an HM, and on that date the HIGHEST HM (UPDATE HM and GANTI KOMPONEN rows
 * alike). Rows without an HM are skipped.
 */
export function latestHmByUnit(events: readonly EventRec[], today?: string): Map<string, EventRec> {
  const latest = new Map<string, EventRec>();
  for (const e of events) {
    if (e.hm==null || !Number.isFinite(e.hm) || !isRealIsoDate(e.tanggal) || (today && e.tanggal > today)) continue;
    const cur = latest.get(e.cn);
    if (!cur || e.tanggal > cur.tanggal || (e.tanggal === cur.tanggal && e.hm > (cur.hm ?? -1))) {
      latest.set(e.cn, e);
    }
  }
  return latest;
}

export type HmLogSummary = {
  readings: number;
  firstDate: string | null;
  firstHm: number | null;
  lastDate: string | null;
  lastHm: number | null;
  /** (lastHm - firstHm) / days, rounded to 1 decimal; null when not qualified. */
  avg: number | null;
  /** Excel PAKAI_AVG_LOG: >= 2 readings, >= 7 days apart, HM went up. */
  qualifies: boolean;
  qualityIssue: string | null;
};

/** Excel v6 HM_TERAKHIR!G:M for one unit — UPDATE HM rows (HM_LOG) only. */
export function hmLogSummary(events: EventRec[], cn: string, today?: string, precomputed?: readonly HmQualityIssue[]): HmLogSummary {
  const byDate = new Map<string, number>();
  let readings = 0;
  const unitEvents = events.filter(e=>e.cn===cn);
  for (const e of unitEvents) {
    if (e.jenis !== "UPDATE HM" || (today && e.tanggal > today)) continue;
    readings += 1;
    if (!validHmReading(e.hm) || !isRealIsoDate(e.tanggal)) continue;
    const prev = byDate.get(e.tanggal);
    if (prev === undefined || e.hm > prev) byDate.set(e.tanggal, e.hm);
  }
  const dates = [...byDate.keys()].sort();
  const firstDate = dates[0] ?? null;
  const lastDate = dates[dates.length - 1] ?? null;
  const firstHm = firstDate ? byDate.get(firstDate)! : null;
  const lastHm = lastDate ? byDate.get(lastDate)! : null;
  const span = firstDate && lastDate ? daysBetween(firstDate, lastDate) : 0;
  const issues = precomputed ?? scanHmQuality(unitEvents,today).get(cn) ?? [];
  const quality = hmIssueInInterval(issues,"1900-01-01",today??"2999-12-31");
  const delta = firstHm!=null&&lastHm!=null ? lastHm-firstHm : 0;
  // All intermediate readings must be coherent, including other part events.
  const qualityIssue = quality ? quality.label+": "+quality.detail : span>=7&&delta/span>24 ? "Kenaikan HM tidak wajar" : null;
  const qualifies = !qualityIssue && dates.length >= 2 && span >= 7 && delta > 0;
  const avg = qualifies ? Math.round((delta / span) * 10) / 10 : null;
  return { readings, firstDate, firstHm, lastDate, lastHm, avg, qualifies, qualityIssue };
}

/** Site master is the authority: exact/unique aliases before the longest
 * specific category phrase. This is a suggestion only; stored category and
 * HM calculations remain unchanged until an admin explicitly saves data. */
export function kategoriFromEqType(eqType: string, categories: { nama: string; sort?: number }[]): string {
  return inferUnitCategory(eqType,categories);
}

/** Real calendar date in YYYY-MM-DD (rejects 2025-02-31, month 13, …). */
export const isRealIsoDate = validHmDate;

export function todayInWita(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
