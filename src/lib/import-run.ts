/**
 * Database reads and the all-or-nothing import, shared by the server functions
 * (src/lib/api.ts) and the tests. No TanStack imports so node can test it.
 */
import type { Sql } from "@/lib/db";
import type { CategoryRec, ComponentRec, EventRec, ProblemRec, UnitRec } from "@/lib/engine";
import { dbMessage, planImport } from "@/lib/import-plan";
import type { ImportRow } from "@/lib/schemas";

export type WithTx = <T>(fn: (tx: Sql) => Promise<T>) => Promise<T>;

type UnitRow = {
  cn_unit: string;
  eq_model: string;
  eq_type: string;
  kategori: string;
  site: string;
  section: string;
  status: string;
  avg_override: number | null;
};

type ComponentRow = {
  id: number;
  nama: string;
  spo_hm: number;
  brand: string;
  status: string;
};

type ProblemRow = { id: number; nama: string };

type CategoryRow = {
  id: number;
  nama: string;
  avg_hm_hari: number;
  sort_order: number;
};

export type EventRow = {
  id: number;
  jenis: "GANTI KOMPONEN" | "UPDATE HM";
  cn_unit: string;
  tanggal: string;
  hm: number;
  komponen: string | null;
  problem: string | null;
  mechanic_name?: string | null;
};

export function mapUnit(r: UnitRow): UnitRec {
  return {
    cn: r.cn_unit,
    model: r.eq_model,
    eqType: r.eq_type,
    kategori: r.kategori,
    site: r.site,
    section: r.section,
    status: r.status,
    avgOverride: r.avg_override == null ? null : Number(r.avg_override),
  };
}

export function mapComponent(r: ComponentRow): ComponentRec {
  return {
    id: Number(r.id),
    nama: r.nama,
    spoHm: Number(r.spo_hm),
    brand: r.brand,
    status: r.status,
  };
}

export function mapEvent(r: EventRow): EventRec {
  return {
    id: Number(r.id),
    jenis: r.jenis,
    cn: r.cn_unit,
    tanggal: String(r.tanggal).slice(0, 10),
    hm: r.hm == null ? null : Number(r.hm),
    komponen: r.komponen,
    problem: r.problem,
    mechanicName: r.mechanic_name ?? null,
  };
}

/** Masters + events of ONE site. `site` on each unit is the site's name. */
export async function readMasters(sql: Sql, siteId: number) {
  const [units, components, problems, categories, events] = await Promise.all([
    sql<UnitRow>`select u.cn_unit, u.eq_model, u.eq_type, u.kategori, s.nama as site, u.section, u.status, u.avg_override
      from units u join sites s on s.id = u.site_id where u.site_id = ${siteId} order by u.cn_unit`,
    sql<ComponentRow>`select id, nama, spo_hm, brand, status from components where site_id = ${siteId} order by nama`,
    sql<ProblemRow>`select id, nama from problems where site_id = ${siteId} order by nama`,
    sql<CategoryRow>`select id, nama, avg_hm_hari, sort_order from categories where site_id = ${siteId} order by sort_order, nama`,
    sql<EventRow>`select id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name from events where site_id = ${siteId} order by id`,
  ]);
  return {
    units: units.map(mapUnit),
    components: components.map(mapComponent),
    problems: problems.map((p) => ({ id: Number(p.id), nama: p.nama }) satisfies ProblemRec),
    categories: categories.map(
      (c) =>
        ({
          id: Number(c.id),
          nama: c.nama,
          avgHmHari: Number(c.avg_hm_hari),
          sort: Number(c.sort_order),
        }) satisfies CategoryRec,
    ),
    events: events.map(mapEvent),
  };
}

/** Serialize writers to ONE site's events so two saves can't both pass the HM checks. Other sites are not blocked. */
export async function lockEvents(tx: Sql, siteId: number): Promise<void> {
  await tx`select pg_advisory_xact_lock(4207311, ${siteId}::int)`;
}

export type ImportResult = {
  ok: boolean;
  message: string;
  added: number;
  skipped: number;
  rejected: number;
  /** Every rejected row ("Baris 12 (CN): alasan."), capped at 200 for the summary banner. */
  errors?: string[];
};

/**
 * Import rows in ONE transaction. Any rejected row, or any database error part
 * way through, leaves the events table exactly as it was.
 */
export async function runImportWith(withTx: WithTx, siteId: number, rows: ImportRow[], today: string, after?: (tx: Sql, added: number) => Promise<void>): Promise<ImportResult> {
  try {
    return await withTx(async (tx) => {
      await lockEvents(tx, siteId);
      const masters = await readMasters(tx, siteId);
      const plan = planImport(rows, masters, today);
      if (plan.errors.length) {
        const preview = plan.errors.slice(0, 5).join(" ");
        const more = plan.errors.length > 5 ? ` +${plan.errors.length - 5} masalah lain.` : "";
        return {
          ok: false,
          message: `Tidak ada yang diimpor: ${plan.errors.length} baris ditolak. Perbaiki lalu impor lagi. ${preview}${more}`,
          added: 0,
          skipped: plan.skipped,
          rejected: plan.errors.length,
          errors: plan.errors.slice(0, 200),
        };
      }
      for (let offset = 0; offset < plan.pending.length; offset += 80) {
        const chunk = plan.pending.slice(offset, offset + 80);
        const values: unknown[] = [];
        const tuples = chunk.map((row, index) => {
          const base = index * 8;
          values.push(siteId, row.jenis, row.cn, row.tanggal, row.hm, row.komponen, row.problem, row.mechanicName ?? null);
          return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},${base + 7},${base + 8})`;
        });
        await tx.query(`insert into events (site_id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name) values ${tuples.join(",")}`, values);
      }
      if (after) await after(tx, plan.pending.length);
      return {
        ok: true,
        message: `${plan.pending.length} baris masuk, ${plan.skipped} sudah ada dan dilewati.`,
        added: plan.pending.length,
        skipped: plan.skipped,
        rejected: 0,
      };
    });
  } catch (err) {
    return { ok: false, message: `Tidak ada yang diimpor. ${dbMessage(err)}`, added: 0, skipped: 0, rejected: rows.length };
  }
}
