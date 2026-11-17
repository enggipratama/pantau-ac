import { createServerFn } from "@tanstack/react-start";
import { getSql, withTransaction, type Sql } from "@/lib/db";
import { adminAuth, viewerAuth } from "@/lib/app-auth";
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
  type ImportRow,
  categorySchema,
  cnSchema,
  componentSchema,
  eventEditSchema,
  idSchema,
  importSchema,
  inputSchema,
  logoSchema,
  problemSchema,
  unitSchema,
} from "@/lib/schemas";

export type Snapshot = Awaited<ReturnType<typeof buildSnapshot>>;

async function buildSnapshot() {
  const sql = await getSql();
  const masters = await readMasters(sql);
  const today = todayInWita();
  const engineReport = buildReport({ today, ...masters });
  // "HM per hari dari catatan" = Excel HM_TERAKHIR (HM_LOG rows only, >= 2
  // readings >= 7 days apart). Informative only; plans use the category.
  const measured = masters.units.map((u) => ({ cn: u.cn, avg: hmLogSummary(masters.events, u.cn).avg }));
  // OFF by default (Excel v6 parity). See STATUS_USES_WORST_CASE.
  const report = applyWorstCase(engineReport, new Map(measured.map((m) => [m.cn, m.avg])), today);
  const logoRows = await sql<{ value: string }>`select value from app_settings where key = 'logo'`;
  return { ...masters, ...report, measured, today, logo: logoRows[0]?.value || null };
}

const fail = (message: string) => ({ ok: false as const, message });

/** Public read (guest view). */
export const getSnapshot = createServerFn({ method: "GET" })
  .handler(async () => buildSnapshot());

export const saveLogo = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(logoSchema)
  .handler(async ({ data }) => {
    const logo = data.logo.trim();
    const sql = await getSql();
    if (!logo) {
      await sql`delete from app_settings where key = 'logo'`;
      return { ok: true as const };
    }
    if (!/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(logo) || logo.length > 180000) {
      return fail("Pakai gambar PNG, JPG, atau WebP yang tidak terlalu besar.");
    }
    await sql`insert into app_settings (key, value) values ('logo', ${logo})
      on conflict (key) do update set value = excluded.value`;
    return { ok: true as const };
  });

export const saveUnit = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(unitSchema)
  .handler(async ({ data }) => {
    const cn = clean(data.cn).toUpperCase();
    if (!cn) return fail("CN unit wajib diisi.");
    const status = data.status === "Nonaktif" ? "Nonaktif" : "Aktif";
    const sql = await getSql();
    try {
      let kategori = clean(data.kategori);
      if (!kategori) {
        // Excel MASTER_UNIT!D: category follows EQ_TYPE unless set by hand.
        const categories = await sql<{ nama: string; sort_order: number }>`select nama, sort_order from categories`;
        kategori = kategoriFromEqType(data.eqType, categories.map((c) => ({ nama: c.nama, sort: Number(c.sort_order) })));
      }
      if (!data.originalCn) {
        await sql`insert into units (cn_unit, eq_model, eq_type, kategori, site, section, status, avg_override)
          values (${cn}, ${clean(data.model)}, ${clean(data.eqType)}, ${kategori}, ${clean(data.site)}, ${clean(data.section)}, ${status}, ${data.avgOverride})`;
      } else {
        const updated = await sql`update units set
          cn_unit = ${cn},
          eq_model = ${clean(data.model)},
          eq_type = ${clean(data.eqType)},
          kategori = ${kategori},
          site = ${clean(data.site)},
          section = ${clean(data.section)},
          status = ${status},
          avg_override = ${data.avgOverride},
          updated_at = now()
          where cn_unit = ${data.originalCn} returning cn_unit`;
        if (!updated.length) return fail("Unit tidak ditemukan.");
      }
      return { ok: true as const };
    } catch (err) {
      return fail(dbMessage(err));
    }
  });

export const saveComponent = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(componentSchema)
  .handler(async ({ data }) => {
    const nama = clean(data.nama);
    if (!nama) return fail("Nama komponen wajib diisi.");
    const status = data.status === "Nonaktif" ? "Nonaktif" : "Aktif";
    const sql = await getSql();
    try {
      if (data.id == null) {
        await sql`insert into components (nama, spo_hm, brand, status) values (${nama}, ${data.spoHm}, ${clean(data.brand)}, ${status})`;
      } else {
        await sql`update components set nama = ${nama}, spo_hm = ${data.spoHm}, brand = ${clean(data.brand)}, status = ${status} where id = ${data.id}`;
      }
      return { ok: true as const };
    } catch (err) {
      return fail(dbMessage(err));
    }
  });

