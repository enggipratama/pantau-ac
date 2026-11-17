/**
 * Multi-site migration rehearsal on a REAL Postgres (never production).
 *
 *   MIGRATION_CHECK_URL=postgresql://user@127.0.0.1:5432/postgres \
 *   MIGRATION_CHECK_DATA=/path/snapshot.json \
 *   node --import ./scripts/ts-alias.mjs --experimental-strip-types scripts/multisite-migration-check.ts
 *
 * Creates a throwaway database `pac_ms_check`, applies 0001..0006, replaces the
 * seed with the read-only data export (units/components/problems/categories/
 * events), adds one owner account, then:
 *   1. 0007 in one transaction -> row counts, site_id, super admin, KPIs;
 *   2. contract 0008 -> KPIs again;
 *   3. on a fresh copy: 0007 then rollback/0007_down -> counts and old keys.
 * Refuses to run against anything that looks like Neon.
 */
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { buildReport, type CategoryRec, type ComponentRec, type EventRec, type UnitRec } from "@/lib/engine";
import { readMasters } from "@/lib/import-run";
import type { Sql } from "@/lib/db";

const base = process.env.MIGRATION_CHECK_URL ?? "";
const dataFile = process.env.MIGRATION_CHECK_DATA ?? "";
if (!base || !dataFile) throw new Error("set MIGRATION_CHECK_URL and MIGRATION_CHECK_DATA");
if (/neon\.tech|vercel|amazonaws/i.test(base)) throw new Error("refusing: this rehearsal must not touch a hosted database");

pg.types.setTypeParser(20, Number);
pg.types.setTypeParser(1082, (v: string) => v);

type Export = {
  units: UnitRec[];
  components: ComponentRec[];
  problems: Array<{ id: number; nama: string }>;
  categories: CategoryRec[];
  events: EventRec[];
  kpi: { today: string };
};
const data = JSON.parse(readFileSync(dataFile, "utf8")) as Export;
const TODAY = data.kpi.today;
const dir = new URL("../migrations/", import.meta.url);
const file = (name: string) => readFileSync(new URL(name, dir), "utf8");
const TABLES = ["units", "components", "problems", "categories", "events"] as const;

const kpis = (m: { units: UnitRec[]; components: ComponentRec[]; categories: CategoryRec[]; events: EventRec[] }) => {
  const k = buildReport({ today: TODAY, ...m }).kpis;
  return { aman: k.aman, prepare: k.prepare, urgent: k.urgent, overdue: k.overdue, jatuhTempoSebulan: k.urgent + k.overdue };
};

