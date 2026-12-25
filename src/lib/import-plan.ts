/**
 * Pure rules for saving events — used by the server functions and the tests.
 */
import { isRealIsoDate, type ComponentRec, type EventRec, type ProblemRec, type UnitRec } from "@/lib/engine";
import type { ImportRow } from "@/lib/schemas";

export function clean(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** HM consistency for one unit (same rules as Excel HM_LOG / MONITORING CEK). */
export function hmIssues(existing: EventRec[], tanggal: string, hm: number, excludeIds: number[] = []): string | null {
  const others = existing.filter((e) => !excludeIds.includes(e.id));
  if (others.some((e) => e.hm != null && e.tanggal === tanggal && e.hm !== hm)) {
    return "HM beda dengan catatan lain di tanggal yang sama.";
  }
  if (others.some((e) => e.hm != null && e.tanggal < tanggal && e.hm > hm)) {
    return "Angka HM lebih kecil dari catatan tanggal sebelumnya.";
  }
  if (others.some((e) => e.hm != null && e.tanggal > tanggal && e.hm < hm)) {
    return "Angka HM ini lebih besar dari catatan tanggal sesudahnya.";
  }
  return null;
}

/** Latest known HM of a unit on or before `tanggal` (used to prefill the Catat form). */
export function lastHmBefore(events: EventRec[], cn: string, tanggal: string): { hm: number; tanggal: string } | null {
  let best: { hm: number; tanggal: string } | null = null;
  for (const e of events) {
    if (e.cn !== cn || e.hm == null || e.tanggal > tanggal) continue;
    if (!best || e.tanggal > best.tanggal || (e.tanggal === best.tanggal && e.hm > best.hm)) best = { hm: e.hm, tanggal: e.tanggal };
  }
  return best;
}

/** Shared date rule: real calendar date, not in the future. */
export function dateIssue(tanggal: string, today: string): string | null {
  if (!isRealIsoDate(tanggal)) return "Tanggal tidak valid.";
  if (tanggal > today) return "Tanggal masih di depan.";
  return null;
}

export type PendingRow = {
  jenis: "GANTI KOMPONEN" | "UPDATE HM";
  cn: string;
  tanggal: string;
  hm: number | null;
  komponen: string | null;
  problem: string | null;
  mechanicName?: string | null;
};

export type MechanicUpdate = {
  id: number; cn: string; tanggal: string; hm: number | null; komponen: string;
  before: string | null; after: string;
};
export type ImportPlan = {
  pending: PendingRow[];
  updates: MechanicUpdate[];
  errors: string[];
  skipped: number;
  skippedByKind: { hm: number; part: number };
};

/**
 * Decide what an Excel import would add. Rows already in the database are
 * skipped (re-importing the same file is safe); any rejected row means the
 * caller must import NOTHING (all-or-nothing).
 */
export function planImport(
  rows: ImportRow[],
  masters: { units: UnitRec[]; components: ComponentRec[]; problems: ProblemRec[]; events: EventRec[] },
  today: string,
  updateMechanics = false,
): ImportPlan {
  const byUnit = new Map<string, EventRec[]>();
  for (const event of masters.events) {
    const list = byUnit.get(event.cn);
    if (list) list.push(event);
    else byUnit.set(event.cn, [event]);
  }
  const unitSet = new Set(masters.units.map((u) => u.cn));
  const componentSet = new Set(masters.components.map((c) => c.nama));
  const problemSet = new Set(masters.problems.map((p) => p.nama));
  const pending: PendingRow[] = [];
  const updates: MechanicUpdate[] = [];
  const errors: string[] = [];
  const seen = new Map<string, { hm: number | null; mechanic: string; problem: string }>();
  let skipped = 0;
  const skippedByKind = { hm: 0, part: 0 };

  const ordered = [...rows].sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.cn.localeCompare(b.cn));
  for (const row of ordered) {
    const cn = clean(row.cn);
    const jenis = row.jenis;
    const tanggal = String(row.tanggal ?? "").slice(0, 10);
    const hm = row.hm;
    const komponen = jenis === "GANTI KOMPONEN" ? clean(row.komponen ?? "") : "";
    const problem = jenis === "GANTI KOMPONEN" ? clean(row.problem ?? "") : "";
    const mechanicName = jenis === "GANTI KOMPONEN" ? clean(row.mechanicName ?? "") : "";
    const label = `${cn || "?"} ${tanggal || "?"}`;
    const badDate = dateIssue(tanggal, today);
    if (badDate) {
      errors.push(`${label}: ${badDate.toLowerCase().replace(/\.$/, "")}.`);
      continue;
    }
    if (jenis === "UPDATE HM" && hm == null) {
      errors.push(`${label}: catatan angka HM wajib diisi.`);
      continue;
    }
    if (!unitSet.has(cn)) {
      errors.push(`${label}: unit belum ada di data master.`);
      continue;
    }
    if (jenis === "GANTI KOMPONEN") {
      if (!componentSet.has(komponen)) {
        errors.push(`${label}: komponen "${komponen}" belum ada di data master.`);
        continue;
      }
      if (!problemSet.has(problem)) {
        errors.push(`${label}: jenis pekerjaan "${problem}" belum ada di data master.`);
        continue;
      }
    }
    const key = `${jenis}|${cn}|${tanggal}|${jenis === "GANTI KOMPONEN" ? komponen : ""}`;
    const list = byUnit.get(cn) ?? [];
    const matches = list.filter(
      (event) => event.jenis === jenis && event.tanggal === tanggal && (jenis === "UPDATE HM" || event.komponen === komponen),
    );
    if(matches.length>1){
      errors.push(`${label}: beberapa catatan tersimpan memiliki identitas yang sama. Periksa riwayat ganda terlebih dahulu.`);
      continue;
    }
    const existing=matches[0];
    const earlier = seen.get(key);
    if (earlier) {
      if (earlier.hm !== hm) {
        errors.push(`${label}: baris aktivitas yang sama dalam file memiliki HM berbeda.`);
      } else if (earlier.problem !== problem || earlier.mechanic !== mechanicName) {
        errors.push(`${label}: aktivitas berulang dalam file dengan jenis pekerjaan atau nama mekanik berbeda.`);
      } else {
        skipped += 1;
        skippedByKind[jenis === "UPDATE HM" ? "hm" : "part"] += 1;
      }
      continue;
    }
    seen.set(key, { hm, mechanic: mechanicName, problem });
    if (existing && existing.hm === hm) {
      // Only a nonempty mechanic name on an exact matching replacement may be updated.
      // Never modify Update HM, unit/date/HM/part/problem, or clear an existing mechanic.
      if (jenis === "GANTI KOMPONEN" && clean(existing.problem ?? "") !== problem) {
        errors.push(`${label}: jenis pekerjaan berbeda dari aktivitas tersimpan. Perbarui lewat Catat, bukan impor nama mekanik.`);
        continue;
      }
      const oldName = clean(existing.mechanicName ?? "");
      if (updateMechanics && jenis === "GANTI KOMPONEN" && mechanicName && oldName !== mechanicName) {
        updates.push({ id: existing.id, cn, tanggal, hm, komponen, before: oldName || null, after: mechanicName });
      } else {
        skipped += 1;
        skippedByKind[jenis === "UPDATE HM" ? "hm" : "part"] += 1;
      }
      continue;
    }
    if (existing) {
      errors.push(`${label}: sudah ada catatan ${jenis === "UPDATE HM" ? "HM" : komponen} di tanggal ini dengan HM berbeda.`);
      continue;
    }
    const issue = hm == null ? null : hmIssues(list, tanggal, hm);
    if (issue) {
      errors.push(`${label}: ${issue}`);
      continue;
    }
    const draft: EventRec = {
      id: -pending.length - 1,
      jenis,
      cn,
      tanggal,
      hm,
      komponen: jenis === "GANTI KOMPONEN" ? komponen : null,
      problem: jenis === "GANTI KOMPONEN" ? problem : null,
      mechanicName: mechanicName || null,
    };
    list.push(draft);
    byUnit.set(cn, list);
    pending.push({ jenis, cn, tanggal, hm, komponen: draft.komponen, problem: draft.problem, mechanicName: draft.mechanicName });
  }
  return { pending, updates, errors, skipped, skippedByKind };
}

/** Postgres error → short Indonesian message (never the raw driver text). */
export function dbMessage(err: unknown): string {
  const code = typeof err === "object" && err && "code" in err ? String((err as { code: unknown }).code) : "";
  const msg = err instanceof Error ? err.message : "";
  if (code === "23505" || /duplicate key|unique/i.test(msg)) return "Data yang sama sudah ada (unit, tanggal, jenis, komponen, atau nama).";
  if (code === "23503" || /foreign key/i.test(msg)) return "Masih dipakai di riwayat, jadi tidak bisa dihapus. Ubah status jadi Nonaktif.";
  if (code === "22007" || code === "22008" || /date\/time|invalid input syntax for type date/i.test(msg)) return "Tanggal tidak valid.";
  if (code === "23514" || /check constraint/i.test(msg)) return "Isian tidak memenuhi aturan (angka negatif atau jenis tidak cocok).";
  if (code === "22P02" || code === "22003") return "Angka tidak valid.";
  return "Tidak bisa menyimpan. Periksa lagi isiannya.";
}
