import { hmWorkEmployees,replaceHmWorkMechanics,HmWorkError } from "@/lib/hm-work-store";
import { missingHmIssue } from "@/lib/strict-numbers";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { normalizeUnitSection } from "@/lib/unit-section";
import { getSql, withTransaction, type Sql } from "@/lib/db";
import { signedIn } from "@/lib/app-auth";
import { biodataIssue, changedBiodataFields, EMPTY_BIODATA, mergeBiodata } from "@/lib/employee-biodata";
import { biodataAvailable, readEmployeeBiodata, saveEmployeeBiodata } from "@/lib/employee-biodata-store";
import { updateEmployeeMembership,canEditSharedIdentity,blockedSharedIdentityIds } from "@/lib/employee-membership";
import {
  buildReport,
  hmLogSummary,
  todayInWita,
  type EventRec,
} from "@/lib/engine";
import { clean, dateIssue, dbMessage, hmIssues } from "@/lib/import-plan";
import { chooseUnitCategory } from "@/lib/category-integrity";
import { masterRenameCollision } from "@/lib/master-spelling";
import { newWorkCategoryIssue } from "@/lib/master-audit";
import { lockEvents, mapEvent, readMasters, readImportMasters, importPlanSignature, runImportWith, type EventRow } from "@/lib/import-run";
import { readWorkTaxonomy } from "@/lib/work-category-store";
import { resolveWorkCategory } from "@/lib/work-category";
import { applyWorstCase } from "@/lib/part-display";
import {
  categorySchema,
  cnSchema,
  componentSchema,
  eventEditSchema,
  idSchema,
  importSchema,
  inputSchema,
  problemSchema,
  siteSchema,
  unitSchema,
} from "@/lib/schemas";

export type Snapshot = Awaited<ReturnType<typeof buildSnapshot>>;

/** One site's data + report. `siteId` comes from requireSite, never from input. */
export async function buildSnapshot(sql: Sql, siteId: number) {
  const masters = await readMasters(sql, siteId);
  const thresholdsRow = await sql<{ prepare_months: number; urgent_months: number }>`select prepare_months, urgent_months from sites where id = ${siteId}`;
  const thresholds = { prepareMonths: Number(thresholdsRow[0]?.prepare_months ?? 2), urgentMonths: Number(thresholdsRow[0]?.urgent_months ?? 1) };
  const today = todayInWita();
  const engineReport = buildReport({ today, ...masters, thresholds });
  // "HM per hari dari catatan" = Excel HM_TERAKHIR (HM_LOG rows only, >= 2
  // readings >= 7 days apart). Informative only; plans use the category.
  const measured = masters.units.map((u) => ({ cn: u.cn, avg: hmLogSummary(masters.events, u.cn).avg }));
  // OFF by default (Excel v6 parity). See STATUS_USES_WORST_CASE.
  const report = applyWorstCase(engineReport, new Map(measured.map((m) => [m.cn, m.avg])), today);
  return { ...masters, ...report, measured, today, thresholds };
}

const fail = (message: string) => ({ ok: false as const, message });

async function access(userId: string, site: string, need: "read" | "write") {
  const { requireSite } = await import("@/lib/access.server");
  return requireSite(userId, site, need);
}

async function writeAudit(tx: Sql, a: Awaited<ReturnType<typeof access>>, aksi: string, entitas: string, entitasId: string | number | null, ringkasan: string, before?: unknown, after?: unknown) {
  const { audit } = await import("@/lib/access.server");
  await audit(tx, { viewer: a.viewer, siteId: a.site.id, aksi, entitas, entitasId, ringkasan, before, after });
}

/** Site data for the signed-in caller (403 without access to that site). */
export const getSnapshot = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .validator(siteSchema)
  .handler(async ({ data, context }) => {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const a = await access(context.userId, data.site, "read");
    const sql = await getSql();
    return { ...(await buildSnapshot(sql, a.site.id)), site: { kode: a.site.kode, nama: a.site.nama }, role: a.role };
  });

