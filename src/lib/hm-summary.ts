import { hmLogSummary, latestHmByUnit, type CategoryRec, type EventRec, type UnitRec } from "@/lib/engine";
import { scanHmQuality, hmIssueInInterval } from "@/lib/hm-quality";

export type HmRow = {
  cn: string;
  kategori: string;
  section: string;
  status: string;
  hmTerakhir: number | null;
  tglTerakhir: string | null;
  readings: number;
  firstDate: string | null;
  firstHm: number | null;
  lastDate: string | null;
  lastHm: number | null;
  avgLog: number | null;
  qualifies: boolean;
  /** Why the HM_LOG average is not usable yet (Indonesian), or null. */
  reason: string | null;
  qualityIssue: string | null;
  avgCategory: number | null;
  /** The figure the plan actually uses (override, else category). */
  avgUsed: number | null;
  avgUsedSource: "unit" | "kategori" | "kosong";
};

/** Excel v6 HM_TERAKHIR, one row per unit in MASTER_UNIT. */
export function hmRows(units: UnitRec[], events: EventRec[], categories: CategoryRec[], today?: string): HmRow[] {
  const latest = latestHmByUnit(events,today);
  const quality = scanHmQuality(events,today);
  const catMap = new Map(categories.map((c) => [c.nama, c.avgHmHari]));
  return units.map((unit) => {
    const last = latest.get(unit.cn);
    const issues=quality.get(unit.cn)??[];
    const log = hmLogSummary(events, unit.cn,today,issues);
    const latestIssue=last?hmIssueInInterval(issues,"1900-01-01",today??last.tanggal):null;
    const qualityIssue=log.qualityIssue??(latestIssue?latestIssue.label+": "+latestIssue.detail:null);
    const categoryRaw = catMap.get(unit.kategori) ?? null;
    const avgCategory = categoryRaw != null && categoryRaw >= 0 && categoryRaw <= 24 ? categoryRaw : null;
    const override = unit.avgOverride != null && unit.avgOverride > 0 && unit.avgOverride <= 24 ? unit.avgOverride : null;
    let reason: string | null = null;
    if (qualityIssue) reason = qualityIssue;
    else if (!log.qualifies) {
      if (log.readings === 0) reason = "Belum ada catatan Update HM";
      else if (log.firstDate == null) reason = "Angka HM pada catatan Update HM belum diisi";
      else if (log.readings < 2) reason = "Baru 1 catatan Update HM, perlu satu lagi";
      else if (log.lastDate && log.firstDate && log.lastDate === log.firstDate) reason = "Perlu Update HM di tanggal berbeda";
      else if ((log.lastHm ?? 0) <= (log.firstHm ?? 0)) reason = "HM tidak naik antara catatan pertama dan terakhir";
      else reason = "Jarak Update HM kurang dari 7 hari";
    }
    return {
      cn: unit.cn,
      kategori: unit.kategori,
      section: unit.section?.trim() || "Section belum diisi",
      status: unit.status,
      hmTerakhir: last?.hm ?? null,
      tglTerakhir: last?.tanggal ?? null,
      readings: log.readings,
      firstDate: log.firstDate,
      firstHm: log.firstHm,
      lastDate: log.lastDate,
      lastHm: log.lastHm,
      avgLog: qualityIssue?null:log.avg,
      qualifies: !qualityIssue && log.qualifies,
      reason,
      qualityIssue,
      avgCategory,
      avgUsed: override ?? avgCategory,
      avgUsedSource: override != null ? "unit" : avgCategory != null ? "kategori" : "kosong",
    };
  });
}