function asSql(client: pg.Client): Sql {
  const run = async (text: string, params: unknown[] = []) => (await client.query(text, params)).rows;
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0];
    for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1]}`;
    return run(text, values);
  }) as unknown as Sql;
  sql.query = run as Sql["query"];
  return sql;
}

async function freshDb(name: string) {
  const admin = new pg.Client({ connectionString: base });
  await admin.connect();
  await admin.query(`drop database if exists ${name}`);
  await admin.query(`create database ${name}`);
  await admin.end();
  const url = new URL(base);
  url.pathname = `/${name}`;
  const c = new pg.Client({ connectionString: url.toString() });
  await c.connect();
  return c;
}

async function load(c: pg.Client) {
  // Same bookkeeping as scripts/migrate.mjs.
  await c.query("create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())");
  for (const f of readdirSync(dir).filter((f) => /^000[1-6]_.*\.sql$/.test(f)).sort()) {
    await c.query(file(f));
    await c.query("insert into _migrations (name) values ($1)", [f]);
  }
  await c.query("begin");
  await c.query("delete from events; delete from units; delete from components; delete from problems; delete from categories");
  for (const u of data.units)
    await c.query("insert into units (cn_unit, eq_model, eq_type, kategori, site, section, status, avg_override) values ($1,$2,$3,$4,$5,$6,$7,$8)", [u.cn, u.model, u.eqType, u.kategori, u.site, u.section, u.status, u.avgOverride]);
  for (const x of data.components) await c.query("insert into components (id, nama, spo_hm, brand, status) values ($1,$2,$3,$4,$5)", [x.id, x.nama, x.spoHm, x.brand, x.status]);
  for (const x of data.problems) await c.query("insert into problems (id, nama) values ($1,$2)", [x.id, x.nama]);
  for (const x of data.categories) await c.query("insert into categories (id, nama, avg_hm_hari, sort_order) values ($1,$2,$3,$4)", [x.id, x.nama, x.avgHmHari, x.sort]);
  for (const e of data.events)
    await c.query("insert into events (id, jenis, cn_unit, tanggal, hm, komponen, problem) values ($1,$2,$3,$4,$5,$6,$7)", [e.id, e.jenis, e.cn, e.tanggal, e.hm, e.komponen, e.problem]);
  for (const t of ["components", "problems", "categories", "events"]) await c.query(`select setval(pg_get_serial_sequence('${t}', 'id'), (select max(id) from ${t}))`);
  // The existing owner (email+password) and one later OAuth-only user.
  await c.query(`insert into "user" (id, name, email, "emailVerified") values ('owner', 'Owner', 'owner@example.test', true), ('other', 'Other', 'other@example.test', true)`);
  await c.query(`insert into "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt") values ('a1', 'owner', 'credential', 'owner', 'x', now(), now()), ('a2', 'other', 'grok', 'other', null, now(), now())`);
  await c.query("insert into app_settings (key, value) values ('logo', 'data:image/png;base64,iVBORw0KGgo=') on conflict (key) do update set value = excluded.value");
  await c.query("commit");
}

async function counts(c: pg.Client) {
  const out: Record<string, number> = {};
  for (const t of TABLES) out[t] = Number((await c.query(`select count(*) as n from ${t}`)).rows[0].n);
  return out;
}
const ok = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`  ok  ${msg}`);
};

const expected = kpis(data);
console.log(`export: ${JSON.stringify(Object.fromEntries(TABLES.map((t) => [t, data[t].length])))}  today=${TODAY}`);
console.log(`KPI from export (before): ${JSON.stringify(expected)}`);

// 1. forward
const c = await freshDb("pac_ms_check");
await load(c);
const before = await counts(c);
console.log(`rows before 0007: ${JSON.stringify(before)}`);
const t0 = Date.now();
await c.query("begin");
await c.query(file("0007_multisite.sql"));
await c.query("insert into _migrations (name) values ('0007_multisite.sql')");
await c.query("commit");
console.log(`0007 applied in ${Date.now() - t0} ms`);
ok(JSON.stringify(await counts(c)) === JSON.stringify(before), "row counts unchanged by 0007");
const sites = (await c.query("select id, kode, nama from sites")).rows;
ok(sites.length === 1 && sites[0].kode === "maco" && sites[0].nama === "SIS Maco", "exactly one site: maco / SIS Maco");
for (const t of TABLES) ok(Number((await c.query(`select count(*) as n from ${t} where site_id is distinct from $1`, [sites[0].id])).rows[0].n) === 0, `${t}: every row in SIS Maco`);
const supers = (await c.query(`select id from "user" where global_role = 'superadmin'`)).rows.map((r) => r.id);
ok(JSON.stringify(supers) === '["owner"]', "only the first email+password account became super admin");
ok(Number((await c.query("select count(*) as n from user_sites")).rows[0].n) === 0, "no site grants created implicitly");
ok(Number((await c.query("select count(*) as n from app_assets where kind = 'logo'")).rows[0].n) === 1, "old data-URL logo copied to app_assets");
const sql = asSql(c);
const after = kpis(await readMasters(sql, sites[0].id));
console.log(`KPI after 0007 (readMasters per site): ${JSON.stringify(after)}`);
ok(JSON.stringify(after) === JSON.stringify(expected), "KPIs identical before/after 0007");
// The old deployment keeps inserting without site_id during the build.
await c.query("begin");
await c.query(`insert into events (jenis, cn_unit, tanggal, hm) values ('UPDATE HM', $1, $2, 1)`, [data.units[0].cn, "2000-01-01"]);
ok(true, "old code path (insert without site_id) still works via the temporary default");
await c.query("rollback");

// A second site with the same CN and master names must not move SIS Maco's numbers.
await c.query("begin");
const b = (await c.query("insert into sites (kode, nama) values ('uji-b', 'Uji B') returning id")).rows[0].id;
await c.query("insert into categories (site_id, nama, avg_hm_hari, sort_order) select $1, nama, avg_hm_hari, sort_order from categories where site_id = $2", [b, sites[0].id]);
await c.query("insert into components (site_id, nama, spo_hm, brand, status) select $1, nama, spo_hm, brand, status from components where site_id = $2", [b, sites[0].id]);
await c.query("insert into units (site_id, cn_unit, kategori, status) values ($1, $2, $3, 'Aktif')", [b, data.units[0].cn, data.units[0].kategori]);
await c.query("insert into events (site_id, jenis, cn_unit, tanggal, hm) values ($1, 'UPDATE HM', $2, $3, 5)", [b, data.units[0].cn, TODAY]);
ok(JSON.stringify(kpis(await readMasters(sql, sites[0].id))) === JSON.stringify(expected), "site B with the same CN leaves SIS Maco KPIs unchanged");
ok((await readMasters(sql, b)).units.length === 1, "site B reads only its own unit");
await c.query("rollback");

await c.query("begin");
await c.query(file("contract/0008_multisite_contract.sql"));
await c.query("commit");
ok(JSON.stringify(await counts(c)) === JSON.stringify(before), "row counts unchanged by 0008");
ok(JSON.stringify(kpis(await readMasters(sql, sites[0].id))) === JSON.stringify(expected), "KPIs identical after 0008");
ok((await c.query("select 1 from information_schema.columns where table_name = 'units' and column_name = 'site'")).rowCount === 0, "units.site dropped by 0008");
await c.end();

// 2. rollback rehearsal
const r = await freshDb("pac_ms_check_rb");
await load(r);
await r.query("begin");
await r.query(file("0007_multisite.sql"));
await r.query("insert into _migrations (name) values ('0007_multisite.sql')");
await r.query("commit");
await r.query("begin");
await r.query(file("rollback/0007_down.sql"));
await r.query("commit");
ok(JSON.stringify(await counts(r)) === JSON.stringify(before), "rollback 0007_down keeps every row");
ok((await r.query("select 1 from information_schema.tables where table_name = 'sites'")).rowCount === 0, "rollback removes sites");
ok((await r.query("select 1 from pg_constraint where conname = 'events_cn_unit_fkey'")).rowCount === 1, "rollback restores the old event FK");
ok((await r.query("select 1 from _migrations where name = '0007_multisite.sql'")).rowCount === 0, "rollback un-records 0007 so the next deploy re-applies it");
await r.end();

const admin = new pg.Client({ connectionString: base });
await admin.connect();
await admin.query("drop database pac_ms_check");
await admin.query("drop database pac_ms_check_rb");
await admin.end();
console.log("migration rehearsal: PASS");
