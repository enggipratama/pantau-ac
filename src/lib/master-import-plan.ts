import type { MasterUpload } from "./master-excel.ts";
import { inferBuiltinWorkCategory, workCategoryByLabel, type WorkCategory, type WorkBehavior } from "./work-category.ts";
import { kategoriFromEqType } from "./engine.ts";

export type MasterImportMode = "add-only" | "upsert";
type Status = "Aktif" | "Nonaktif";
export type UnitMasterRow = { cn: string; model: string; eqType: string; kategori: string; section: string; status: Status; avgOverride: number | null };
export type PartMasterRow = { nama: string; spoHm: number; brand: string; status: Status };
export type JobMasterRow = { nama: string; workCategoryCode?:string|null;workCategoryName?:string;workCategoryBehavior?:WorkBehavior|null };
export type CategoryMasterRow = { nama: string; avgHmHari: number; sort: number };
export type MasterExisting = { units: UnitMasterRow[]; components: PartMasterRow[]; problems: JobMasterRow[]; categories: CategoryMasterRow[];workCategories?:WorkCategory[];workCategoryAvailable?:boolean };
export type MasterChangePreview = { key: string; label: string; fields: { label: string; before: string; after: string }[] };
export type MasterGroup = { label: string; total: number; added: number; updated: number; duplicate: number };
type Change<T> = { before: T | null; after: T };
export type MasterPlan = {
  units: Change<UnitMasterRow>[]; components: Change<PartMasterRow>[];
  problems: Change<JobMasterRow>[]; categories: Change<CategoryMasterRow>[];
  groups: MasterGroup[]; changes: MasterChangePreview[]; errors: string[];
};
const trim = (value: string) => value.trim().replace(/\s+/g, " ");
export const masterKey = (value: string) => trim(value).toLocaleLowerCase("en-US");
const show = (value: unknown) => value === null || value === "" || value === undefined ? "Kosong" : String(value);

function groupPlan<T extends object, R extends object>(
  label: string, rows: R[], existing: T[],
  rowKey: (row: R) => string, existingKey: (row: T) => string,
  normalize: (row: R) => R,
  compute: (row: R, old: T | null) => T | string,
  fields: readonly [keyof T, string][],
  mode: MasterImportMode, plan: MasterPlan,
): Change<T>[] {
  const group = { label, total: rows.length, added: 0, updated: 0, duplicate: 0 };
  plan.groups.push(group);
  const found = new Map<string, T[]>();
  for (const record of existing) {
    const key = masterKey(existingKey(record));
    found.set(key, [...(found.get(key) ?? []), record]);
  }
  const seen = new Map<string, string>();
  const result: Change<T>[] = [];
  for (const candidate of rows) {
    const row = normalize(candidate), id = rowKey(row), key = masterKey(id);
    if (!key) { plan.errors.push(`${label}: identitas kosong.`); continue; }
    const normalized = JSON.stringify(row);
    if (seen.has(key)) {
      if (seen.get(key) !== normalized) plan.errors.push(`${label} ${id}: isi baris ganda berbeda. Sisakan satu baris yang benar.`);
      else group.duplicate++;
      continue;
    }
    seen.set(key, normalized);
    const matches = found.get(key) ?? [];
    if (matches.length > 1) { plan.errors.push(`${label} ${id}: identitas ganda pada master. Periksa sebelum impor.`); continue; }
    const old = matches[0] ?? null;
    if (old && mode === "add-only") { group.duplicate++; continue; }
    const next = compute(row, old);
    if (typeof next === "string") { plan.errors.push(`${label} ${id}: ${next}`); continue; }
    const differences = old ? fields.filter(([field]) => old[field] !== next[field]).map(([field, name]) => ({
      label: name, before: show(old[field]), after: show(next[field]),
    })) : [];
    if (old && !differences.length) { group.duplicate++; continue; }
    result.push({ before: old, after: next });
    if (old) {
      group.updated++;
      plan.changes.push({ key: id, label, fields: differences });
    } else group.added++;
  }
  return result;
}

/** Plan is pure and used unchanged for preview and transactional save. Blank
 * cells preserve existing fields; identity is never renamed and rows omitted
 * from a workbook are never removed. */
