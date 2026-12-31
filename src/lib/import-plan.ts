/**
 * Pure rules for saving events — used by the server functions and the tests.
 */
import { isRealIsoDate, type ComponentRec, type EventRec, type ProblemRec, type UnitRec } from "@/lib/engine";
import type { ImportRow } from "@/lib/schemas";
import { parseWholeHm, WHOLE_HM_MESSAGE } from "@/lib/strict-numbers";
import { psIntervalAt, psFromEvent } from "@/lib/ps-planning";
import { resolveWorkName } from "@/lib/work-name-alias";
import { scanHmQuality, validHmReading, validHmDate } from "@/lib/hm-quality";

export function clean(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** HM consistency for one unit (same rules as Excel HM_LOG / MONITORING CEK). */
export function hmIssues(existing: EventRec[], tanggal: string, hm: number, excludeIds: number[] = []): string | null {
  const others = existing.filter((e) => !excludeIds.includes(e.id) && validHmDate(e.tanggal) && validHmReading(e.hm));
  if (others.some((e) => e.hm != null && e.tanggal === tanggal && e.hm !== hm)) {
    return "HM beda dengan catatan lain di tanggal yang sama.";
  }
  if (others.some((e) => e.hm != null && e.tanggal < tanggal && e.hm > hm)) {
    return "Angka HM lebih kecil dari catatan tanggal sebelumnya.";
  }
  if (others.some((e) => e.hm != null && e.tanggal > tanggal && e.hm < hm)) {
    return "Angka HM ini lebih besar dari catatan tanggal sesudahnya.";
  }
  // A new or changed meter must not create an unrealistic trajectory in
  // either direction. Existing historical anomalies do not block unrelated
  // valid records; compare by date/type, not by whichever old source is first.
  const cn = others[0]?.cn ?? existing[0]?.cn ?? "";
  const candidateId = Math.min(0,...existing.map(e=>e.id)) - 1;
  const draft = {id:candidateId,cn,tanggal,hm};
  const previous = scanHmQuality(existing).get(cn) ?? [];
  const knownRateDays = new Set(previous.filter(i=>i.code==="rate").map(i=>i.date));
  const updatedIssues = scanHmQuality([...others,draft]).get(cn) ?? [];
  const anomalous = updatedIssues.find(i=>{
    if(i.code!=="rate"||(!i.eventIds.includes(candidateId)&&knownRateDays.has(i.date)))return false;
    // A rolling window may still include an already-existing bad jump even
    // though the newly entered adjacent step is plausible. Keep it available
    // for investigation (calculations remain blocked), but don't prevent
    // unrelated new readings. A new direct jump is never inherited.
    return !previous.some(old=>old.code==="rate"&&i.fromDate!=null&&old.date>i.fromDate&&old.date<i.date&&updatedIssues.some(now=>now.code==="rate"&&now.date===old.date&&now.eventIds.some(id=>old.eventIds.includes(id))));
  });
  if(anomalous) return "Kenaikan HM tidak wajar ("+anomalous.detail+"). Periksa angka dan tanggal pada riwayat HM.";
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
  note?: string | null;
};

export type MechanicUpdate = {
  id: number; cn: string; tanggal: string; hm: number | null; komponen: string;
  before: string | null; after: string;
};
export type HmWorkUpdate = {
  id: number; cn: string; tanggal: string; hm: number;
  before: string | null; after: string;
};
export type ImportPsEvidence = {
  sourceEventId: number | null; cn: string; tanggal: string; hm: number; targetHm: number;
};
export type ImportPlan = {
  pending: PendingRow[];
  updates: MechanicUpdate[];
  hmWorkUpdates: HmWorkUpdate[];
  errors: string[];
  /** Zero-based indexes in the submitted row array; sourceRow is the Excel line if available. */
  invalidRows: { index: number; sourceRow: number; message: string }[];
  validIndices: number[];
  /** Conflicts with stored data or between workbook rows require correction, not partial import. */
  blocked: boolean;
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
  masters: { units: UnitRec[]; components: ComponentRec[]; problems: ProblemRec[]; events: EventRec[]; psEvidence?: ImportPsEvidence[]; workCategoryAvailable?: boolean },
  today: string,
  updateMechanics = false,
  fillHmWork = false,
): ImportPlan {
  const byUnit = new Map<string, EventRec[]>();
  for (const event of masters.events) {
    const list = byUnit.get(event.cn);
    if (list) list.push(event);
    else byUnit.set(event.cn, [event]);
  }
  const unitSet = new Set(masters.units.map((u) => u.cn));
  const componentSet = new Set(masters.components.map((c) => c.nama));
  const problemNames = masters.problems.map((p) => p.nama);
  const pending: PendingRow[] = [];
  const updates: MechanicUpdate[] = [];
  const hmWorkUpdates: HmWorkUpdate[] = [];
  const errors: string[] = [];
  const invalidRows: ImportPlan["invalidRows"] = [];
  const validIndices: number[] = [];
  let blocked = false;
  const seen = new Map<string, { hm: number | null; mechanic: string; problem: string; note:string }>();
  let skipped = 0;
  const skippedByKind = { hm: 0, part: 0 };

  const ordered = rows.map((row,index)=>({row,index})).sort((a,b)=>a.row.tanggal.localeCompare(b.row.tanggal)||a.row.cn.localeCompare(b.row.cn)||a.index-b.index);
  for (const {row,index} of ordered) {
    const cn = clean(row.cn);
    const jenis = row.jenis;
    const tanggal = String(row.tanggal ?? "").slice(0, 10);
    const hm = row.hm;
    const komponen = jenis === "GANTI KOMPONEN" ? clean(row.komponen ?? "") : "";
    const workInput = (row.problem ?? "").trim();
    let problem = workInput;
    const mechanicName = jenis==="UPDATE HM"&&!workInput?"":clean(row.mechanicName ?? "");
    const note=(row.note??"").trim();
    const sourceRow = row.excelRow ?? index + 1;
    const label = `${row.excelSheet?row.excelSheet+" · ":""}Baris ${sourceRow} (${cn || "?"} · ${tanggal || "?"})`;
    const reject = (reason: string, conflict = false) => {
      const message = `${label}: ${reason}`;
      errors.push(message);
      invalidRows.push({index, sourceRow, message});
      if (conflict) blocked = true;
    };
    const badDate = dateIssue(tanggal, today);
    if (badDate) {
      reject(badDate.toLowerCase());
      continue;
    }
    if(parseWholeHm(hm).kind==="invalid"){
      reject(WHOLE_HM_MESSAGE);
      continue;
    }
    if (jenis === "UPDATE HM" && hm == null) {
      reject("catatan angka HM wajib diisi.");
      continue;
    }
    if (!unitSet.has(cn)) {
      reject("unit belum ada di data master.");
      continue;
    }
    if (jenis === "GANTI KOMPONEN") {
      if (!componentSet.has(komponen)) {
        reject(`komponen "${komponen}" belum ada di data master.`);
        continue;
      }
    }
    if(jenis==="UPDATE HM"&&row.komponen){reject("komponen harus kosong untuk catatan HM.");continue;}
    if(note.length>1000){reject("catatan maksimal 1000 karakter.");continue;}
    if(jenis==="GANTI KOMPONEN"||workInput){
      const resolved = resolveWorkName(workInput, problemNames);
      if (!resolved.name) {
        reject(resolved.ambiguous ? `jenis pekerjaan "${workInput}" cocok dengan beberapa nama master. Gunakan nama persis.` : `jenis pekerjaan "${workInput}" belum ada di data master.`);
        continue;
      }
      problem = resolved.name;
    }
    const key = `${jenis}|${cn}|${tanggal}|${jenis === "GANTI KOMPONEN" ? komponen : ""}`;
    const list = byUnit.get(cn) ?? [];
    const matches = list.filter(
      (event) => event.jenis === jenis && event.tanggal === tanggal && (jenis === "UPDATE HM" || event.komponen === komponen),
    );
    if(matches.length>1){
      reject("beberapa catatan tersimpan memiliki identitas yang sama. Periksa riwayat ganda terlebih dahulu.",true);
      continue;
    }
    const existing=matches[0];
    const earlier = seen.get(key);
    if (earlier) {
      if (earlier.hm !== hm) {
        reject("baris aktivitas yang sama dalam file memiliki HM berbeda.",true);
      } else if (earlier.problem !== problem || earlier.mechanic !== mechanicName || earlier.note !== note) {
        reject("aktivitas berulang dalam file dengan pekerjaan, mekanik atau catatan berbeda.",true);
      } else {
        skipped += 1;
        skippedByKind[jenis === "UPDATE HM" ? "hm" : "part"] += 1;
        validIndices.push(index);
      }
      continue;
    }
    seen.set(key, { hm, mechanic: mechanicName, problem,note });
    if (existing && existing.hm === hm) {
      // Allow explicit metadata-only enrichment on exact identity; never change HM/date/unit.
      if (jenis === "GANTI KOMPONEN" && existing.problem !== problem) {
        reject("jenis pekerjaan berbeda dari aktivitas tersimpan. Perbarui lewat Catat, bukan impor nama mekanik.",true);
        continue;
      }
      const oldName = clean(existing.mechanicName ?? "");
      // Legacy HM sheets have blank metadata. Never clear or silently modify an existing reading.
      if((jenis==="UPDATE HM"&&((problem&&existing.problem?.trim()&&problem!==existing.problem)||(mechanicName&&mechanicName!==oldName)))||(note&&note!==(existing.note??""))){
        reject("Keterangan berbeda dari catatan tersimpan. Buka Ubah catatan untuk koreksi pekerjaan, mekanik atau note.",true);continue;
      }
      if (jenis === "UPDATE HM" && problem && !existing.problem?.trim() && fillHmWork && hm !== null) {
        const job = masters.problems.find(p=>p.nama===problem);
        if (masters.workCategoryAvailable && !job?.workCategory) {
          reject("Jenis pekerjaan belum memiliki kategori di Data Master.");
          continue;
        }
        const candidate = {...existing, problem, ...(masters.workCategoryAvailable ? {workCategory:job?.workCategory??null} : {})};
        const related = (masters.psEvidence??[]).filter(p=>p.sourceEventId===existing.id||(p.cn===cn&&p.tanggal===tanggal&&p.hm===hm));
        if (related.some(p=>p.cn!==cn||p.tanggal!==tanggal||p.hm!==hm||psIntervalAt(p.targetHm)==null||psFromEvent(candidate)!==psIntervalAt(p.targetHm))) {
          reject("Jenis pekerjaan berbeda dari realisasi PS terkait. Periksa Riwayat PS sebelum koreksi.");
          continue;
        }
        hmWorkUpdates.push({id:existing.id,cn,tanggal,hm,before:existing.problem,after:problem});
      } else if (updateMechanics && jenis === "GANTI KOMPONEN" && mechanicName && oldName !== mechanicName) {
        if(existing.mechanics?.length){reject("Mekanik sudah terverifikasi. Ubah melalui detail catatan agar identitas tidak tertukar.");continue;}
        updates.push({ id: existing.id, cn, tanggal, hm, komponen, before: oldName || null, after: mechanicName });
      } else {
        skipped += 1;
        skippedByKind[jenis === "UPDATE HM" ? "hm" : "part"] += 1;
      }
      validIndices.push(index);
      continue;
    }
    if (existing) {
      reject(`sudah ada catatan ${jenis === "UPDATE HM" ? "HM" : komponen} di tanggal ini dengan HM berbeda.`,true);
      continue;
    }
    const issue = hm == null ? null : hmIssues(list, tanggal, hm);
    if (issue) {
      reject(issue,true);
      continue;
    }
    const draft: EventRec = {
      id: -pending.length - 1,
      jenis,
      cn,
      tanggal,
      hm,
      komponen: jenis === "GANTI KOMPONEN" ? komponen : null,
      problem: problem || null,
      mechanicName: mechanicName || null,
      ...(note?{note}:{}),
    };
    list.push(draft);
    byUnit.set(cn, list);
    pending.push({ jenis, cn, tanggal, hm, komponen: draft.komponen, problem: draft.problem, mechanicName: draft.mechanicName, ...(note?{note}:{}) });
    validIndices.push(index);
  }
  return { pending, updates, hmWorkUpdates, errors, invalidRows, validIndices: validIndices.sort((a,b)=>a-b), blocked, skipped, skippedByKind };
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
