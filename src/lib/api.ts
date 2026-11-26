import { createServerFn } from "@tanstack/react-start";
import { getSql, withTransaction, type Sql } from "@/lib/db";
import { signedIn } from "@/lib/app-auth";
import {
  buildReport,
  hmLogSummary,
  kategoriFromEqType,
  todayInWita,
  type EventRec,
} from "@/lib/engine";
import { clean, dateIssue, dbMessage, hmIssues } from "@/lib/import-plan";
import { lockEvents, mapEvent, readMasters, runImportWith, type EventRow } from "@/lib/import-run";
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
        let kategori = clean(data.kategori);
        if (!kategori) {
          // Excel MASTER_UNIT!D: category follows EQ_TYPE unless set by hand.
          const categories = await tx<{ nama: string; sort_order: number }>`select nama, sort_order from categories where site_id = ${siteId}`;
          kategori = kategoriFromEqType(data.eqType, categories.map((c) => ({ nama: c.nama, sort: Number(c.sort_order) })));
        }
        const after = { cn, model: clean(data.model), eqType: clean(data.eqType), kategori, section: clean(data.section), status, avgOverride: data.avgOverride };
        if (!data.originalCn) {
          await tx`insert into units (site_id, cn_unit, eq_model, eq_type, kategori, section, status, avg_override)
            values (${siteId}, ${cn}, ${after.model}, ${after.eqType}, ${kategori}, ${after.section}, ${status}, ${data.avgOverride})`;
          await writeAudit(tx, a, "tambah", "unit", cn, `Tambah unit ${cn}`, undefined, after);
          return;
        }
        const before = await tx`select cn_unit, eq_model, eq_type, kategori, section, status, avg_override from units where site_id = ${siteId} and cn_unit = ${data.originalCn}`;
        if (!before.length) throw new Reject("Unit tidak ditemukan.");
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
      if (err instanceof Reject) return fail(err.message);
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
      if (err instanceof Reject) return fail(err.message);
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
        const removed = await tx<{ nama: string }>`delete from components where site_id = ${a.site.id} and id = ${data.id} returning nama`;
        if (!removed.length) throw new Reject("Komponen tidak ditemukan.");
        await writeAudit(tx, a, "hapus", "komponen", data.id, `Hapus komponen ${removed[0].nama}`, removed[0]);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

