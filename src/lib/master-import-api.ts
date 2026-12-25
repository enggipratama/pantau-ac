import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { withTransaction } from "@/lib/db";
import { kategoriFromEqType } from "@/lib/engine";
import { siteKode } from "@/lib/schemas";
import type { MasterUpload } from "@/lib/master-excel";

const short = z.string().max(120);
const status = z.enum(["Aktif", "Nonaktif"]);
const dataSchema = z.object({
  site: siteKode,
  data: z.object({
    units: z.array(z.object({ cn: z.string().min(1).max(40), model: short, eqType: short, kategori: short, section: short, status, avgOverride: z.number().min(0).max(24).nullable() })).max(2000),
    // Impor tetap menerima SPO 0 (file lama / ekspor ulang master lama); engine membacanya sebagai belum ada target.
    components: z.array(z.object({ nama: z.string().min(1).max(120), spoHm: z.number().int().min(0).max(1_000_000), brand: short, status })).max(2000),
    problems: z.array(z.object({ nama: z.string().min(1).max(120) })).max(2000),
    categories: z.array(z.object({ nama: z.string().min(1).max(120), avgHmHari: z.number().min(0).max(24) })).max(2000),
  }),
});
const key = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
const trimmed = (value: string) => value.trim().replace(/\s+/g, " ");

type MasterGroups = Array<{ label: string; total: number; added: number; duplicate: number }>;
const masterGroups = (data: MasterUpload, existing: {
  units: string[]; components: string[]; problems: string[]; categories: string[];
}): MasterGroups => ([
  ["Unit", data.units.map((x) => x.cn), existing.units],
  ["Part", data.components.map((x) => x.nama), existing.components],
  ["Jenis pekerjaan", data.problems.map((x) => x.nama), existing.problems],
  ["Kategori", data.categories.map((x) => x.nama), existing.categories],
] as const).map(([label, uploaded, old]) => {
  const seen = new Set(old.map(key));
  let added = 0, duplicate = 0;
  for (const value of uploaded) {
    const normalized = key(value);
    if (seen.has(normalized)) duplicate++;
    else { seen.add(normalized); added++; }
  }
  return { label, total: uploaded.length, added, duplicate };
});

/** Read-only review of the active site's exact current master names. */
export const previewMasters = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(dataSchema)
  .handler(async ({ data, context }) => {
    const { requireSite } = await import("@/lib/access.server");
    const { getSql } = await import("@/lib/db");
    const access = await requireSite(context.userId, data.site, "write");
    const sql = await getSql();
    const siteId = access.site.id;
    const [units, components, problems, categories] = await Promise.all([
      sql<{ cn_unit: string }>`select cn_unit from units where site_id = ${siteId}`,
      sql<{ nama: string }>`select nama from components where site_id = ${siteId}`,
      sql<{ nama: string }>`select nama from problems where site_id = ${siteId}`,
      sql<{ nama: string }>`select nama from categories where site_id = ${siteId}`,
    ]);
    const groups = masterGroups(data.data, {
      units: units.map((x) => x.cn_unit),
      components: components.map((x) => x.nama),
      problems: problems.map((x) => x.nama),
      categories: categories.map((x) => x.nama),
    });
    return { groups, errors: [] as string[], canImport: groups.some((g) => g.added > 0) };
  });

/**
 * Atomic, additive site-specific master import.
 * Existing CN/names are never overwritten; all inserts and audit events
 * commit together or not at all.
 */
