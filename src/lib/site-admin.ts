/**
 * Purge one site's data (Hapus site). Runs INSIDE the caller's transaction.
 * FK-safe order: events (→ units, components, problems) first, then the
 * masters, then access rows, then the site. audit_log is kept (its site_id
 * becomes NULL through `on delete set null`).
 */
import type { Sql } from "@/lib/db";

/** Per-site data tables, child before parent. */
export const SITE_DATA_TABLES = ["employee_biodata", "post_service_reviews", "pica_cases", "ps_service_plans", "event_mechanic_reviews", "event_mechanics", "events", "units", "components", "problems", "work_categories", "categories", "backlog_receipts", "backlog_updates", "part_backlogs", "employee_sites"] as const;
/** Tables with site_id that are handled separately (access) or kept on purpose (history). */
const HANDLED_ELSEWHERE = new Set(["user_sites", "audit_log", "chat_rooms", "chat_presence"]);

export type SiteDeleteCounts = Record<(typeof SITE_DATA_TABLES)[number] | "user_sites", number>;

/** Any table with a site_id column this code does not know about → refuse (fail closed). */
export async function unknownSiteTables(tx: Sql): Promise<string[]> {
  const rows = await tx<{ table_name: string }>`
    select table_name from information_schema.columns
    where column_name = 'site_id' and table_schema = current_schema()`;
  const known = new Set<string>([...SITE_DATA_TABLES, ...HANDLED_ELSEWHERE]);
  return rows.map((r) => r.table_name).filter((t) => !known.has(t));
}

export async function purgeSite(tx: Sql, siteId: number): Promise<SiteDeleteCounts> {
  // Backlog may reference an actual replacement event; delete backlog children first.
  const receipts = await tx<{ id: number }>`delete from backlog_receipts where site_id = ${siteId} returning id`;
  const updates = await tx<{ id: number }>`delete from backlog_updates where site_id = ${siteId} returning id`;
  const backlogs = await tx<{ id: number }>`delete from part_backlogs where site_id = ${siteId} returning id`;
  const postExists = await tx<{name:string|null}>`select to_regclass('public.post_service_reviews')::text as name`;
  const post = postExists[0]?.name ? await tx<{id:number}>`delete from post_service_reviews where site_id = ${siteId} returning id` : [];
  const picaExists = await tx<{name:string|null}>`select to_regclass('public.pica_cases')::text as name`;
  const pica = picaExists[0]?.name ? await tx<{id:number}>`delete from pica_cases where site_id = ${siteId} returning id` : [];
  const planningExists = await tx<{name:string|null}>`select to_regclass('public.ps_service_plans')::text as name`;
  const planning = planningExists[0]?.name ? await tx<{id:number}>`delete from ps_service_plans where site_id = ${siteId} returning id` : [];
  const mechanicReviews = await tx<{ id: number }>`delete from event_mechanic_reviews where site_id = ${siteId} returning id`;
  const eventMechanics = await tx<{ event_id: number }>`delete from event_mechanics where site_id = ${siteId} returning event_id`;
  const events = await tx<{ id: number }>`delete from events where site_id = ${siteId} returning id`;
  const units = await tx<{ cn_unit: string }>`delete from units where site_id = ${siteId} returning cn_unit`;
  const components = await tx<{ id: number }>`delete from components where site_id = ${siteId} returning id`;
  const problems = await tx<{ id: number }>`delete from problems where site_id = ${siteId} returning id`;
  const workExists=await tx<{name:string|null}>`select to_regclass('public.work_categories')::text as name`;
  const work=workExists[0]?.name?await tx<{code:string}>`delete from work_categories where site_id=${siteId} returning code`:[];
  const categories = await tx<{ id: number }>`delete from categories where site_id = ${siteId} returning id`;
  const biodataExists = await tx<{name:string|null}>`select to_regclass('public.employee_biodata')::text as name`;
  const biodata = biodataExists[0]?.name ? await tx<{employee_id:number}>`delete from employee_biodata where site_id = ${siteId} returning employee_id` : [];
  const employeeSites = await tx<{ employee_id: number }>`delete from employee_sites where site_id = ${siteId} returning employee_id`;
  const access = await tx<{ user_id: string }>`delete from user_sites where site_id = ${siteId} returning user_id`;
  await tx`delete from sites where id = ${siteId}`;
  return {
    employee_biodata: biodata.length,
    post_service_reviews: post.length,
    pica_cases: pica.length,
    ps_service_plans: planning.length,
    event_mechanic_reviews: mechanicReviews.length,
    event_mechanics: eventMechanics.length,
    events: events.length,
    units: units.length,
    components: components.length,
    problems: problems.length,
    work_categories:work.length,
    categories: categories.length,
    user_sites: access.length,
    backlog_receipts: receipts.length,
    backlog_updates: updates.length,
    part_backlogs: backlogs.length,
    employee_sites: employeeSites.length,
  };
}

export type SiteFields = { kode: string; nama: string; lokasi: string; aktif: boolean };

/**
 * Update a site, including its kode even when it has data: every data row
 * points at sites.id, never at the kode, so a rename moves nothing. (Only
 * audit_log.entitas_id keeps the OLD kode on purpose: it is history.)
 * Returns the row before the change, or a rejection message.
 */
export async function updateSiteRow(tx: Sql, id: number, next: SiteFields): Promise<{ ok: true; before: SiteFields } | { ok: false; message: string }> {
  const rows = await tx<SiteFields>`select kode, nama, lokasi, aktif from sites where id = ${id} for update`;
  if (!rows.length) return { ok: false, message: "Site tidak ditemukan." };
  const before = { kode: rows[0].kode, nama: rows[0].nama, lokasi: rows[0].lokasi, aktif: Boolean(rows[0].aktif) };
  if (before.kode !== next.kode) {
    const taken = await tx<{ nama: string }>`select nama from sites where kode = ${next.kode} and id <> ${id}`;
    if (taken.length) return { ok: false, message: `Kode site "${next.kode}" sudah dipakai ${taken[0].nama}.` };
  }
  await tx`update sites set kode = ${next.kode}, nama = ${next.nama}, lokasi = ${next.lokasi}, aktif = ${next.aktif} where id = ${id}`;
  return { ok: true, before };
}