export const saveProblem = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(problemSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    const nama = clean(data.nama);
    if (!nama) return fail("Nama kerusakan wajib diisi.");
    try {
      await withTransaction(async (tx) => {
        if (data.id == null) {
          await tx`insert into problems (site_id, nama) values (${a.site.id}, ${nama})`;
          await writeAudit(tx, a, "tambah", "kerusakan", nama, `Tambah kerusakan ${nama}`, undefined, { nama });
          return;
        }
        const before = await tx<{ nama: string }>`select nama from problems where site_id = ${a.site.id} and id = ${data.id}`;
        if (!before.length) throw new Reject("Kerusakan tidak ditemukan.");
        await tx`update problems set nama = ${nama} where site_id = ${a.site.id} and id = ${data.id}`;
        await writeAudit(tx, a, "ubah", "kerusakan", data.id, `Ubah kerusakan ${before[0].nama} → ${nama}`, before[0], { nama });
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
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
        const removed = await tx<{ nama: string }>`delete from problems where site_id = ${a.site.id} and id = ${data.id} returning nama`;
        if (!removed.length) throw new Reject("Kerusakan tidak ditemukan.");
        await writeAudit(tx, a, "hapus", "kerusakan", data.id, `Hapus kerusakan ${removed[0].nama}`, removed[0]);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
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
      if (err instanceof Reject) return fail(err.message);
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
        const rows = await tx<{ nama: string }>`select nama from categories where site_id = ${siteId} and id = ${data.id}`;
        if (!rows.length) throw new Reject("Kategori tidak ditemukan.");
        const used = await tx<{ n: number }>`select count(*)::int as n from units where site_id = ${siteId} and kategori = ${rows[0].nama}`;
        if (Number(used[0]?.n ?? 0) > 0) throw new Reject("Kategori masih dipakai unit. Pindahkan unitnya dulu, atau ubah angkanya saja.");
        await tx`delete from categories where site_id = ${siteId} and id = ${data.id}`;
        await writeAudit(tx, a, "hapus", "kategori", data.id, `Hapus kategori ${rows[0].nama}`, rows[0]);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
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
        const removed = await tx`delete from units where site_id = ${siteId} and cn_unit = ${data.cn} returning cn_unit`;
        if (!removed.length) throw new Reject("Unit tidak ditemukan.");
        await writeAudit(tx, a, "hapus", "unit", data.cn, `Hapus unit ${data.cn}`);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

/** Thrown inside a transaction to roll back with a user-facing message. */
class Reject extends Error {}

async function unitEventsTx(tx: Sql, siteId: number, cn: string): Promise<EventRec[]> {
  const rows = await tx<EventRow>`select id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name from events where site_id = ${siteId} and cn_unit = ${cn} order by id`;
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
    if (data.jenis === "UPDATE HM" && hm == null) return fail("Catatan angka HM wajib diisi.");
    const cn = clean(data.cn);
    const mechanicName = data.jenis === "GANTI KOMPONEN" ? clean(data.mechanicName ?? "") : "";
    if (data.jenis === "GANTI KOMPONEN" && !mechanicName) return fail("Nama mekanik wajib diisi untuk pergantian komponen.");
    try {
      await withTransaction(async (tx) => {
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
          await tx`insert into events (site_id, jenis, cn_unit, tanggal, hm, komponen, problem)
            values (${siteId}, 'UPDATE HM', ${cn}, ${data.tanggal}, ${hm}, null, null)`;
          await writeAudit(tx, a, "catat", "event", cn, `Catat HM ${cn} ${data.tanggal}: ${hm}`, undefined, { jenis: data.jenis, tanggal: data.tanggal, hm });
          return;
        }
        const lines = data.lines.map((l) => ({ komponen: clean(l.komponen), problem: clean(l.problem) }));
        if (!lines.length) throw new Reject("Isi minimal satu komponen.");
        const components = await tx<{ nama: string; status: string }>`select nama, status from components where site_id = ${siteId}`;
        const problems = await tx<{ nama: string }>`select nama from problems where site_id = ${siteId}`;
        const seen = new Set<string>();
        for (const line of lines) {
          if (!line.komponen || !line.problem) throw new Reject("Komponen dan kerusakan wajib diisi.");
          if (seen.has(line.komponen)) throw new Reject("Komponen yang sama tidak perlu dua baris.");
          seen.add(line.komponen);
          const comp = components.find((c) => c.nama === line.komponen);
          if (!comp) throw new Reject(`Komponen "${line.komponen}" belum ada di data master.`);
          if (comp.status !== "Aktif") throw new Reject(`Komponen "${line.komponen}" nonaktif.`);
          if (!problems.some((p) => p.nama === line.problem)) throw new Reject(`Kerusakan "${line.problem}" belum ada di data master.`);
          if (unitEvents.some((e) => e.jenis === "GANTI KOMPONEN" && e.tanggal === data.tanggal && e.komponen === line.komponen)) {
            throw new Reject(`${line.komponen} sudah dicatat di tanggal ini.`);
          }
        }
        for (const line of lines) {
          await tx`insert into events (site_id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name)
            values (${siteId}, 'GANTI KOMPONEN', ${cn}, ${data.tanggal}, ${hm}, ${line.komponen}, ${line.problem}, ${mechanicName})`;
        }
        await writeAudit(tx, a, "catat", "event", cn, `Catat ganti ${cn} ${data.tanggal}: ${lines.map((l) => l.komponen).join(", ")}`, undefined, { tanggal: data.tanggal, hm, lines, mechanicName });
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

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
        const found = await tx<EventRow>`select id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name from events where site_id = ${siteId} and id = ${data.id}`;
        if (!found.length) throw new Reject("Baris tidak ditemukan.");
        const current = mapEvent(found[0]);
        if (current.jenis === "UPDATE HM" && hm == null) throw new Reject("Catatan angka HM wajib diisi.");
        const unitEvents = await unitEventsTx(tx, siteId, current.cn);
        if (hm != null) {
          const issue = hmIssues(unitEvents, data.tanggal, hm, [data.id]);
          if (issue) throw new Reject(issue);
        }
        if (current.jenis === "UPDATE HM") {
          if (unitEvents.some((e) => e.id !== data.id && e.jenis === "UPDATE HM" && e.tanggal === data.tanggal)) {
            throw new Reject("Angka HM untuk unit dan tanggal ini sudah dicatat.");
          }
          await tx`update events set tanggal = ${data.tanggal}, hm = ${hm} where site_id = ${siteId} and id = ${data.id}`;
          await writeAudit(tx, a, "ubah", "event", data.id, `Ubah HM ${current.cn}`, current, { tanggal: data.tanggal, hm });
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
        if (!prob.length) throw new Reject("Kerusakan belum ada di data master.");
        if (unitEvents.some((e) => e.id !== data.id && e.jenis === "GANTI KOMPONEN" && e.tanggal === data.tanggal && e.komponen === komponen)) {
          throw new Reject("Komponen itu sudah dicatat di tanggal yang sama.");
        }
        await tx`update events set tanggal = ${data.tanggal}, hm = ${hm}, komponen = ${komponen}, problem = ${problem}, mechanic_name = ${mechanicName || null} where site_id = ${siteId} and id = ${data.id}`;
        await writeAudit(tx, a, "ubah", "event", data.id, `Ubah ganti ${current.cn} ${komponen}`, current, { tanggal: data.tanggal, hm, komponen, problem, mechanicName: mechanicName || null });
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
      if (typeof err === "object" && err && "code" in err && err.code === "23503") return fail("Perubahan tidak dapat disimpan karena relasi unit, part, atau kerusakan tidak valid. Periksa Data Master.");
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
        const linked = await tx<{ id: number }>`select id from part_backlogs where site_id = ${a.site.id} and completed_event_id = ${data.id}`;
        if (linked.length) throw new Reject(`Catatan ini menjadi bukti penyelesaian backlog #${linked[0].id}. Ubah keterkaitan backlog terlebih dahulu sebelum menghapus catatan.`);
        const removed = await tx<EventRow>`delete from events where site_id = ${a.site.id} and id = ${data.id} returning id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name`;
        if (!removed.length) throw new Reject("Baris tidak ditemukan.");
        const ev = mapEvent(removed[0]);
        await writeAudit(tx, a, "hapus", "event", data.id, `Hapus catatan ${ev.cn} ${ev.tanggal}`, ev);
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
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
    const masters = await readMasters(await getSql(), a.site.id);
    const plan = planImport(data.rows, masters, todayInWita(), data.updateMechanics === true);
    const hmTotal = data.rows.filter((x) => x.jenis === "UPDATE HM").length;
    const partTotal = data.rows.length - hmTotal;
    const hmNew = plan.pending.filter((x) => x.jenis === "UPDATE HM").length;
    const partNew = plan.pending.length - hmNew;
    return {
      groups: [
        { label: "Update HM", total: hmTotal, added: hmNew, updated: 0, duplicate: plan.skippedByKind.hm },
        { label: "Ganti Part", total: partTotal, added: partNew, updated: plan.updates.length, duplicate: plan.skippedByKind.part },
      ],
      updates: plan.updates.slice(0, 20).map((c) => ({ id: c.id, cn: c.cn, tanggal: c.tanggal, hm: c.hm,
        komponen: c.komponen, before: c.before, after: c.after })),
      errors: plan.errors,
      canImport: plan.errors.length === 0 && (plan.pending.length + plan.updates.length) > 0,
    };
  });

/**
 * Import into the active site in one transaction: add new events and (only when
 * expressly requested) update names for exact matching replacement history.
 * An invalid row cancels both inserts and updates. Update HM remains immutable.
 */
export const importEvents = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(importSchema)
  .handler(async ({ data, context }) => {
    const a = await access(context.userId, data.site, "write");
    const result = await runImportWith(withTransaction, a.site.id, data.rows, todayInWita(),
      (tx, added, updated, changes) =>
        writeAudit(tx, a, "impor", "event", null,
          `Impor ${added} aktivitas baru dan perbarui ${updated} nama mekanik di ${a.site.nama}`,
          undefined,
          { rows: data.rows.length, added, updated, changes: changes.map(({ id, cn, tanggal, komponen, before, after }) =>
            ({ id, cn, tanggal, komponen, before, after })) }),
      data.updateMechanics === true,
    );
    return { ...result, site: a.site.nama };
  });

/** Public: whether the very first account may still be created (fresh install only). */
export const getSignUpStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { signUpStatus } = await import("@/lib/access.server");
  return signUpStatus();
});