export const deleteComponent = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(idSchema)
  .handler(async ({ data }) => {
    const sql = await getSql();
    try {
      const removed = await sql`delete from components where id = ${data.id} returning id`;
      if (!removed.length) return fail("Komponen tidak ditemukan.");
      return { ok: true as const };
    } catch (err) {
      return fail(dbMessage(err));
    }
  });

export const saveProblem = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(problemSchema)
  .handler(async ({ data }) => {
    const nama = clean(data.nama);
    if (!nama) return fail("Nama kerusakan wajib diisi.");
    const sql = await getSql();
    try {
      if (data.id == null) await sql`insert into problems (nama) values (${nama})`;
      else await sql`update problems set nama = ${nama} where id = ${data.id}`;
      return { ok: true as const };
    } catch (err) {
      return fail(dbMessage(err));
    }
  });

export const deleteProblem = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(idSchema)
  .handler(async ({ data }) => {
    const sql = await getSql();
    try {
      const removed = await sql`delete from problems where id = ${data.id} returning id`;
      if (!removed.length) return fail("Kerusakan tidak ditemukan.");
      return { ok: true as const };
    } catch (err) {
      return fail(dbMessage(err));
    }
  });

export const saveCategory = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(categorySchema)
  .handler(async ({ data }) => {
    const nama = clean(data.nama);
    if (!nama) return fail("Nama kategori wajib diisi.");
    try {
      await withTransaction(async (tx) => {
        if (data.id == null) {
          const max = await tx<{ sort_order: number }>`select coalesce(max(sort_order), 0) as sort_order from categories`;
          await tx`insert into categories (nama, avg_hm_hari, sort_order) values (${nama}, ${data.avgHmHari}, ${Number(max[0]?.sort_order ?? 0) + 1})`;
          return;
        }
        const old = await tx<{ nama: string }>`select nama from categories where id = ${data.id}`;
        if (!old.length) throw Object.assign(new Error("Kategori tidak ditemukan."), { code: "APP404" });
        await tx`update categories set nama = ${nama}, avg_hm_hari = ${data.avgHmHari} where id = ${data.id}`;
        if (old[0].nama !== nama) await tx`update units set kategori = ${nama} where kategori = ${old[0].nama}`;
      });
      return { ok: true as const };
    } catch (err) {
      if (typeof err === "object" && err && (err as { code?: string }).code === "APP404") return fail("Kategori tidak ditemukan.");
      return fail(dbMessage(err));
    }
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(idSchema)
  .handler(async ({ data }) => {
    const sql = await getSql();
    const rows = await sql<{ nama: string }>`select nama from categories where id = ${data.id}`;
    if (!rows.length) return fail("Kategori tidak ditemukan.");
    const used = await sql<{ n: number }>`select count(*)::int as n from units where kategori = ${rows[0].nama}`;
    if (Number(used[0]?.n ?? 0) > 0) {
      return fail("Kategori masih dipakai unit. Pindahkan unitnya dulu, atau ubah angkanya saja.");
    }
    await sql`delete from categories where id = ${data.id}`;
    return { ok: true as const };
  });

export const deleteUnit = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(cnSchema)
  .handler(async ({ data }) => {
    const sql = await getSql();
    const used = await sql<{ n: number }>`select count(*)::int as n from events where cn_unit = ${data.cn}`;
    if (Number(used[0]?.n ?? 0) > 0) {
      return fail("Unit ini punya catatan. Ubah status jadi Nonaktif, jangan dihapus.");
    }
    try {
      await sql`delete from units where cn_unit = ${data.cn}`;
      return { ok: true as const };
    } catch (err) {
      return fail(dbMessage(err));
    }
  });

/** Thrown inside a transaction to roll back with a user-facing message. */
class Reject extends Error {}

async function unitEventsTx(tx: Sql, cn: string): Promise<EventRec[]> {
  const rows = await tx<EventRow>`select id, jenis, cn_unit, tanggal, hm, komponen, problem from events where cn_unit = ${cn} order by id`;
  return rows.map(mapEvent);
}

export const saveInput = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(inputSchema)
  .handler(async ({ data }) => {
    const today = todayInWita();
    const badDate = dateIssue(data.tanggal, today);
    if (badDate) return fail(badDate);
    const hm = data.hm;
    if (data.jenis === "UPDATE HM" && hm == null) return fail("Catatan angka HM wajib diisi.");
    const cn = clean(data.cn);
    try {
      await withTransaction(async (tx) => {
        await lockEvents(tx);
        const unit = await tx<{ status: string }>`select status from units where cn_unit = ${cn}`;
        if (!unit.length) throw new Reject("Unit belum ada di data master. Tambahkan dulu di Data master.");
        if (unit[0].status !== "Aktif") throw new Reject("Unit ini nonaktif.");
        const unitEvents = await unitEventsTx(tx, cn);
        if (hm != null) {
          const issue = hmIssues(unitEvents, data.tanggal, hm);
          if (issue) throw new Reject(issue);
        }
        if (data.jenis === "UPDATE HM") {
          if (unitEvents.some((e) => e.jenis === "UPDATE HM" && e.tanggal === data.tanggal)) {
            throw new Reject("Angka HM untuk unit dan tanggal ini sudah dicatat.");
          }
          await tx`insert into events (jenis, cn_unit, tanggal, hm, komponen, problem)
            values ('UPDATE HM', ${cn}, ${data.tanggal}, ${hm}, null, null)`;
          return;
        }
        const lines = data.lines.map((l) => ({ komponen: clean(l.komponen), problem: clean(l.problem) }));
        if (!lines.length) throw new Reject("Isi minimal satu komponen.");
        const components = await tx<{ nama: string; status: string }>`select nama, status from components`;
        const problems = await tx<{ nama: string }>`select nama from problems`;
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
          await tx`insert into events (jenis, cn_unit, tanggal, hm, komponen, problem)
            values ('GANTI KOMPONEN', ${cn}, ${data.tanggal}, ${hm}, ${line.komponen}, ${line.problem})`;
        }
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

export const updateEvent = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(eventEditSchema)
  .handler(async ({ data }) => {
    const today = todayInWita();
    const badDate = dateIssue(data.tanggal, today);
    if (badDate) return fail(badDate);
    const hm = data.hm;
    try {
      await withTransaction(async (tx) => {
        await lockEvents(tx);
        const found = await tx<EventRow>`select id, jenis, cn_unit, tanggal, hm, komponen, problem from events where id = ${data.id}`;
        if (!found.length) throw new Reject("Baris tidak ditemukan.");
        const current = mapEvent(found[0]);
        if (current.jenis === "UPDATE HM" && hm == null) throw new Reject("Catatan angka HM wajib diisi.");
        const unitEvents = await unitEventsTx(tx, current.cn);
        if (hm != null) {
          const issue = hmIssues(unitEvents, data.tanggal, hm, [data.id]);
          if (issue) throw new Reject(issue);
        }
        if (current.jenis === "UPDATE HM") {
          if (unitEvents.some((e) => e.id !== data.id && e.jenis === "UPDATE HM" && e.tanggal === data.tanggal)) {
            throw new Reject("Angka HM untuk unit dan tanggal ini sudah dicatat.");
          }
          await tx`update events set tanggal = ${data.tanggal}, hm = ${hm} where id = ${data.id}`;
          return;
        }
        const komponen = clean(data.komponen ?? "");
        const problem = clean(data.problem ?? "");
        const comp = await tx`select 1 from components where nama = ${komponen}`;
        if (!comp.length) throw new Reject("Komponen belum ada di data master.");
        const prob = await tx`select 1 from problems where nama = ${problem}`;
        if (!prob.length) throw new Reject("Kerusakan belum ada di data master.");
        if (unitEvents.some((e) => e.id !== data.id && e.jenis === "GANTI KOMPONEN" && e.tanggal === data.tanggal && e.komponen === komponen)) {
          throw new Reject("Komponen itu sudah dicatat di tanggal yang sama.");
        }
        await tx`update events set tanggal = ${data.tanggal}, hm = ${hm}, komponen = ${komponen}, problem = ${problem} where id = ${data.id}`;
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
      return fail(dbMessage(err));
    }
  });

export const deleteEvent = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(idSchema)
  .handler(async ({ data }) => {
    const sql = await getSql();
    try {
      await sql`delete from events where id = ${data.id}`;
      return { ok: true as const };
    } catch (err) {
      return fail(dbMessage(err));
    }
  });

/**
 * Excel import, all-or-nothing: if ANY row is rejected nothing is saved and the
 * reasons come back; rows already in the database are skipped; the insert runs
 * in one transaction, so a database error also leaves nothing behind.
 */
export async function runImport(rows: ImportRow[]) {
  return runImportWith(withTransaction, rows, todayInWita());
}

export const importEvents = createServerFn({ method: "POST" })
  .middleware([adminAuth])
  .validator(importSchema)
  .handler(async ({ data }) => runImport(data.rows));

/** Public: what the sign-in page may offer. Reveals no emails. */
export const getSignUpStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { signUpStatus } = await import("@/lib/access.server");
  return signUpStatus();
});

/** Public: the caller's role. Guests get { role: "guest" }; never throws. */
export const getRole = createServerFn({ method: "GET" })
  .middleware([viewerAuth])
  .handler(async ({ context }): Promise<{ role: "admin" | "guest"; signedIn: boolean }> => {
    if (!context.viewerId) return { role: "guest", signedIn: false };
    const { isMember } = await import("@/lib/access.server");
    return { role: (await isMember(context.viewerId)) ? "admin" : "guest", signedIn: true };
  });
