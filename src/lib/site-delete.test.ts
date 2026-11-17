/**
 * Hapus site on a throwaway PGLite database (all migrations + seed): deleting
 * site B removes only B's rows, keeps the audit history, and leaves SIS Maco
 * (and its KPIs) exactly as before. The 403 / HTTP side is e2e/roles.e2e.mjs.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "@/lib/db";
import { buildReport } from "@/lib/engine";
import { readMasters } from "@/lib/import-run";
import { purgeSite, unknownSiteTables, SITE_DATA_TABLES } from "@/lib/site-delete";
import { deleteSiteIssue } from "@/lib/site-rules";
import { pendingMigrations } from "../../scripts/migration-plan.mjs";

/** The live baseline date (KPIs 214/49/47/8, 55 due within a month). */
const TODAY = "2026-11-17";
const MACO = 1;

describe("deleteSiteIssue", () => {
  it("needs the exact code, and never the last site", () => {
    assert.equal(deleteSiteIssue({ kode: "uji-b" }, "uji-b", 2), null);
    for (const wrong of ["", "UJI-B", " uji-b", "uji-b ", "uji", "maco"]) assert.match(String(deleteSiteIssue({ kode: "uji-b" }, wrong, 2)), /tidak cocok/, JSON.stringify(wrong));
    assert.match(String(deleteSiteIssue({ kode: "maco" }, "maco", 1)), /terakhir/);
    assert.match(String(deleteSiteIssue(null, "x", 3)), /tidak ditemukan/);
  });
});

