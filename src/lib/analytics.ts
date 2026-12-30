/**
 * Dashboard numbers that mirror the Excel v6 DASHBOARD helper columns and the
 * INPUT "STATUS" (CEK) column. Pure functions — shared by the server snapshot,
 * the pages, and the parity tests.
 */
import type { CategoryRec, ComponentRec, EventRec, PartRow, ProblemRec, UnitRec } from "@/lib/engine";

import { inferBuiltinWorkCategory } from "@/lib/work-category";

export type Ranked = { name: string; n: number };

function rank(counts: Map<string, number>, limit: number): Ranked[] {
  return [...counts.entries()]
    .filter(([, n]) => n > 0)
    .map(([name, n]) => ({ name, n }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** Full UI ranking. Every row belongs to exactly one group, including missing master data. */
export function rankAllPartRows(parts: PartRow[], keyOf: (row: PartRow)=>string, activeOnly=false): Ranked[] {
  const counts = new Map<string,number>();
  for(const row of parts) {
    if(activeOnly && !row.aktif) continue;
    const key=keyOf(row).trim() || "Belum diisi";
    counts.set(key,(counts.get(key)??0)+1);
  }
  return rank(counts,Infinity);
}

/** One replacement record per component, including historical records. The
 * current site taxonomy controls grouping; explicitly unassigned is not inferred. */
export function rankWorkCategoryReplacements(events: readonly EventRec[]) {
  return rankWorkCategories(events.filter(e=>e.jenis==="GANTI KOMPONEN"&&e.komponen));
}
/** Actual work records, not unit counts. Plain HM records are not work. */
export function rankWorkCategoryActivities(events:readonly EventRec[]){
  return rankWorkCategories(events.filter(e=>e.jenis==="GANTI KOMPONEN"&&e.komponen||e.jenis==="UPDATE HM"&&e.problem?.trim()));
}
function rankWorkCategories(replacements:readonly EventRec[]){
  const classified = replacements.map(event => ({
    event,
    category: event.workCategory !== undefined ? event.workCategory : inferBuiltinWorkCategory(event.problem),
  }));
  const known = new Set(classified.flatMap(({category}) => category ? [category.label] : []));
  // A site may already have a custom category with this name. Keep unknown rows separate.
  let unknown = "Belum berkategori";
  while (known.has(unknown)) unknown += " (belum ditetapkan)";
  const byName = new Map<string, EventRec[]>();
  for (const {event, category} of classified) {
    const label = category?.label ?? unknown;
    const rows = byName.get(label) ?? [];
    rows.push(event);
    byName.set(label, rows);
  }
  return { rows: rank(new Map([...byName].map(([name, rows]) => [name, rows.length])), Infinity), byName };
}

/** DASHBOARD!AO:AP — units with the most replacements (all rows, incl. riwayat). */
export function topUnits(parts: PartRow[], limit = 10): Ranked[] {
  const counts = new Map<string, number>();
  for (const part of parts) if (part.cn) counts.set(part.cn, (counts.get(part.cn) ?? 0) + 1);
  return rank(counts, limit);
}

/** DASHBOARD!AR:AS — problems (from the master list) by number of replacements. */
export function topProblems(parts: PartRow[], problems: ProblemRec[], limit = 10): Ranked[] {
  const counts = new Map<string, number>(problems.map((p) => [p.nama, 0]));
  for (const part of parts) if (counts.has(part.problem)) counts.set(part.problem, counts.get(part.problem)! + 1);
  return rank(counts, limit);
}

/** DASHBOARD!AX:AY — installed (aktif) parts per unit category. */
export function aktifPerKategori(parts: PartRow[], categories: CategoryRec[], limit = 10): Ranked[] {
  const counts = new Map<string, number>(categories.map((c) => [c.nama, 0]));
  for (const part of parts) if (part.aktif && counts.has(part.kategori)) counts.set(part.kategori, counts.get(part.kategori)! + 1);
  return rank(counts, limit);
}

export type LifetimeRow = {
  komponen: string;
  spo: number;
  /** AVERAGEIFS(LIFETIME_RIWAYAT) rounded; null when there is no riwayat yet. */
  riwayat: number | null;
  /** AVERAGEIFS(LIFETIME_AKTUAL, AKTIF=TRUE) rounded; null when none. */
  aktual: number | null;
};

function avgRounded(values: number[], precise = false): number | null {
  if (!values.length) return null;
  const avg=values.reduce((sum, v) => sum + v, 0) / values.length;
  return precise ? avg : Math.round(avg);
}

/** DASHBOARD!BA:BD — SPO vs average lifetime per component. */
export function lifetimeVsSpo(parts: PartRow[], components: ComponentRec[], precise = false): LifetimeRow[] {
  return components.map((c) => ({
    komponen: c.nama,
    spo: c.spoHm,
    riwayat: avgRounded(parts.filter((p) => p.komponen === c.nama && p.lifetimeRiwayat != null && p.lifetimeRiwayat >= 0).map((p) => p.lifetimeRiwayat!),precise),
    aktual: avgRounded(parts.filter((p) => p.komponen === c.nama && p.aktif && p.aktual != null && p.aktual >= 0).map((p) => p.aktual!),precise),
  }));
}

/** DASHBOARD!O6 — average LIFETIME_RIWAYAT across all rows, rounded. */
export function avgLifetimeRiwayat(parts: PartRow[]): number | null {
  return avgRounded(parts.filter((p) => p.lifetimeRiwayat != null && p.lifetimeRiwayat >= 0).map((p) => p.lifetimeRiwayat!));
}

/**
 * Excel INPUT!H (STATUS) for every event: "OK" or the problem in words.
 * GANTI KOMPONEN uses the MONITORING CEK (already on the part row) plus the
 * PROBLEM check; UPDATE HM uses the HM_LOG CEK rules.
 */
export function eventChecks(
  events: EventRec[],
  parts: PartRow[],
  units: UnitRec[],
  today: string,
): Map<number, string> {
  const out = new Map<number, string>();
  const unitSet = new Set(units.map((u) => u.cn));
  const partById = new Map(parts.map((p) => [p.id, p]));
  const byUnit = new Map<string, EventRec[]>();
  for (const e of events) {
    const list = byUnit.get(e.cn);
    if (list) list.push(e);
    else byUnit.set(e.cn, [e]);
  }
  for (const e of events) {
    if (e.jenis === "GANTI KOMPONEN") {
      const part = partById.get(e.id);
      const cek = part?.cek ?? "OK";
      out.set(e.id, cek !== "OK" ? cek : e.problem ? "OK" : "Jenis pekerjaan belum dipilih.");
      continue;
    }
    const same = byUnit.get(e.cn) ?? [];
    let message = "OK";
    if (!unitSet.has(e.cn)) message = "Unit ini belum ada di data master.";
    else if (e.hm == null) message = "Angka HM belum diisi.";
    else if (e.tanggal > today) message = "Tanggal masih di depan.";
    else if (same.some((o) => o.id !== e.id && o.jenis === "UPDATE HM" && o.tanggal === e.tanggal)) message = "Angka HM unit ini sudah dicatat di tanggal yang sama.";
    else if (same.some((o) => o.id !== e.id && o.hm != null && o.tanggal < e.tanggal && o.hm > e.hm!)) message = "Angka HM lebih kecil dari catatan tanggal sebelumnya.";
    else if (same.some((o) => o.jenis === "GANTI KOMPONEN" && o.tanggal === e.tanggal && o.hm != null && o.hm !== e.hm)) message = "HM beda dengan HM ganti komponen di tanggal yang sama.";
    out.set(e.id, message);
  }
  return out;
}