export function planMasterImport(upload: MasterUpload, existing: MasterExisting, mode: MasterImportMode): MasterPlan {
  const plan: MasterPlan = { units: [], components: [], problems: [], categories: [], groups: [], changes: [], errors: [] };
  const total = upload.units.length + upload.components.length + upload.problems.length + upload.categories.length;
  if (!total || total > 2000) plan.errors.push("Jumlah data harus 1–2.000 baris.");
  let sort = Math.max(0, ...existing.categories.map(v => v.sort));
  plan.categories = groupPlan("Kategori", upload.categories, existing.categories, v => v.nama, v => v.nama,
    v => ({ nama: trim(v.nama), avgHmHari: v.avgHmHari }),
    (v, old) => {
      const avgHmHari = v.avgHmHari ?? old?.avgHmHari;
      if (avgHmHari == null) return "AVG_HM_HARI wajib diisi untuk data baru.";
      return { nama: old?.nama ?? v.nama, avgHmHari, sort: old?.sort ?? ++sort };
    }, [["avgHmHari", "HM/hari acuan"]], mode, plan);
  const catNames = [...existing.categories, ...plan.categories.filter(v => !v.before).map(v => v.after)];
  plan.units = groupPlan("Unit", upload.units, existing.units, v => v.cn, v => v.cn,
    v => ({ cn: trim(v.cn).toUpperCase(), model: trim(v.model), eqType: trim(v.eqType), kategori: trim(v.kategori), section: trim(v.section), status: v.status, avgOverride: v.avgOverride }),
    (v, old) => {
      const eqType = v.eqType || old?.eqType || "";
      return { cn: old?.cn ?? v.cn, model: v.model || old?.model || "", eqType,
        kategori: v.kategori || old?.kategori || (!old ? kategoriFromEqType(eqType, catNames) : ""),
        section: v.section || old?.section || "", status: v.status ?? old?.status ?? "Aktif",
        avgOverride: v.avgOverride ?? old?.avgOverride ?? null };
    }, [["model","Model"],["eqType","Tipe unit"],["kategori","Kategori"],["section","Section"],["status","Status"],["avgOverride","HM/hari override"]], mode, plan);
  plan.components = groupPlan("Part", upload.components, existing.components, v => v.nama, v => v.nama,
    v => ({ nama: trim(v.nama), spoHm: v.spoHm, brand: trim(v.brand), status: v.status }),
    (v, old) => {
      const spoHm = v.spoHm ?? old?.spoHm;
      if (spoHm == null) return "SPO_HM wajib diisi untuk data baru.";
      return { nama: old?.nama ?? v.nama, spoHm, brand: v.brand || old?.brand || "", status: v.status ?? old?.status ?? "Aktif" };
    }, [["spoHm","Target HM"],["brand","Merek"],["status","Status"]], mode, plan);
  plan.problems = groupPlan("Jenis pekerjaan", upload.problems, existing.problems, v => v.nama, v => v.nama,
    v => ({ nama:trim(v.nama),...(v.workCategoryName?.trim()?{workCategoryName:trim(v.workCategoryName)}:{}) }),
    (v,old)=>{
      if(v.workCategoryName&&!existing.workCategoryAvailable)return "Kategori pekerjaan belum tersedia di database aktif.";
      if(!existing.workCategoryAvailable)return {nama:old?.nama??v.nama};
      if(old&&!v.workCategoryName)return old;
      const category=v.workCategoryName?workCategoryByLabel(v.workCategoryName,existing.workCategories??[]):inferBuiltinWorkCategory(v.nama);
      if(v.workCategoryName&&!category)return "Kategori pekerjaan tidak terdaftar. Buat kategori di Master terlebih dahulu.";
      return {nama:old?.nama??v.nama,workCategoryCode:category?.code??null,workCategoryName:category?.label??"",workCategoryBehavior:category?.behavior??null};
    }, [["workCategoryName","Kategori pekerjaan"]],mode,plan);
  plan.groups.sort((a,b) => ["Unit","Part","Jenis pekerjaan","Kategori"].indexOf(a.label) - ["Unit","Part","Jenis pekerjaan","Kategori"].indexOf(b.label));
  return plan;
}