export const importMasters = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(dataSchema)
  .handler(async ({ data, context }) => {
    const { requireSite } = await import("@/lib/access.server");
    const access = await requireSite(context.userId, data.site, "write");
    const siteId = access.site.id;
    const rows: MasterUpload = data.data;
    const total = rows.units.length + rows.components.length + rows.problems.length + rows.categories.length;
    if (!total || total > 2000) return { ok: false as const, message: "Jumlah data harus 1–2000 baris.", added: 0, skipped: 0 };
    try {
      return await withTransaction(async (tx) => {
        // Ensure existing master rows cannot change during this atomic import.
        await tx.query("select id from sites where id = $1 for update", [siteId]);
        const [unitExisting, compExisting, probExisting, catExisting] = await Promise.all([
          tx<{ cn_unit: string }>`select cn_unit from units where site_id = ${siteId}`,
          tx<{ nama: string }>`select nama from components where site_id = ${siteId}`,
          tx<{ nama: string }>`select nama from problems where site_id = ${siteId}`,
          tx<{ nama: string; sort_order: number }>`select nama, sort_order from categories where site_id = ${siteId}`,
        ]);
        const uSet = new Set(unitExisting.map((v) => key(v.cn_unit)));
        const cSet = new Set(compExisting.map((v) => key(v.nama)));
        const pSet = new Set(probExisting.map((v) => key(v.nama)));
        const kSet = new Set(catExisting.map((v) => key(v.nama)));
        let added = 0, skipped = 0;
        const auditMany = async (entitas: string, records: Array<{ name: string; after: object }>) => {
          for (let offset = 0; offset < records.length; offset += 80) {
            const chunk = records.slice(offset, offset + 80);
            const params: unknown[] = [];
            const tuples = chunk.map((v, i) => {
              params.push(access.viewer.id, access.viewer.email, siteId, "tambah", entitas, v.name,
                `Impor master ${entitas}: ${v.name}`, JSON.stringify(v.after));
              const base = i * 8;
              return "(" + Array.from({ length: 7 }, (_, j) => "$" + (base + j + 1)).join(",")
                + ",$" + (base + 8) + "::jsonb)";
            });
            await tx.query(`insert into audit_log (user_id, user_email, site_id, aksi, entitas, entitas_id, ringkasan, after) values ${tuples.join(",")}`, params);
          }
        };
        // Insert in batches to avoid thousands of per-row network round trips.
        // Keep an individual audit record for every new master record.
        const insertRows = async (table: string, columns: string[], values: unknown[][]) => {
          if (!values.length) return;
          for (let offset = 0; offset < values.length; offset += 80) {
            const chunk = values.slice(offset, offset + 80);
            const params: unknown[] = [];
            const tuples = chunk.map((record, index) => {
              params.push(...record);
              const base = index * columns.length;
              return "(" + columns.map((_, col) => "$" + (base + col + 1)).join(",") + ")";
            });
            await tx.query(`insert into ${table} (${columns.join(", ")}) values ${tuples.join(",")}`, params);
          }
        };
        const catNames = catExisting.map((v) => ({ nama: v.nama, sort: Number(v.sort_order) }));
        let nextSort = Math.max(0, ...catNames.map((v) => v.sort));
        const newCategories: Array<{ nama: string; avgHmHari: number; sort: number }> = [];
        for (const item of rows.categories) {
          const nama = trimmed(item.nama);
          if (kSet.has(key(nama))) { skipped++; continue; }
          const sort = ++nextSort;
          newCategories.push({ nama, avgHmHari: item.avgHmHari, sort });
          kSet.add(key(nama)); catNames.push({ nama, sort }); added++;
        }
        await insertRows("categories", ["site_id", "nama", "avg_hm_hari", "sort_order"],
          newCategories.map((v) => [siteId, v.nama, v.avgHmHari, v.sort]));
        await auditMany("kategori", newCategories.map((v) => ({ name: v.nama, after: { nama: v.nama, avgHmHari: v.avgHmHari } })));

        const newUnits: Array<{ cn: string; model: string; eqType: string; kategori: string; section: string; status: string; avgOverride: number | null }> = [];
        for (const item of rows.units) {
          const cn = trimmed(item.cn).toUpperCase();
          if (uSet.has(key(cn))) { skipped++; continue; }
          const model = trimmed(item.model), eqType = trimmed(item.eqType), section = trimmed(item.section);
          const kategori = trimmed(item.kategori) || kategoriFromEqType(eqType, catNames);
          newUnits.push({ cn, model, eqType, kategori, section, status: item.status, avgOverride: item.avgOverride });
          uSet.add(key(cn)); added++;
        }
        await insertRows("units", ["site_id", "cn_unit", "eq_model", "eq_type", "kategori", "section", "status", "avg_override"],
          newUnits.map((v) => [siteId, v.cn, v.model, v.eqType, v.kategori, v.section, v.status, v.avgOverride]));
        await auditMany("unit", newUnits.map((v) => ({ name: v.cn, after: v })));

        const newComponents: Array<{ nama: string; spoHm: number; brand: string; status: string }> = [];
        for (const item of rows.components) {
          const nama = trimmed(item.nama), brand = trimmed(item.brand);
          if (cSet.has(key(nama))) { skipped++; continue; }
          newComponents.push({ nama, spoHm: item.spoHm, brand, status: item.status });
          cSet.add(key(nama)); added++;
        }
        await insertRows("components", ["site_id", "nama", "spo_hm", "brand", "status"],
          newComponents.map((v) => [siteId, v.nama, v.spoHm, v.brand, v.status]));
        await auditMany("komponen", newComponents.map((v) => ({ name: v.nama, after: v })));

        const newProblems: Array<{ nama: string }> = [];
        for (const item of rows.problems) {
          const nama = trimmed(item.nama);
          if (pSet.has(key(nama))) { skipped++; continue; }
          newProblems.push({ nama });
          pSet.add(key(nama)); added++;
        }
        await insertRows("problems", ["site_id", "nama"], newProblems.map((v) => [siteId, v.nama]));
        await auditMany("kerusakan", newProblems.map((v) => ({ name: v.nama, after: v })));
        return { ok: true as const, message: `${added} data master ditambahkan; ${skipped} duplikat dilewati.`, added, skipped };
      });
    } catch {
      return { ok: false as const, message: "Import master gagal. Tidak ada data yang disimpan. Periksa format dan coba lagi.", added: 0, skipped: 0 };
    }
  });
