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
    components: z.array(z.object({ nama: z.string().min(1).max(120), spoHm: z.number().int().min(0).max(1_000_000), brand: short, status })).max(2000),
    problems: z.array(z.object({ nama: z.string().min(1).max(120) })).max(2000),
    categories: z.array(z.object({ nama: z.string().min(1).max(120), avgHmHari: z.number().min(0).max(24) })).max(2000),
  }),
});
const key = (value: string) => value.trim().toLocaleLowerCase("en-US");
const trimmed = (value: string) => value.trim().replace(/\s+/g, " ");

type MasterGroups = Array<{ label: string; total: number; added: number; duplicate: number }>;
const masterGroups = (data: MasterUpload, existing: {
  units: string[]; components: string[]; problems: string[]; categories: string[];
}): MasterGroups => ([
  ["Unit", data.units.map((x) => x.cn), existing.units],
  ["Part", data.components.map((x) => x.nama), existing.components],
  ["Jenis Kerusakan", data.problems.map((x) => x.nama), existing.problems],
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
    const { requireSite, audit } = await import("@/lib/access.server");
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
        const log = async (entitas: string, name: string, after: object) => {
          await audit(tx, { viewer: access.viewer, siteId, aksi: "tambah", entitas, entitasId: name, ringkasan: `Impor master ${entitas}: ${name}`, after });
        };
        // Categories first, so unit classification can use newly imported categories.
        const catNames = catExisting.map((v) => ({ nama: v.nama, sort: Number(v.sort_order) }));
        for (const item of rows.categories) {
          const nama = trimmed(item.nama);
          if (kSet.has(key(nama))) { skipped++; continue; }
          await tx`insert into categories(site_id, nama, avg_hm_hari, sort_order) values (${siteId}, ${nama}, ${item.avgHmHari}, ${Math.max(0, ...catNames.map((v) => v.sort)) + 1})`;
          await log("kategori", nama, { nama, avgHmHari: item.avgHmHari });
          kSet.add(key(nama)); catNames.push({ nama, sort: Math.max(0, ...catNames.map((v) => v.sort)) + 1 }); added++;
        }
        for (const item of rows.units) {
          const cn = trimmed(item.cn).toUpperCase();
          if (uSet.has(key(cn))) { skipped++; continue; }
          const model = trimmed(item.model), eqType = trimmed(item.eqType), section = trimmed(item.section);
          const kategori = trimmed(item.kategori) || kategoriFromEqType(eqType, catNames);
          await tx`insert into units(site_id, cn_unit, eq_model, eq_type, kategori, section, status, avg_override)
            values (${siteId}, ${cn}, ${model}, ${eqType}, ${kategori}, ${section}, ${item.status}, ${item.avgOverride})`;
          await log("unit", cn, { cn, model, eqType, kategori, section, status: item.status, avgOverride: item.avgOverride });
          uSet.add(key(cn)); added++;
        }
        for (const item of rows.components) {
          const nama = trimmed(item.nama), brand = trimmed(item.brand);
          if (cSet.has(key(nama))) { skipped++; continue; }
          await tx`insert into components(site_id, nama, spo_hm, brand, status)
            values (${siteId}, ${nama}, ${item.spoHm}, ${brand}, ${item.status})`;
          await log("komponen", nama, { nama, spoHm: item.spoHm, brand, status: item.status });
          cSet.add(key(nama)); added++;
        }
        for (const item of rows.problems) {
          const nama = trimmed(item.nama);
          if (pSet.has(key(nama))) { skipped++; continue; }
          await tx`insert into problems(site_id, nama) values (${siteId}, ${nama})`;
          await log("kerusakan", nama, { nama });
          pSet.add(key(nama)); added++;
        }
        return { ok: true as const, message: `${added} data master ditambahkan; ${skipped} duplikat dilewati.`, added, skipped };
      });
    } catch {
      return { ok: false as const, message: "Import master gagal. Tidak ada data yang disimpan. Periksa format dan coba lagi.", added: 0, skipped: 0 };
    }
  });