describe("purgeSite on PGLite", () => {
  let dir = "";
  let pg: PGlite;
  let sql: Sql;
  let B = 0;
  const wrap = (run: (text: string, params: unknown[]) => Promise<unknown[]>): Sql => {
    const s = ((strings: TemplateStringsArray, ...values: unknown[]) => {
      let text = strings[0];
      for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1]}`;
      return run(text, values);
    }) as unknown as Sql;
    s.query = ((text: string, params: unknown[] = []) => run(text, params)) as Sql["query"];
    return s;
  };
  const kpis = async () => buildReport({ today: TODAY, ...(await readMasters(sql, MACO)) }).kpis;
  const macoRows = async () => {
    const out: Record<string, string> = {};
    for (const t of SITE_DATA_TABLES) out[t] = JSON.stringify((await pg.query(`select * from ${t} where site_id = ${MACO} order by 1, 2`)).rows);
    return out;
  };

  before(async () => {
    dir = mkdtempSync(join(tmpdir(), "pac-site-delete-"));
    pg = new PGlite(dir, { parsers: { 1082: (v: string) => v, 20: Number } });
    await pg.waitReady;
    const migDir = new URL("../../migrations/", import.meta.url);
    const files = readdirSync(migDir).filter((f) => f.endsWith(".sql"));
    for (const { name } of pendingMigrations(files, [])) await pg.exec(readFileSync(new URL(name, migDir), "utf8"));
    sql = wrap(async (text, params) => (await pg.query(text, params)).rows);
    B = Number((await pg.query<{ id: number }>("insert into sites (kode, nama) values ('uji-b', 'Uji B') returning id")).rows[0].id);
    // Same CN and master names as SIS Maco (keys are per site), plus events.
    await pg.query(`insert into units (site_id, cn_unit, kategori, status) values (${B}, 'DT030-0191', 'DUMP TRUCK', 'Aktif'), (${B}, 'B-0001', 'DUMP TRUCK', 'Aktif')`);
    await pg.query(`insert into components (site_id, nama, spo_hm) select ${B}, nama, spo_hm from components where site_id = ${MACO}`);
    await pg.query(`insert into problems (site_id, nama) select ${B}, nama from problems where site_id = ${MACO}`);
    await pg.query(`insert into categories (site_id, nama, avg_hm_hari, sort_order) select ${B}, nama, avg_hm_hari, sort_order from categories where site_id = ${MACO}`);
    await pg.query(`insert into events (site_id, jenis, cn_unit, tanggal, hm) values (${B}, 'UPDATE HM', 'DT030-0191', '2026-11-01', 100), (${B}, 'UPDATE HM', 'B-0001', '2026-11-02', 50)`);
    const comp = (await pg.query<{ nama: string }>(`select nama from components where site_id = ${B} order by nama limit 1`)).rows[0].nama;
    const prob = (await pg.query<{ nama: string }>(`select nama from problems where site_id = ${B} order by nama limit 1`)).rows[0].nama;
    await pg.query(`insert into events (site_id, jenis, cn_unit, tanggal, hm, komponen, problem) values (${B}, 'GANTI KOMPONEN', 'B-0001', '2026-11-03', 60, $1, $2)`, [comp, prob]);
    await pg.query(`insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") values ('u-b', 'Admin B', 'b@example.test', true, now(), now())`);
    await pg.query(`insert into user_sites (user_id, site_id, role) values ('u-b', ${B}, 'admin'), ('u-b', ${MACO}, 'viewer')`);
    await pg.query(`insert into audit_log (user_id, site_id, aksi, entitas, ringkasan) values ('u-b', ${B}, 'catat', 'event', 'riwayat lama B')`);
  });
  after(async () => {
    await pg?.close();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("SIS Maco baseline KPIs are 214/49/47/8 and 55 jatuh tempo sebulan (urgent + overdue)", async () => {
    const k = await kpis();
    assert.deepEqual([k.aman, k.prepare, k.urgent, k.overdue, k.urgent + k.overdue], [214, 49, 47, 8, 55]);
  });

  it("every table with site_id is known", async () => {
    assert.deepEqual(await unknownSiteTables(sql), []);
  });

  it("deleting site B removes only B's data; SIS Maco and audit history stay", async () => {
    const beforeKpis = JSON.stringify(await kpis());
    const beforeMaco = await macoRows();
    const counts = await pg.transaction(async (tx) => purgeSite(wrap(async (text, params) => (await tx.query(text, params)).rows), B));
    assert.deepEqual(counts, { events: 3, units: 2, components: Number(counts.components), problems: Number(counts.problems), categories: Number(counts.categories), user_sites: 1 });
    assert.ok(counts.components > 0 && counts.problems > 0 && counts.categories > 0);
    for (const t of [...SITE_DATA_TABLES, "user_sites"]) {
      const n = Number((await pg.query<{ n: number }>(`select count(*)::int as n from ${t} where site_id = ${B}`)).rows[0].n);
      assert.equal(n, 0, t);
    }
    assert.equal((await pg.query(`select 1 from sites where id = ${B}`)).rows.length, 0);
    assert.deepEqual(await macoRows(), beforeMaco);
    assert.equal(JSON.stringify(await kpis()), beforeKpis);
    const k = await kpis();
    assert.deepEqual([k.aman, k.prepare, k.urgent, k.overdue, k.urgent + k.overdue], [214, 49, 47, 8, 55]);
    // The user keeps their SIS Maco access; the old audit row survives with site_id NULL.
    assert.equal((await pg.query(`select 1 from user_sites where user_id = 'u-b' and site_id = ${MACO}`)).rows.length, 1);
    const hist = (await pg.query<{ site_id: number | null }>("select site_id from audit_log where ringkasan = 'riwayat lama B'")).rows;
    assert.deepEqual(hist, [{ site_id: null }]);
  });

  it("a failure halfway rolls the whole delete back", async () => {
    const C = Number((await pg.query<{ id: number }>("insert into sites (kode, nama) values ('uji-c', 'Uji C') returning id")).rows[0].id);
    await pg.query(`insert into units (site_id, cn_unit) values (${C}, 'C-1')`);
    await assert.rejects(
      pg.transaction(async (tx) => {
        await purgeSite(wrap(async (text, params) => (await tx.query(text, params)).rows), C);
        throw new Error("boom");
      }),
      /boom/,
    );
    assert.equal((await pg.query(`select 1 from units where site_id = ${C}`)).rows.length, 1);
    assert.equal((await pg.query(`select 1 from sites where id = ${C}`)).rows.length, 1);
  });
});