export const saveUnit = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(unitSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    const siteId = a.site.id;
    const cn = clean(data.cn).toUpperCase();
    if (!cn) return fail("CN unit wajib diisi.");
    const status = data.status === "Nonaktif" ? "Nonaktif" : "Aktif";
    try {
      await withTransaction(async (tx) => {
        // Same per-site lock as master import, category rename, and delete.
        await lockEvents(tx,siteId);
        const categories = await tx<{ nama: string }>`select nama from categories where site_id = ${siteId}`;
        const before = data.originalCn ? await tx<{kategori:string}>`select cn_unit, eq_model, eq_type, kategori, section, status, avg_override from units where site_id = ${siteId} and cn_unit = ${data.originalCn}` : [];
        if (data.originalCn && !before.length) throw new Reject("Unit tidak ditemukan.");
        const choice = chooseUnitCategory(data.kategori,data.eqType,categories,before[0]?.kategori);
        if (!choice.ok) throw new Reject(choice.error);
        const kategori = choice.name;
        const after = { cn, model: clean(data.model), eqType: clean(data.eqType), kategori, section: normalizeUnitSection(data.section), status, avgOverride: data.avgOverride };
        if (!data.originalCn) {
          await tx`insert into units (site_id, cn_unit, eq_model, eq_type, kategori, section, status, avg_override)
            values (${siteId}, ${cn}, ${after.model}, ${after.eqType}, ${kategori}, ${after.section}, ${status}, ${data.avgOverride})`;
          await writeAudit(tx, a, "tambah", "unit", cn, `Tambah unit ${cn}`, undefined, after);
          return;
        }
        await tx`update units set
          cn_unit = ${cn},
          eq_model = ${after.model},
          eq_type = ${after.eqType},
          kategori = ${kategori},
          section = ${after.section},
          status = ${status},
          avg_override = ${data.avgOverride},
          updated_at = now()
          where site_id = ${siteId} and cn_unit = ${data.originalCn}`;
        await writeAudit(tx, a, "ubah", "unit", cn, `Ubah unit ${data.originalCn}`, before[0], after);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

export const saveComponent = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(componentSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    const siteId = a.site.id;
    const nama = clean(data.nama);
    if (!nama) return fail("Nama komponen wajib diisi.");
    const status = data.status === "Nonaktif" ? "Nonaktif" : "Aktif";
    const after = { nama, spoHm: data.spoHm, brand: clean(data.brand), status };
    try {
      await withTransaction(async (tx) => {
        await lockEvents(tx,siteId);
        const names = await tx<{id:number;nama:string}>`select id,nama from components where site_id = ${siteId}`;
        const old = names.find(v=>Number(v.id)===data.id);
        if (!old || old.nama!==nama) {
          const collision = masterRenameCollision(nama,names.filter(v=>Number(v.id)!==data.id),"part");
          if (collision) throw new Reject(`Nama part sudah dipakai: "${collision}". Data tidak digabung.`);
        }
        if (data.id == null) {
          await tx`insert into components (site_id, nama, spo_hm, brand, status) values (${siteId}, ${nama}, ${data.spoHm}, ${after.brand}, ${status})`;
          await writeAudit(tx, a, "tambah", "komponen", nama, `Tambah komponen ${nama}`, undefined, after);
          return;
        }
        const before = await tx`select nama, spo_hm, brand, status from components where site_id = ${siteId} and id = ${data.id}`;
        if (!before.length) throw new Reject("Komponen tidak ditemukan.");
        await tx`update components set nama = ${nama}, spo_hm = ${data.spoHm}, brand = ${after.brand}, status = ${status} where site_id = ${siteId} and id = ${data.id}`;
        await writeAudit(tx, a, "ubah", "komponen", data.id, `Ubah komponen ${nama}`, before[0], after);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

export const deleteComponent = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(idSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    try {
      await withTransaction(async (tx) => {
        await lockEvents(tx,a.site.id);
        const removed = await tx<{ nama: string }>`delete from components where site_id = ${a.site.id} and id = ${data.id} returning nama`;
        if (!removed.length) throw new Reject("Komponen tidak ditemukan.");
        await writeAudit(tx, a, "hapus", "komponen", data.id, `Hapus komponen ${removed[0].nama}`, removed[0]);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

export const saveProblem = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(problemSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    const nama = clean(data.nama);
    if (!nama) return fail("Nama jenis pekerjaan wajib diisi.");
    try {
      await withTransaction(async (tx) => {
        await lockEvents(tx,a.site.id);
        const taxonomy=await readWorkTaxonomy(tx,a.site.id);
        const old=taxonomy.problems.find(p=>p.id===data.id);
        if(data.id!=null&&!old)throw new Reject("Jenis pekerjaan tidak ditemukan.");
        if(!old||old.nama!==nama){
          const collision=masterRenameCollision(nama,taxonomy.problems.filter(v=>v.id!==data.id),"work");
          if(collision)throw new Reject(`Jenis pekerjaan sudah dipakai: "${collision}". Riwayat tidak digabung.`);
        }
        if(!taxonomy.available&&data.workCategoryCode!=null)throw new Reject("Kategori pekerjaan belum tersedia pada database aktif.");
        const code=data.workCategoryCode!==undefined?data.workCategoryCode:old?.workCategoryCode??null;
        const categoryIssue=newWorkCategoryIssue(taxonomy.available,data.id==null,code);
        if(categoryIssue)throw new Reject(categoryIssue);
        if(code&&!taxonomy.categories.some(c=>c.code===code))throw new Reject("Kategori pekerjaan tidak ditemukan di site ini.");
        if (data.id == null) {
          if(taxonomy.available)await tx`insert into problems (site_id,nama,work_category_code) values (${a.site.id},${nama},${code})`;
          else await tx`insert into problems (site_id,nama) values (${a.site.id},${nama})`;
          await writeAudit(tx,a,"tambah","kerusakan",nama,"Tambah jenis pekerjaan "+nama,undefined,{nama,workCategoryCode:code,workCategory:resolveWorkCategory(nama,code,taxonomy.categories)?.label??null});
          return;
        }
        if(taxonomy.available)await tx`update problems set nama=${nama},work_category_code=${code} where site_id=${a.site.id} and id=${data.id}`;
        else await tx`update problems set nama=${nama} where site_id=${a.site.id} and id=${data.id}`;
        await writeAudit(tx,a,"ubah","kerusakan",data.id,"Ubah jenis pekerjaan "+nama,old,{nama,workCategoryCode:code,workCategory:resolveWorkCategory(nama,code,taxonomy.categories)?.label??null});
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

export const deleteProblem = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(idSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    try {
      await withTransaction(async (tx) => {
        await lockEvents(tx,a.site.id);
        const removed = await tx<{ nama: string }>`delete from problems where site_id = ${a.site.id} and id = ${data.id} returning nama`;
        if (!removed.length) throw new Reject("Jenis pekerjaan tidak ditemukan.");
        await writeAudit(tx, a, "hapus", "kerusakan", data.id, `Hapus jenis pekerjaan ${removed[0].nama}`, removed[0]);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

export const saveCategory = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(categorySchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    const siteId = a.site.id;
    const nama = clean(data.nama);
    if (!nama) return fail("Nama kategori wajib diisi.");
    try {
      await withTransaction(async (tx) => {
        await lockEvents(tx,siteId);
        const names = await tx<{id:number;nama:string}>`select id,nama from categories where site_id = ${siteId}`;
        const current = names.find(v=>Number(v.id)===data.id);
        if(!current||current.nama!==nama){
          const collision=masterRenameCollision(nama,names.filter(v=>Number(v.id)!==data.id));
          if(collision)throw new Reject(`Kategori sudah dipakai: "${collision}". Pilih nama unik.`);
        }
        if (data.id == null) {
          const max = await tx<{ sort_order: number }>`select coalesce(max(sort_order), 0) as sort_order from categories where site_id = ${siteId}`;
          await tx`insert into categories (site_id, nama, avg_hm_hari, sort_order) values (${siteId}, ${nama}, ${data.avgHmHari}, ${Number(max[0]?.sort_order ?? 0) + 1})`;
          await writeAudit(tx, a, "tambah", "kategori", nama, `Tambah kategori ${nama}`, undefined, { nama, avgHmHari: data.avgHmHari });
          return;
        }
        const old = await tx<{ nama: string; avg_hm_hari: number }>`select nama, avg_hm_hari from categories where site_id = ${siteId} and id = ${data.id}`;
        if (!old.length) throw new Reject("Kategori tidak ditemukan.");
        await tx`update categories set nama = ${nama}, avg_hm_hari = ${data.avgHmHari} where site_id = ${siteId} and id = ${data.id}`;
        if (old[0].nama !== nama) await tx`update units set kategori = ${nama} where site_id = ${siteId} and kategori = ${old[0].nama}`;
        await writeAudit(tx, a, "ubah", "kategori", data.id, `Ubah kategori ${nama}`, old[0], { nama, avgHmHari: data.avgHmHari });
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(idSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    const siteId = a.site.id;
    try {
      await withTransaction(async (tx) => {
        await lockEvents(tx,siteId);
        const rows = await tx<{ nama: string }>`select nama from categories where site_id = ${siteId} and id = ${data.id}`;
        if (!rows.length) throw new Reject("Kategori tidak ditemukan.");
        const used = await tx<{ n: number }>`select count(*)::int as n from units where site_id = ${siteId} and kategori = ${rows[0].nama}`;
        if (Number(used[0]?.n ?? 0) > 0) throw new Reject("Kategori masih dipakai unit. Pindahkan unitnya dulu, atau ubah angkanya saja.");
        await tx`delete from categories where site_id = ${siteId} and id = ${data.id}`;
        await writeAudit(tx, a, "hapus", "kategori", data.id, `Hapus kategori ${rows[0].nama}`, rows[0]);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

export const deleteUnit = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(cnSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    const siteId = a.site.id;
    try {
      await withTransaction(async (tx) => {
        const used = await tx<{ n: number }>`select count(*)::int as n from events where site_id = ${siteId} and cn_unit = ${data.cn}`;
        if (Number(used[0]?.n ?? 0) > 0) throw new Reject("Unit ini punya catatan. Ubah status jadi Nonaktif, jangan dihapus.");
        const postExists = await tx<{name:string|null}>`select to_regclass('public.post_service_reviews')::text as name`;
        if (postExists[0]?.name && (await tx`select 1 from post_service_reviews where site_id=${siteId} and cn_unit=${data.cn} limit 1`).length) throw new Reject("Unit ini punya riwayat evaluasi part. Ubah status jadi Nonaktif, jangan dihapus.");
        const picaExists = await tx<{name:string|null}>`select to_regclass('public.pica_cases')::text as name`;
        if (picaExists[0]?.name && (await tx`select 1 from pica_cases where site_id=${siteId} and cn_unit=${data.cn} limit 1`).length) throw new Reject("Unit ini punya riwayat PICA. Ubah status jadi Nonaktif, jangan dihapus.");
        const removed = await tx`delete from units where site_id = ${siteId} and cn_unit = ${data.cn} returning cn_unit`;
        if (!removed.length) throw new Reject("Unit tidak ditemukan.");
        await writeAudit(tx, a, "hapus", "unit", data.cn, `Hapus unit ${data.cn}`);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

/** Thrown inside a transaction to roll back with a user-facing message. */
class Reject extends Error {}

async function unitEventsTx(tx: Sql, siteId: number, cn: string): Promise<EventRec[]> {
  const rows = await tx<EventRow>`select id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name, to_jsonb(events)->>'note' as note from events where site_id = ${siteId} and cn_unit = ${cn} order by id`;
  return rows.map(mapEvent);
}

export const saveInput = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(inputSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    const siteId = a.site.id;
    const today = todayInWita();
    const badDate = dateIssue(data.tanggal, today);
    if (badDate) return fail(badDate);
    const hm = data.hm;
    const missingReading=missingHmIssue(data.jenis,hm,data.ackMissingHm===true);
    if(missingReading)return fail(missingReading);
    const cn = clean(data.cn);
    const mechanicName = clean(data.mechanicName ?? "");
    if (data.jenis === "GANTI KOMPONEN" && !mechanicName) return fail("Nama mekanik wajib diisi untuk pergantian komponen.");
    try {
      const savedEvents = await withTransaction(async (tx) => {
        await lockEvents(tx, siteId);
        const unit = await tx<{ status: string }>`select status from units where site_id = ${siteId} and cn_unit = ${cn}`;
        if (!unit.length) throw new Reject("Unit belum ada di data master. Tambahkan dulu di Data master.");
        if (unit[0].status !== "Aktif") throw new Reject("Unit ini nonaktif.");
        const unitEvents = await unitEventsTx(tx, siteId, cn);
        if (hm != null) {
          const issue = hmIssues(unitEvents, data.tanggal, hm);
          if (issue) throw new Reject(issue);
        }
        if (data.jenis === "UPDATE HM") {
          if (unitEvents.some((e) => e.jenis === "UPDATE HM" && e.tanggal === data.tanggal)) {
            throw new Reject("Angka HM untuk unit dan tanggal ini sudah dicatat.");
          }
          const problem=clean(data.problem??"")||null, note=(data.note??"").trim();
          const employees=await hmWorkEmployees(tx,siteId,problem,mechanicName);
          const inserted=await tx<{id:number}>`insert into events (site_id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name, note)
            values (${siteId}, 'UPDATE HM', ${cn}, ${data.tanggal}, ${hm}, null, ${problem}, ${mechanicName||null}, ${note}) returning id`;
          await replaceHmWorkMechanics(tx,siteId,Number(inserted[0].id),context.userId,employees);
          await writeAudit(tx, a, "catat", "event", inserted[0].id, `Catat HM ${cn} ${data.tanggal}: ${hm}`, undefined, { jenis: data.jenis, tanggal: data.tanggal, hm,problem,mechanicName,note });
          return [] as number[];
        }
        const lines = data.lines.map((l) => ({ komponen: clean(l.komponen), problem: clean(l.problem) }));
        if (!lines.length) throw new Reject("Isi minimal satu komponen.");
        const components = await tx<{ nama: string; status: string }>`select nama, status from components where site_id = ${siteId}`;
        const problems = await tx<{ nama: string }>`select nama from problems where site_id = ${siteId}`;
        const seen = new Set<string>();
        for (const line of lines) {
          if (!line.komponen || !line.problem) throw new Reject("Part dan jenis pekerjaan wajib diisi.");
          if (seen.has(line.komponen)) throw new Reject("Komponen yang sama tidak perlu dua baris.");
          seen.add(line.komponen);
          const comp = components.find((c) => c.nama === line.komponen);
          if (!comp) throw new Reject(`Komponen "${line.komponen}" belum ada di data master.`);
          if (comp.status !== "Aktif") throw new Reject(`Komponen "${line.komponen}" nonaktif.`);
          if (!problems.some((p) => p.nama === line.problem)) throw new Reject(`Jenis pekerjaan "${line.problem}" belum ada di Data Master.`);
          if (unitEvents.some((e) => e.jenis === "GANTI KOMPONEN" && e.tanggal === data.tanggal && e.komponen === line.komponen)) {
            throw new Reject(`${line.komponen} sudah dicatat di tanggal ini.`);
          }
        }
        const mechanicNames = [...new Map(mechanicName.split(",").map(n => n.trim()).filter(Boolean).map(n => [n.toLocaleLowerCase("id-ID"), n])).values()];
        const employeeRows = await tx<{id:number;full_name:string;nrp:string}>`
          select e.id,e.full_name,e.nrp from employee_sites es join employees e on e.id=es.employee_id
          where es.site_id=${siteId} and es.active=true and e.status='Aktif'
        `;
        if (!mechanicNames.length) throw new Reject("Pilih minimal satu mekanik dari master karyawan.");
        const linked = mechanicNames.map(name => employeeRows.find(e => e.full_name.trim().toLocaleLowerCase("id-ID") === name.toLocaleLowerCase("id-ID")));
        if (linked.some(e => !e)) throw new Reject("Ada nama mekanik yang tidak terdaftar aktif di master karyawan site ini.");
        const savedIds: number[] = [];
        for (const line of lines) {
          const inserted = await tx<{id:number}>`insert into events (site_id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name,note)
            values (${siteId}, 'GANTI KOMPONEN', ${cn}, ${data.tanggal}, ${hm}, ${line.komponen}, ${line.problem}, ${mechanicName},${(data.note??'').trim()}) returning id`;
          savedIds.push(Number(inserted[0].id));
          for (const employee of linked) {
            if (!employee) continue;
            await tx`insert into event_mechanics(event_id,employee_id,site_id,raw_name_snapshot,linked_by)
              values(${inserted[0].id},${employee.id},${siteId},${employee.full_name},${context.userId})
              on conflict(event_id,employee_id) do nothing`;
          }
        }
        await writeAudit(tx, a, "catat", "event", cn, `Catat ganti ${cn} ${data.tanggal}: ${lines.map((l) => l.komponen).join(", ")}`, undefined, { tanggal: data.tanggal, hm, lines, mechanicName,note:(data.note??"").trim(), ackMissingHm:hm==null&&data.ackMissingHm===true });
        return savedIds;
      });
      return { ok: true as const, savedEvents };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

// On an older failover replica, Planning Service may not have been migrated yet.
async function psEvidenceLinked(tx:Sql,siteId:number,eventId:number) {
  const exists=await tx<{name:string|null}>`select to_regclass('public.ps_service_plans')::text as name`;
  return Boolean(exists[0]?.name&&(await tx`select 1 from ps_service_plans where site_id=${siteId} and source_event_id=${eventId}`).length);
}

export const updateEvent = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(eventEditSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    const siteId = a.site.id;
    const today = todayInWita();
    const badDate = dateIssue(data.tanggal, today);
    if (badDate) return fail(badDate);
    const hm = data.hm;
    try {
      await withTransaction(async (tx) => {
        await lockEvents(tx, siteId);
        const found = await tx<EventRow>`select id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name, to_jsonb(events)->>'note' as note from events where site_id = ${siteId} and id = ${data.id}`;
        if (!found.length) throw new Reject("Baris tidak ditemukan.");
        const current = mapEvent(found[0]);
        const linkedPs=await psEvidenceLinked(tx,siteId,data.id);
        if (linkedPs) throw new Reject("Catatan ini digunakan sebagai acuan atau bukti PS. Buka Koreksi catatan PS pada popup Ubah.");
        const missingReading=missingHmIssue(current.jenis,hm,data.ackMissingHm===true,current.hm);
        if(missingReading)throw new Reject(missingReading);
        const unitEvents = await unitEventsTx(tx, siteId, current.cn);
        if (hm != null) {
          const issue = hmIssues(unitEvents, data.tanggal, hm, [data.id]);
          if (issue) throw new Reject(issue);
        }
        if (current.jenis === "UPDATE HM") {
          if (unitEvents.some((e) => e.id !== data.id && e.jenis === "UPDATE HM" && e.tanggal === data.tanggal)) {
            throw new Reject("Angka HM untuk unit dan tanggal ini sudah dicatat.");
          }
          const problem=data.note===undefined?current.problem:clean(data.problem??"")||null;
          const mechanicName=data.note===undefined?current.mechanicName??"":clean(data.mechanicName??"");
          const note=data.note===undefined?current.note??"":(data.note??"").trim();
          const changedMechanic=mechanicName!==(current.mechanicName??"");
          const employees=await hmWorkEmployees(tx,siteId,problem,mechanicName,changedMechanic);
          await tx`update events set tanggal = ${data.tanggal}, hm = ${hm},problem=${problem},mechanic_name=${mechanicName||null},note=${note} where site_id = ${siteId} and id = ${data.id}`;
          if(changedMechanic)await replaceHmWorkMechanics(tx,siteId,data.id,context.userId,employees);
          await writeAudit(tx, a, "ubah", "event", data.id, `Ubah HM ${current.cn}`, current, { tanggal: data.tanggal, hm,problem,mechanicName,note });
          return;
        }
        const komponen = clean(data.komponen ?? "");
        const problem = clean(data.problem ?? "");
        const mechanicName = clean(data.mechanicName ?? "");
        if (komponen !== current.komponen) {
          const linked = await tx`select 1 from part_backlogs where site_id = ${siteId} and completed_event_id = ${data.id}`;
          if (linked.length) throw new Reject("Part tidak bisa diubah karena catatan ini menjadi bukti penyelesaian backlog. Ubah keterkaitan backlog terlebih dahulu.");
        }
        const comp = await tx`select 1 from components where site_id = ${siteId} and nama = ${komponen}`;
        if (!comp.length) throw new Reject("Komponen belum ada di data master.");
        const prob = await tx`select 1 from problems where site_id = ${siteId} and nama = ${problem}`;
        if (!prob.length) throw new Reject("Jenis pekerjaan belum ada di Data Master.");
        if (unitEvents.some((e) => e.id !== data.id && e.jenis === "GANTI KOMPONEN" && e.tanggal === data.tanggal && e.komponen === komponen)) {
          throw new Reject("Komponen itu sudah dicatat di tanggal yang sama.");
        }
        const mechanicNames = [...new Map(mechanicName.split(",").map((n) => clean(n)).filter(Boolean)
          .map((n) => [n.toLocaleLowerCase("id-ID"), n])).values()];
        if (!mechanicNames.length) throw new Reject("Pilih minimal satu mekanik dari master karyawan.");
        const employeeRows = await tx<{ id: number; full_name: string }>`select e.id, e.full_name
          from employee_sites es join employees e on e.id = es.employee_id
          where es.site_id = ${siteId} and es.active = true and e.status = 'Aktif'`;
        const linkedEmployees = mechanicNames.map((name) =>
          employeeRows.find((e) => e.full_name.trim().toLocaleLowerCase("id-ID") === name.toLocaleLowerCase("id-ID")));
        if (linkedEmployees.some((employee) => !employee)) {
          throw new Reject("Ada nama mekanik yang tidak terdaftar aktif di master karyawan site ini. Pilih ulang dari daftar mekanik.");
        }
        await tx`update events set tanggal = ${data.tanggal}, hm = ${hm}, komponen = ${komponen}, problem = ${problem}, mechanic_name = ${mechanicNames.join(", ")},note=${data.note===undefined?current.note??"":(data.note??"").trim()} where site_id = ${siteId} and id = ${data.id}`;
        await tx`delete from event_mechanics where site_id = ${siteId} and event_id = ${data.id}`;
        for (const employee of linkedEmployees) {
          if (!employee) continue;
          await tx`insert into event_mechanics(event_id, employee_id, site_id, raw_name_snapshot, linked_by)
            values (${data.id}, ${employee.id}, ${siteId}, ${employee.full_name}, ${context.userId})
            on conflict(event_id, employee_id) do nothing`;
        }
        await writeAudit(tx, a, "ubah", "event", data.id, `Ubah ganti ${current.cn} ${komponen}`, current, { tanggal: data.tanggal, hm, komponen, problem, mechanicName: mechanicNames.join(", "),note:data.note===undefined?current.note??"":(data.note??"").trim(), ackMissingHm:hm==null&&data.ackMissingHm===true });
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      if (typeof err === "object" && err && "code" in err && err.code === "23503") return fail("Perubahan tidak dapat disimpan karena relasi unit, part, atau jenis pekerjaan tidak valid. Periksa Data Master.");
      return fail(dbMessage(err));
    }
  });

export const deleteEvent = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(idSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    try {
      await withTransaction(async (tx) => {
        await lockEvents(tx, a.site.id);
        if (await psEvidenceLinked(tx,a.site.id,data.id)) throw new Reject("Catatan ini merupakan acuan atau bukti PS. Gunakan Koreksi catatan PS pada popup Ubah untuk mengganti bukti sebelum menghapus.");
        const linked = await tx<{ id: number }>`select id from part_backlogs where site_id = ${a.site.id} and completed_event_id = ${data.id}`;
        if (linked.length) throw new Reject(`Catatan ini menjadi bukti penyelesaian backlog #${linked[0].id}. Ubah keterkaitan backlog terlebih dahulu sebelum menghapus catatan.`);
        const removed = await tx<EventRow>`delete from events where site_id = ${a.site.id} and id = ${data.id} returning id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name,note`;
        if (!removed.length) throw new Reject("Baris tidak ditemukan.");
        const ev = mapEvent(removed[0]);
        await writeAudit(tx, a, "hapus", "event", data.id, `Hapus catatan ${ev.cn} ${ev.tanggal}`, ev);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

/** Read-only server preview: uses the exact same rules as the eventual transaction.
 * Revalidated at save time; concurrent writes can still change the result. */
export const previewImportEvents = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(importSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    const { planImport } = await import("@/lib/import-plan");
    const masters = await readImportMasters(await getSql(), a.site.id);
    const plan = planImport(data.rows, masters, todayInWita(), data.updateMechanics === true, data.fillHmWork === true);
    const wrongSite=Boolean(data.sourceSite&&data.sourceSite!==data.site);
    if(wrongSite)plan.errors.unshift(`File berasal dari site ${data.sourceSite}, bukan ${data.site}.`);
    const hmTotal = data.rows.filter((x) => x.jenis === "UPDATE HM").length;
    const partTotal = data.rows.length - hmTotal;
    const hmNew = plan.pending.filter((x) => x.jenis === "UPDATE HM").length;
    const partNew = plan.pending.length - hmNew;
    return {
      groups: [
        { label: "Catat HM", total: hmTotal, added: hmNew, updated: plan.hmWorkUpdates.length, duplicate: plan.skippedByKind.hm },
        { label: "Ganti Part", total: partTotal, added: partNew, updated: plan.updates.length, duplicate: plan.skippedByKind.part },
      ],
      updates: plan.updates.slice(0, 20).map((c) => ({ id: c.id, cn: c.cn, tanggal: c.tanggal, hm: c.hm,
        komponen: c.komponen, before: c.before, after: c.after })),
      hmWorkUpdates: plan.hmWorkUpdates.slice(0,20),
      reviewedSignature: importPlanSignature(a.site.id,plan),
      errors: plan.errors,
      invalidRows: plan.invalidRows,
      missingHmNew: plan.pending.filter(row=>row.jenis==="GANTI KOMPONEN"&&row.hm==null).length,
      validIndices: plan.validIndices,
      blocked: wrongSite || plan.blocked,
      canImport: !wrongSite && plan.errors.length === 0 && (plan.pending.length + plan.updates.length + plan.hmWorkUpdates.length) > 0,
      canImportValid: !wrongSite && !plan.blocked && (plan.pending.length + plan.updates.length + plan.hmWorkUpdates.length) > 0,
    };
  });

/**
 * Import into the active site in one transaction: add new events and (only when
 * expressly requested) update replacement mechanic names or fill empty HM jobs.
 * HM/date/unit and existing nonempty jobs remain immutable.
 */
export const importEvents = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(importSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    if(data.sourceSite&&data.sourceSite!==data.site)return {ok:false,message:`File berasal dari site ${data.sourceSite}, bukan ${data.site}.`,added:0,updated:0,updatedHmWork:0,updatedMechanics:0,skipped:0,rejected:data.rows.length,errors:[],site:a.site.nama};
    if(data.fillHmWork&&!data.reviewedSignature)return {ok:false,message:"Tinjau ulang file sebelum melengkapi pekerjaan HM.",added:0,updated:0,updatedHmWork:0,updatedMechanics:0,skipped:0,rejected:data.rows.length,errors:[],site:a.site.nama};
    const result = await runImportWith(withTransaction, a.site.id, data.rows, todayInWita(),
      (tx, added, updated, changes, hmWorkChanges) =>
        writeAudit(tx, a, "impor", "event", null,
          `Impor ${added} aktivitas baru dan perbarui ${updated} catatan di ${a.site.nama}`,
          undefined,
          { rows: data.rows.length, selectedRows: data.selectedRows?.length ?? data.rows.length, ackMissingHm:data.ackMissingHm===true, added, updated, changes: changes.map(({ id, cn, tanggal, komponen, before, after }) =>
            ({ id, cn, tanggal, komponen, before, after })), hmWorkChanges }),
      data.updateMechanics === true,
      data.selectedRows,
      data.ackMissingHm===true,
      data.fillHmWork===true,
      data.reviewedSignature,
    );
    return { ...result, site: a.site.nama };
  });


/** Employee directory for the active site. NRP is the stable identity key. */
export const getEmployees = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .validator(siteSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "read");
    const sql = await getSql();
    const rows = await sql<{
      id: number; nrp: string; full_name: string; job_title: string;
      status: string; site_active: boolean;
    }>`select e.id, e.nrp, e.full_name, e.job_title, e.status, es.active as site_active
       from employee_sites es join employees e on e.id = es.employee_id
       where es.site_id = ${a.site.id}
       order by e.full_name, e.nrp`;
    const admin = a.role === "admin" || a.role === "superadmin";
    const available = admin && await biodataAvailable(sql);
    const profiles = available ? await readEmployeeBiodata(sql,a.site.id) : null;
    return { siteCode:a.site.kode,biodataAvailable: available, employees: rows.map(e => ({ id:Number(e.id), nrp:e.nrp, name:e.full_name,
      jobTitle:e.job_title, status:e.status, siteActive:Boolean(e.site_active),
      ...(profiles ? {biodata:profiles.get(Number(e.id))??EMPTY_BIODATA} : {}) })) };
  });

const employeeLookupSchema = siteSchema.extend({ nrp: z.string().trim().min(1).max(40) });

export const findEmployeeByNrp = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .validator(employeeLookupSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "read");
    const sql = await getSql();
    const rows = await sql<{id:number;nrp:string;full_name:string;job_title:string;status:string;active:boolean}>`
      select e.id,e.nrp,e.full_name,e.job_title,e.status,es.active
      from employees e join employee_sites es on es.employee_id=e.id
      where es.site_id=${a.site.id} and upper(trim(e.nrp))=upper(trim(${data.nrp}))
      limit 1`;
    if (!rows.length) return { siteCode:a.site.kode,found: false as const };
    const e = rows[0];
    const available = (a.role === "admin" || a.role === "superadmin") && await biodataAvailable(sql);
    const profile = available ? (await readEmployeeBiodata(sql,a.site.id,Number(e.id))).get(Number(e.id))??EMPTY_BIODATA : undefined;
    return { siteCode:a.site.kode,found: true as const, employee: { id:Number(e.id), nrp:e.nrp, name:e.full_name,
      jobTitle:e.job_title, status:e.status, siteActive:Boolean(e.active), ...(profile ? {biodata:profile}: {}) } };
  });

const biodataSchema=z.object({
  birthDate:z.string().trim().max(10).nullable().optional(),
  permitNumber:z.string().trim().max(80).nullable().optional(),
  permitExpiry:z.string().trim().max(10).nullable().optional(),
  workLocation:z.string().trim().max(160).nullable().optional(),
});
const employeePayload = z.object({
  site: siteSchema.shape.site,
  id: z.number().int().positive().nullable().optional(),
  nrp: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(160),
  jobTitle: z.string().trim().max(120).default(""),
  status: z.enum(["Aktif", "Nonaktif"]).default("Aktif"),
  // Membership is site-scoped, distinct from the global employment status.
  siteActive: z.boolean().optional(),
  updateGlobal: z.boolean().default(true),
  biodata:biodataSchema.optional(),
});

export const saveEmployee = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(employeePayload)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    if(data.id == null && (data.siteActive !== undefined || !data.updateGlobal))return fail("Status site hanya dapat diubah pada karyawan yang sudah terdaftar.");
    const issue=biodataIssue(data.biodata,todayInWita());
    if(issue)return fail(issue);
    const nrp = data.nrp.trim();
    const fullName = data.name.trim().replace(/\s+/g, " ");
    let linkedExistingIdentity=false;
    try {
      await withTransaction(async tx => {
        let employeeId: number;
        let before: unknown;
        let auditIdentity={nrp,fullName,jobTitle:data.jobTitle,status:data.status};
        if (data.id != null) {
          const member = await tx<{id:number;active:boolean}>`select e.id,es.active from employees e
            join employee_sites es on es.employee_id=e.id
            where e.id=${data.id} and es.site_id=${a.site.id} for update`;
          if (!member.length) throw new Reject("Karyawan tidak ditemukan pada site ini.");
          const old = await tx<{nrp:string;full_name:string;job_title:string;status:"Aktif"|"Nonaktif"}>`select nrp,full_name,job_title,status from employees where id=${data.id}`;
          before = {...old[0],siteActive:member[0].active};
          if(data.updateGlobal){
            const changed=old[0].nrp!==nrp||old[0].full_name!==fullName||old[0].job_title!==data.jobTitle||old[0].status!==data.status;
            if(changed&&!await canEditSharedIdentity(tx,a.site.id,data.id,context.userId,a.role))
              throw new Reject("Identitas bersifat global dan dipakai site lain. Minta super admin untuk mengubahnya; biodata dan keanggotaan site tetap bisa diubah.");
            const duplicate = await tx`select id from employees where upper(trim(nrp))=upper(trim(${nrp})) and id<> ${data.id}`;
            if (duplicate.length) throw new Reject("NRP sudah digunakan karyawan lain.");
            await tx`update employees set nrp=${nrp},full_name=${fullName},job_title=${data.jobTitle},status=${data.status},updated_at=now() where id=${data.id}`;
          }else{
            // A membership/biodata-only save must not overwrite a concurrent
            // global identity/status change made at another site.
            auditIdentity={nrp:old[0].nrp,fullName:old[0].full_name,jobTitle:old[0].job_title,status:old[0].status};
          }
          // A site membership may be inactive even when historical links exist.
          // The row remains in place and other sites/global status are not changed by this flag.
          if(data.siteActive !== undefined && data.siteActive !== member[0].active){
            if(!await updateEmployeeMembership(tx,a.site.id,data.id,data.siteActive))throw new Reject("Keanggotaan site berubah. Muat ulang data.");
          }
          employeeId = data.id;
        } else {
          const existing = await tx<{id:number;nrp:string;full_name:string;job_title:string;status:"Aktif"|"Nonaktif"}>`select id,nrp,full_name,job_title,status from employees where upper(trim(nrp))=upper(trim(${nrp})) for update`;
          if (existing.length) {
            if (existing[0].full_name.trim().toLocaleLowerCase("id-ID") !== fullName.toLocaleLowerCase("id-ID")) {
              throw new Reject("NRP sudah terdaftar dengan nama berbeda. Gunakan mode edit pada data karyawan tersebut.");
            }
            employeeId = Number(existing[0].id);
            linkedExistingIdentity=true;
            // Linking an existing NRP must never overwrite the other site's
            // job title, name, or global employment status.
            auditIdentity={nrp:existing[0].nrp,fullName:existing[0].full_name,jobTitle:existing[0].job_title,status:existing[0].status};
          } else {
            const inserted = await tx<{id:number}>`insert into employees(nrp,full_name,job_title,status)
              values(${nrp},${fullName},${data.jobTitle},${data.status}) returning id`;
            employeeId = Number(inserted[0].id);
          }
          await tx`insert into employee_sites(employee_id,site_id,active)
            values(${employeeId},${a.site.id},true)
            on conflict(employee_id,site_id) do update set active=true,ended_at=null`;
        }
        let biodataFields:string[]=[];
        if(data.biodata && Object.keys(data.biodata).length){
          if(!await biodataAvailable(tx))throw new Reject("Biodata belum tersedia pada database ini.");
          const previous=(await readEmployeeBiodata(tx,a.site.id,employeeId)).get(employeeId);
          const next=mergeBiodata(previous,data.biodata,data.id==null);
          biodataFields=changedBiodataFields(previous,next).map(f=>f.label);
          if(biodataFields.length)await saveEmployeeBiodata(tx,a.site.id,employeeId,next);
        }
        // Audit which fields changed without copying private DOB or permit values into history.
        await writeAudit(tx,a,data.id==null?"tambah":"ubah","employee",employeeId,
          `${data.id==null?"Tambah":"Ubah"} karyawan ${auditIdentity.fullName} (NRP ${auditIdentity.nrp})`,before,{...auditIdentity,...(data.id==null?{siteActive:true}:data.siteActive!==undefined?{siteActive:data.siteActive}:{}),biodataFields});
      });
      return {ok:true as const,linkedExistingIdentity};
    } catch(err) {
      if(err instanceof Reject) return fail(err.message);
      const msg=String(err);
      if(msg.includes("employees_nrp_normalized_uq")) return fail("NRP sudah digunakan karyawan lain.");
      return fail(dbMessage(err));
    }
  });

async function employeeHasPsRecords(tx:Sql,employeeId:number,siteId?:number) {
  const exists=await tx<{name:string|null}>`select to_regclass('public.ps_service_plans')::text as name`;
  if(!exists[0]?.name)return false;
  const teams=await tx<{name:string|null}>`select to_regclass('public.ps_service_mechanics')::text as name`;
  if(teams[0]?.name&&(await tx`select p.site_id from ps_service_mechanics m join ps_service_plans p on p.id=m.ps_id where m.employee_id=${employeeId} and (${siteId??null}::int is null or p.site_id=${siteId??null}::int) limit 1`).length)return true;
  return Boolean((await tx`select site_id from ps_service_plans where (assigned_employee_id=${employeeId} or actual_employee_id=${employeeId})
    and (${siteId??null}::int is null or site_id=${siteId??null}::int) limit 1`).length);
}

const removeEmployeeSchema = siteSchema.extend({ id: z.number().int().positive() });
export const removeEmployeeFromSite = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(removeEmployeeSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    try {
      await withTransaction(async tx => {
        const employee = await tx<{nrp:string;full_name:string}>`select e.nrp,e.full_name from employees e
          join employee_sites es on es.employee_id=e.id
          where e.id=${data.id} and es.site_id=${a.site.id} and es.active=true for update`;
        if (!employee.length) throw new Reject("Karyawan tidak ditemukan atau sudah tidak aktif pada site ini.");
        const links = await tx<{count:number}>`select count(*)::int as count from event_mechanics
          where employee_id=${data.id} and site_id=${a.site.id}`;
        const reviews = await tx<{count:number}>`select count(*)::int as count from event_mechanic_reviews
          where site_id=${a.site.id} and (verified_employee_id=${data.id} or suggested_employee_id=${data.id})`;
        if (Number(links[0]?.count??0)>0 || Number(reviews[0]?.count??0)>0 || await employeeHasPsRecords(tx,data.id,a.site.id)) {
          throw new Reject("Karyawan sudah terhubung dengan riwayat atau Planning PS. Nonaktifkan agar riwayat tetap aman.");
        }
        await tx`update employee_sites set active=false,ended_at=now() where employee_id=${data.id} and site_id=${a.site.id}`;
        await writeAudit(tx,a,"hapus","employee",data.id,
          `Keluarkan karyawan ${employee[0].full_name} dari site`,employee[0],{active:false});
      });
      return {ok:true as const};
    } catch(err) {
      if(err instanceof Reject) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

/** Permanently remove a global employee only when no site or historical record depends on it. */
const deleteEmployeeSchema = siteSchema.extend({ id: z.number().int().positive() });
export const deleteEmployee = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(deleteEmployeeSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    if (a.role !== "superadmin") return fail("Hanya Superadmin yang dapat menghapus master karyawan.");
    try {
      await withTransaction(async tx => {
        const employee = await tx<{ nrp: string; full_name: string; job_title: string; status: string }>`select e.nrp,e.full_name,e.job_title,e.status
          from employees e join employee_sites es on es.employee_id=e.id
          where e.id=${data.id} and es.site_id=${a.site.id} for update`;
        if (!employee.length) throw new Reject("Karyawan tidak ditemukan pada site ini.");
        const history = await tx<{ count: number }>`select count(*)::int as count from event_mechanics where employee_id=${data.id}`;
        const reviews = await tx<{ count: number }>`select count(*)::int as count from event_mechanic_reviews
          where verified_employee_id=${data.id} or suggested_employee_id=${data.id}`;
        const memberships = await tx<{ count: number }>`select count(*)::int as count from employee_sites where employee_id=${data.id}`;
        if (Number(history[0]?.count ?? 0) > 0 || Number(reviews[0]?.count ?? 0) > 0 || await employeeHasPsRecords(tx,data.id)) {
          throw new Reject("Karyawan sudah terhubung dengan riwayat, verifikasi mekanik, atau Planning PS. Nonaktifkan agar riwayat tetap aman.");
        }
        if (Number(memberships[0]?.count ?? 0) > 1) {
          throw new Reject("Karyawan masih terdaftar pada site lain. Penghapusan master global dibatalkan.");
        }
        await writeAudit(tx, a, "hapus", "employee", data.id,
          `Hapus master karyawan ${employee[0].full_name} (NRP ${employee[0].nrp})`, employee[0]);
        await tx`delete from employee_sites where employee_id=${data.id} and site_id=${a.site.id}`;
        await tx`delete from employees where id=${data.id}`;
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject || err instanceof HmWorkError) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

const employeeImportSchema = z.object({
  site: siteSchema.shape.site,
  sourceSite: siteSchema.shape.site.nullable().optional(),
  reviewToken:z.string().regex(/^[a-f0-9]{64}$/).optional(),
  rows: z.array(z.object({
    nrp:z.string().trim().min(1).max(40),
    name:z.string().trim().min(1).max(160),
    jobTitle:z.string().trim().max(120).nullable().default(null),
    status:z.enum(["Aktif","Nonaktif"]).nullable().default(null),
    siteActive:z.boolean().nullable().default(null),
    biodata:biodataSchema.optional(),
  })).min(1).max(2000),
});
async function buildEmployeeImportPlan(sql:Sql, siteId:number, data:z.infer<typeof employeeImportSchema>,actor:{userId:string;role:string},lock=false) {
  const {planEmployeeImport}=await import("@/lib/employee-import-plan");
  const keys=[...new Set(data.rows.map(v=>v.nrp.trim().toUpperCase()))];
  const found=await sql.query<{id:number;nrp:string;full_name:string;job_title:string;status:string;site_active:boolean|null}>(
    "select e.id,e.nrp,e.full_name,e.job_title,e.status,es.active as site_active from employees e left join employee_sites es on es.employee_id=e.id and es.site_id=$1 where upper(trim(e.nrp))=any($2::text[]) order by e.nrp"+(lock?" for update of e":""),[siteId,keys]);
  const available=await biodataAvailable(sql);
  const profiles=available ? await readEmployeeBiodata(sql,siteId) : new Map();
  const plan=planEmployeeImport(data.rows,found.map(v=>({id:Number(v.id),nrp:v.nrp,name:v.full_name,jobTitle:v.job_title,status:v.status==="Nonaktif"?"Nonaktif":"Aktif",siteActive:v.site_active==null?null:Boolean(v.site_active),
    biodata:v.site_active==null?undefined:profiles.get(Number(v.id))})),todayInWita());
  const globalChanges=plan.changes.filter(({before,after})=>before&&before.siteActive!==null&&(before.jobTitle!==after.jobTitle||before.status!==after.status));
  const blocked=await blockedSharedIdentityIds(sql,siteId,globalChanges.map(({before})=>before!.id),actor.userId,actor.role);
  for(const {before,after} of globalChanges){
    if(blocked.has(before!.id))plan.errors.push(`NRP ${after.nrp}: perubahan jabatan/status global memerlukan akses admin di semua site terkait.`);
  }
  if(!available&&data.rows.some(v=>v.biodata&&Object.values(v.biodata).some(Boolean)))plan.errors.unshift("Biodata belum tersedia pada database ini.");
  if(data.sourceSite&&data.sourceSite!==data.site)plan.errors.unshift(`File berasal dari site ${data.sourceSite}, bukan ${data.site}.`);
  const {createHash}=await import("node:crypto");
  const token=createHash("sha256").update(JSON.stringify([data.site,data.rows,plan])).digest("hex");
  return {plan,token};
}
export const previewImportEmployees=createServerFn({method:"POST"})
  .middleware([signedIn]).validator(employeeImportSchema)
  .handler(async({data,context})=>{
    const a=await access(context.userId,data.site,"write");
    const {plan,token}=await buildEmployeeImportPlan(await getSql(),a.site.id,data,{userId:context.userId,role:a.role});
    const changes=plan.changes.map(({before,after})=>{
      const fields:string[]=[];
      if(before?.siteActive===null)fields.push("Tambahkan ke site");
      if(before?.siteActive!=null){
        if(before.jobTitle!==after.jobTitle)fields.push(`Jabatan | Global: ${before.jobTitle||"Kosong"} → ${after.jobTitle||"Kosong"}`);
        if(before.status!==after.status)fields.push(`Status kerja | Global: ${before.status} → ${after.status}`);
      }
      for(const f of changedBiodataFields(before?.biodata,after.biodata))fields.push(`${f.label}: ${f.before??"Kosong"} → ${f.after??"Kosong"}`);
      return `${after.nrp} · ${after.name} · ${fields.length?fields.join(" · "):"Karyawan baru"}`;
    });
    return {added:plan.added,updated:plan.updated,duplicate:plan.duplicate,errors:plan.errors,changes,reviewToken:token,canImport:!plan.errors.length&&plan.changes.length>0};
  });
export const importEmployees = createServerFn({method:"POST"})
  .middleware([signedIn]).validator(employeeImportSchema)
  .handler(async({data,context})=>{
    const a=await access(context.userId,data.site,"write");
    try{
      return await withTransaction(async tx=>{
        await tx.query("select id from sites where id=$1 for update",[a.site.id]);
        const {plan,token}=await buildEmployeeImportPlan(tx,a.site.id,data,{userId:context.userId,role:a.role},true);
        if(plan.errors.length)return fail(plan.errors.slice(0,3).join(" "));
        if(data.reviewToken&&data.reviewToken!==token)return fail("Data berubah sejak ditinjau. Pilih file lagi.");
        for(const {before,after} of plan.changes){
          let id:number;
          if(before){
            id=before.id;
            // Existing site member: update only explicitly supplied fields.
            // Linking a global identity never edits another site's master.
            if(before.siteActive!==null)
              await tx`update employees set job_title=${after.jobTitle},status=${after.status},updated_at=now() where id=${id}`;
          }else{
            const ins=await tx<{id:number}>`insert into employees(nrp,full_name,job_title,status) values(${after.nrp},${after.name},${after.jobTitle},${after.status}) returning id`;
            id=Number(ins[0].id);
          }
          if(!before||before.siteActive===null){
            await tx`insert into employee_sites(employee_id,site_id,active,ended_at) values(${id},${a.site.id},${after.siteActive},case when ${after.siteActive} then null else now() end)
              on conflict(employee_id,site_id) do nothing`;
          }
          const biodataFields=changedBiodataFields(before?.biodata,after.biodata).map(f=>f.label);
          if(biodataFields.length)await saveEmployeeBiodata(tx,a.site.id,id,after.biodata);
          const beforeBasic=before?{id:before.id,nrp:before.nrp,name:before.name,jobTitle:before.jobTitle,status:before.status,siteActive:before.siteActive}:undefined;
          const afterBasic={nrp:after.nrp,name:after.name,jobTitle:after.jobTitle,status:after.status,siteActive:after.siteActive,biodataFields};
          await writeAudit(tx,a,before?.siteActive!=null?"ubah":"tambah","employee",id,`Impor karyawan ${after.nrp}`,beforeBasic,afterBasic);
        }
        return {ok:true as const,count:plan.changes.length,added:plan.added,updated:plan.updated,skipped:plan.duplicate};
      });
    }catch(err){
      if(err instanceof Reject)return fail(err.message);
      return fail(dbMessage(err));
    }
  });

/** Build a review queue from preserved legacy text; no automatic identity matching. */
export const getMechanicReviewQueue = createServerFn({method:"GET"})
  .middleware([signedIn])
  .validator(siteSchema)
  .handler(async({data,context})=>{
    const a=await access(context.userId,data.site,"read");
    const sql=await getSql();
    const events=await sql<{id:number;cn_unit:string;tanggal:string;komponen:string;mechanic_name:string}>`
      select id,cn_unit,tanggal,komponen,mechanic_name from events
      where site_id=${a.site.id} and (jenis='GANTI KOMPONEN' or problem is not null) and nullif(trim(mechanic_name),'') is not null
        and not exists (select 1 from event_mechanics em where em.event_id=events.id and em.site_id=events.site_id)
      order by tanggal desc,id desc`;
    await withTransaction(async tx=>{
      for(const event of events){
        const parts=[...new Map(event.mechanic_name.split(",").map(n=>n.trim().replace(/\\s+/g," ")).filter(Boolean).map(n=>[n.toLocaleLowerCase("id-ID"),n])).values()];
        for(const raw of parts){
          await tx`insert into event_mechanic_reviews(event_id,site_id,raw_name,status)
            values(${event.id},${a.site.id},${raw},'pending') on conflict(event_id,raw_name) do nothing`;
        }
      }
    });
    const rows=await sql<{id:number;event_id:number;raw_name:string;status:string;cn_unit:string;tanggal:string;komponen:string;verified_employee_id:number|null}>`
      select r.id,r.event_id,r.raw_name,r.status,e.cn_unit,e.tanggal,coalesce(e.komponen,e.problem) as komponen,r.verified_employee_id
      from event_mechanic_reviews r join events e on e.id=r.event_id and e.site_id=r.site_id
      where r.site_id=${a.site.id} and exists (select 1 from regexp_split_to_table(coalesce(e.mechanic_name,''),',') n where lower(trim(n))=lower(trim(r.raw_name))) order by e.tanggal desc,r.id desc limit 1000`;
    const employees=await sql<{id:number;nrp:string;full_name:string}>`
      select e.id,e.nrp,e.full_name from employee_sites es join employees e on e.id=es.employee_id
      where es.site_id=${a.site.id} and es.active=true and e.status='Aktif' order by e.full_name`;
    return {siteCode:a.site.kode,rows:rows.map(r=>({...r,id:Number(r.id),event_id:Number(r.event_id),verified_employee_id:r.verified_employee_id==null?null:Number(r.verified_employee_id)})),
      employees:employees.map(e=>({id:Number(e.id),nrp:e.nrp,name:e.full_name}))};
  });


/** Read-only work history for one verified mechanic, keyed by the event_mechanics relation. */
const mechanicWorkHistorySchema = z.object({
  site: siteSchema.shape.site,
  employeeId: z.number().int().positive(),
});
export const getMechanicWorkHistory = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .validator(mechanicWorkHistorySchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "read");
    const sql = await getSql();
    const rows = await sql<{ id: number; cn: string; tanggal: string; hm: number | null; komponen: string | null; problem: string | null }>`
      select ev.id, ev.cn_unit as cn, ev.tanggal::text as tanggal, ev.hm, ev.komponen, ev.problem
      from event_mechanics em
      join employee_sites es on es.employee_id=em.employee_id and es.site_id=em.site_id
      join events ev on ev.id = em.event_id and ev.site_id = em.site_id
      where em.site_id = ${a.site.id} and em.employee_id = ${data.employeeId}
        and (ev.jenis = 'GANTI KOMPONEN' or ev.problem is not null)
      order by ev.tanggal desc, ev.id desc
    `;
    return { siteCode:a.site.kode,rows: rows.map((row) => ({
      ...row,
      id: Number(row.id),
      hm: row.hm == null ? null : Number(row.hm),
    })) };
  });

/** Productivity counts distinct replacement events per verified mechanic (no duration allocation). */
export const getMechanicProductivity=createServerFn({method:"GET"})
  .middleware([signedIn])
  .validator(siteSchema)
  .handler(async({data,context})=>{
    const a=await access(context.userId,data.site,"read");
    const sql=await getSql();
    const rows=await sql<{employee_id:number;nrp:string;full_name:string;job_title:string;replacement_count:number;unit_count:number;last_activity:string|null;event_ids:number[]}>`
      select e.id as employee_id,e.nrp,e.full_name,e.job_title,
        array_agg(distinct ev.id)::int[] as event_ids,
        count(distinct ev.id)::int as replacement_count,
        count(distinct ev.cn_unit)::int as unit_count,
        max(ev.tanggal)::text as last_activity
      from event_mechanics em
      join employees e on e.id=em.employee_id
      join employee_sites es on es.employee_id=em.employee_id and es.site_id=em.site_id
      join events ev on ev.id=em.event_id and ev.site_id=em.site_id
      where em.site_id=${a.site.id} and (ev.jenis='GANTI KOMPONEN' or ev.problem is not null)
      group by e.id,e.nrp,e.full_name,e.job_title
      order by replacement_count desc,e.full_name`;
    return {siteCode:a.site.kode,rows:rows.map(r=>({...r,employee_id:Number(r.employee_id),event_ids:r.event_ids.map(Number),replacement_count:Number(r.replacement_count),unit_count:Number(r.unit_count)}))};
  });

const verifyMechanicSchema=z.object({
  site:siteSchema.shape.site, reviewId:z.number().int().positive(), employeeId:z.number().int().positive()
});
export const verifyEventMechanic=createServerFn({method:"POST"})
  .middleware([signedIn])
  .validator(verifyMechanicSchema)
  .handler(async({data,context})=>{
    const a=await access(context.userId,data.site,"write");
    try{
      let linkedCount=0;
      await withTransaction(async tx=>{
        await lockEvents(tx,a.site.id);
        const rows=await tx<{id:number;event_id:number;raw_name:string}>`
          select r.id,r.event_id,r.raw_name from event_mechanic_reviews r join events ev on ev.id=r.event_id and ev.site_id=r.site_id
          where r.id=${data.reviewId} and r.site_id=${a.site.id} and exists (select 1 from regexp_split_to_table(coalesce(ev.mechanic_name,''),',') n where lower(trim(n))=lower(trim(r.raw_name))) for update of r`;
        if(!rows.length)throw new Reject("Baris verifikasi tidak ditemukan.");
        const rawName=rows[0].raw_name;
        const emp=await tx<{id:number;full_name:string;nrp:string}>`
          select e.id,e.full_name,e.nrp from employees e join employee_sites es on es.employee_id=e.id
          where e.id=${data.employeeId} and es.site_id=${a.site.id} and es.active=true and e.status='Aktif'`;
        if(!emp.length)throw new Reject("Karyawan tidak aktif atau bukan anggota site ini.");
        const occurrences=await tx<{id:number;event_id:number}>`
          select r.id,r.event_id from event_mechanic_reviews r
          join events ev on ev.id=r.event_id and ev.site_id=r.site_id
          where r.site_id=${a.site.id} and lower(trim(r.raw_name))=lower(trim(${rawName})) and exists (select 1 from regexp_split_to_table(coalesce(ev.mechanic_name,''),',') n where lower(trim(n))=lower(trim(r.raw_name)))`;
        for(const occurrence of occurrences){
          await tx`update event_mechanic_reviews set status='verified',verified_employee_id=${data.employeeId},
            reviewed_by=${context.userId},reviewed_at=now(),suggested_employee_id=${data.employeeId} where id=${occurrence.id} and site_id=${a.site.id}`;
          await tx`insert into event_mechanics(event_id,employee_id,site_id,raw_name_snapshot,linked_by)
            values(${occurrence.event_id},${data.employeeId},${a.site.id},${rawName},${context.userId})
            on conflict(event_id,employee_id) do update set raw_name_snapshot=excluded.raw_name_snapshot,linked_by=excluded.linked_by,linked_at=now()`;
          linkedCount++;
        }
        await writeAudit(tx,a,"verifikasi","event_mechanic",data.reviewId,
          `Verifikasi nama ${rawName} → ${emp[0].full_name} (NRP ${emp[0].nrp}) pada ${linkedCount} riwayat`,
          {rawName,occurrences:linkedCount},{employeeId:data.employeeId});
      });
      return {ok:true as const,count:linkedCount};
    }catch(err){if(err instanceof Reject)return fail(err.message);return fail(dbMessage(err));}
  });

/** Public: whether the very first account may still be created (fresh install only). */
export const getSignUpStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { signUpStatus } = await import("@/lib/access.server");
  return signUpStatus();
});
