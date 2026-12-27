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
import { purgeSite, unknownSiteTables, updateSiteRow, SITE_DATA_TABLES } from "@/lib/site-admin";
import { changeUserEmail, purgeUser } from "@/lib/user-admin";
import { deleteSiteIssue, deleteUserIssue } from "@/lib/site-rules";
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

describe("deleteUserIssue", () => {
  const t = { id: "u2", email: "Budi@Example.test" };
  it("never yourself, never the last super admin, email must match", () => {
    assert.equal(deleteUserIssue({ me: "u1", target: t, konfirmasiEmail: " budi@example.TEST ", activeSuperAdmins: ["u1"] }), null);
    assert.match(String(deleteUserIssue({ me: "u2", target: t, konfirmasiEmail: t.email, activeSuperAdmins: ["u1", "u2"] })), /akun sendiri/);
    assert.match(String(deleteUserIssue({ me: "u1", target: { id: "u1", email: "a@x.test" }, konfirmasiEmail: "a@x.test", activeSuperAdmins: ["u1"] })), /akun sendiri/);
    assert.match(String(deleteUserIssue({ me: "u9", target: t, konfirmasiEmail: t.email, activeSuperAdmins: ["u2"] })), /Super admin terakhir/);
    assert.equal(deleteUserIssue({ me: "u1", target: t, konfirmasiEmail: t.email, activeSuperAdmins: ["u1", "u2"] }), null);
    assert.match(String(deleteUserIssue({ me: "u1", target: t, konfirmasiEmail: "budi@example", activeSuperAdmins: ["u1"] })), /tidak cocok/);
    assert.match(String(deleteUserIssue({ me: "u1", target: null, konfirmasiEmail: "", activeSuperAdmins: ["u1"] })), /tidak ditemukan/);
  });
});

describe("purgeSite on PGLite", () => {
  let dir = "";
  let pg: PGlite;
  let sql: Sql;
  let B = 0;
  let chatRoomB = 0;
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
    const backlogId = Number((await pg.query<{id:number}>(`insert into part_backlogs
      (site_id,cn_unit,component_name,kind,qty_needed,completed_event_id,work_status)
      values (${B}, 'B-0001', $1, 'corrective', 2,
      (select id from events where site_id=${B} and cn_unit='B-0001' and jenis='GANTI KOMPONEN' limit 1), 'done')
      returning id`, [comp])).rows[0].id);
    await pg.query(`insert into backlog_updates(site_id,backlog_id,action) values (${B},${backlogId},'done')`);
    await pg.query(`insert into backlog_receipts(site_id,backlog_id,qty) values (${B},${backlogId},1)`);
    // Site-specific PS records reference existing HM events. The purge must remove B's
    // record before deleting its source event, and must preserve MACO's identical schema.
    for (const site of [B,MACO]) await pg.query(`insert into ps_service_plans(site_id,cn_unit,milestone_hm,kind,state,actual_date,actual_hm,source_event_id,verified_at)
      select site_id,cn_unit,250,'baseline','verified',tanggal,hm,id,now() from events where site_id=${site} and hm is not null limit 1`);


    for (const site of [B,MACO]) await pg.query(`insert into post_service_reviews(site_id,cn_unit,replacement_event_id,evidence)
      select site_id,cn_unit,1,'{}'::jsonb from units where site_id=${site} limit 1`);
    for (const site of [B,MACO]) await pg.query(`insert into pica_cases(site_id,cn_unit,anchor_date,evidence)
      select site_id,cn_unit,'2026-11-03','[{"id":1,"date":"2026-11-01"},{"id":2,"date":"2026-11-03"}]'::jsonb from units where site_id=${site} limit 1`);

    const emp=Number((await pg.query<{id:number}>(`insert into employees(nrp,full_name) values ('QA-BIODATA-PURGE','QA Biodata Purge') returning id`)).rows[0].id);
    for(const site of [B,MACO]){
      await pg.query(`insert into employee_sites(employee_id,site_id) values (${emp},${site})`);
      await pg.query(`insert into employee_biodata(employee_id,site_id,work_location) values (${emp},${site},'Lokasi QA')`);
    }
    await pg.query(`insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") values ('u-b', 'Admin B', 'b@example.test', true, now(), now())`);
    await pg.query(`insert into user_sites (user_id, site_id, role) values ('u-b', ${B}, 'admin'), ('u-b', ${MACO}, 'viewer')`);
    chatRoomB = Number((await pg.query<{ id: number }>(`insert into chat_rooms (room_type, site_id) values ('site', ${B}) returning id`)).rows[0].id);
    await pg.query(`insert into chat_messages (room_id, sender_id, body) values (${chatRoomB}, 'u-b', 'Pesan site B')`);
    await pg.query(`insert into chat_notifications (recipient_id, message_id, kind) select 'u-b', id, 'message' from chat_messages where room_id = ${chatRoomB}`);
    await pg.query(`insert into chat_presence (site_id, user_id, last_seen_at) values (${B}, 'u-b', now())`);
    await pg.query(`insert into audit_log (user_id, site_id, aksi, entitas, ringkasan) values ('u-b', ${B}, 'catat', 'event', 'riwayat lama B')`);
  });
  after(async () => {
    await pg?.close();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("SIS Maco baseline KPIs are 214/49/47/8 and 55 jatuh tempo sebulan (urgent + overdue)", async () => {
    const k = await kpis();
    assert.deepEqual([k.aman, k.prepare, k.urgent, k.cekHm, k.overdue, k.urgent + k.cekHm + k.overdue], [214, 49, 47, 5, 3, 55]);
  });

  it("every table with site_id is known", async () => {
    assert.deepEqual(await unknownSiteTables(sql), []);
  });

  const tx = <T,>(fn: (sql: Sql) => Promise<T>) => pg.transaction(async (t) => fn(wrap(async (text, params) => (await t.query(text, params)).rows)));

  it("renaming the kode of a site WITH data keeps every row and the KPIs", async () => {
    const count = async (site: number) => {
      const out: number[] = [];
      for (const t of SITE_DATA_TABLES) out.push(Number((await pg.query<{ n: number }>(`select count(*)::int as n from ${t} where site_id = ${site}`)).rows[0].n));
      return out;
    };
    const beforeKpis = JSON.stringify(await kpis());
    const macoCounts = await count(MACO);
    assert.ok(macoCounts[SITE_DATA_TABLES.indexOf("units")] > 0, "SIS Maco has units");
    const r = await tx((s) => updateSiteRow(s, MACO, { kode: "sis-maco", nama: "SIS Maco", lokasi: "", aktif: true }));
    assert.equal(r.ok, true);
    assert.deepEqual(r.ok && r.before.kode, "maco");
    assert.equal((await pg.query<{ kode: string }>(`select kode from sites where id = ${MACO}`)).rows[0].kode, "sis-maco");
    assert.deepEqual(await count(MACO), macoCounts);
    assert.equal(JSON.stringify(await kpis()), beforeKpis);
    // Same for site B, then both back.
    const bCounts = await count(B);
    assert.equal((await tx((s) => updateSiteRow(s, B, { kode: "uji-b2", nama: "Uji B", lokasi: "", aktif: true }))).ok, true);
    assert.deepEqual(await count(B), bCounts);
    assert.equal((await tx((s) => updateSiteRow(s, MACO, { kode: "maco", nama: "SIS Maco", lokasi: "", aktif: true }))).ok, true);
    assert.equal((await tx((s) => updateSiteRow(s, B, { kode: "uji-b", nama: "Uji B", lokasi: "", aktif: true }))).ok, true);
    assert.equal(JSON.stringify(await kpis()), beforeKpis);
  });

  it("a kode already used by another site is rejected with a clear message", async () => {
    const r = await tx((s) => updateSiteRow(s, B, { kode: "maco", nama: "Uji B", lokasi: "", aktif: true }));
    assert.equal(r.ok, false);
    assert.match(!r.ok ? r.message : "", /Kode site "maco" sudah dipakai SIS Maco/);
    assert.equal((await pg.query<{ kode: string }>(`select kode from sites where id = ${B}`)).rows[0].kode, "uji-b");
    // The unique constraint backs it up even without the check.
    await assert.rejects(pg.query(`update sites set kode = 'maco' where id = ${B}`), /duplicate key|unique/i);
  });

  it("changing a user's email: unique (case-insensitive), sessions + non-password links dropped, password kept", async () => {
    await pg.query(`insert into "user" (id, name, email, "emailVerified") values ('u-e', 'Eka', 'eka@example.test', true), ('u-f', 'Fani', 'fani@example.test', true)`);
    await pg.query(`insert into account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt") values
      ('a1', 'u-e', 'credential', 'u-e', 'hash', now(), now()), ('a2', 'gate-sub-1', 'grok-gate', 'u-e', null, now(), now())`);
    await pg.query(`insert into session (id, "expiresAt", token, "createdAt", "updatedAt", "userId") values ('s1', now() + interval '1 day', 'tok1', now(), now(), 'u-e')`);
    await pg.query(`insert into verification (id, identifier, value, "expiresAt") values ('v1', 'reset-password:x', 'u-e', now() + interval '1 hour')`);
    const dup = await tx((s) => changeUserEmail(s, "u-e", "FANI@example.test"));
    assert.equal(dup.ok, false);
    assert.match(!dup.ok ? dup.message : "", /sudah dipakai user lain/);
    const same = await tx((s) => changeUserEmail(s, "u-e", "EKA@example.test"));
    assert.equal(same.ok, false);
    const r = await tx((s) => changeUserEmail(s, "u-e", "Eka.Baru@Example.test"));
    assert.equal(r.ok, true);
    assert.deepEqual(r.ok && r.otherAccountsUnlinked, ["grok-gate"]);
    const u = (await pg.query<{ email: string; emailVerified: boolean }>(`select email, "emailVerified" from "user" where id = 'u-e'`)).rows[0];
    assert.deepEqual([u.email, u.emailVerified], ["eka.baru@example.test", false]);
    assert.deepEqual((await pg.query<{ providerId: string }>(`select "providerId" from account where "userId" = 'u-e'`)).rows.map((x) => x.providerId), ["credential"]);
    assert.equal((await pg.query(`select 1 from session where "userId" = 'u-e'`)).rows.length, 0);
    assert.equal((await pg.query(`select 1 from verification where value = 'u-e'`)).rows.length, 0);
  });

  it("deleting a user keeps their history (audit_log.user_email, granted_by → NULL)", async () => {
    await pg.query(`insert into user_sites (user_id, site_id, role, granted_by) values ('u-e', ${MACO}, 'admin', 'u-f'), ('u-f', ${MACO}, 'viewer', 'u-e')`);
    await pg.query(`insert into audit_log (user_id, user_email, site_id, aksi, entitas, ringkasan) values ('u-e', 'eka.baru@example.test', ${MACO}, 'catat', 'event', 'jejak Eka')`);
    await pg.query(`insert into session (id, "expiresAt", token, "createdAt", "updatedAt", "userId") values ('s2', now() + interval '1 day', 'tok2', now(), now(), 'u-e')`);
    const events = Number((await pg.query<{ n: number }>("select count(*)::int as n from events")).rows[0].n);
    const counts = await tx((s) => purgeUser(s, "u-e"));
    assert.deepEqual(counts, { sessions: 1, accounts: 1, user_sites: 1, verifications: 0 });
    assert.equal((await pg.query(`select 1 from "user" where id = 'u-e'`)).rows.length, 0);
    assert.deepEqual((await pg.query("select user_id, user_email from audit_log where ringkasan = 'jejak Eka'")).rows, [{ user_id: null, user_email: "eka.baru@example.test" }]);
    assert.deepEqual((await pg.query(`select user_id, granted_by from user_sites where user_id = 'u-f'`)).rows, [{ user_id: "u-f", granted_by: null }]);
    assert.equal(Number((await pg.query<{ n: number }>("select count(*)::int as n from events")).rows[0].n), events);
  });

  it("deleting site B removes only B's data; SIS Maco and audit history stay", async () => {
    const beforeKpis = JSON.stringify(await kpis());
    const beforeMaco = await macoRows();
    const counts = await pg.transaction(async (tx) => purgeSite(wrap(async (text, params) => (await tx.query(text, params)).rows), B));
    assert.deepEqual(counts, { employee_biodata: 1, post_service_reviews: 1, pica_cases: 1, ps_service_plans: 1, event_mechanic_reviews: 0, event_mechanics: 0, events: 3, units: 2, components: Number(counts.components), problems: Number(counts.problems), work_categories:0, categories: Number(counts.categories), user_sites: 1, backlog_receipts: 1, backlog_updates: 1, part_backlogs: 1, employee_sites: 1 });
    assert.ok(counts.components > 0 && counts.problems > 0 && counts.categories > 0);
    for (const t of [...SITE_DATA_TABLES, "user_sites"]) {
      const n = Number((await pg.query<{ n: number }>(`select count(*)::int as n from ${t} where site_id = ${B}`)).rows[0].n);
      assert.equal(n, 0, t);
    }
    assert.equal((await pg.query(`select 1 from sites where id = ${B}`)).rows.length, 0);
    assert.equal((await pg.query(`select 1 from chat_rooms where id = ${chatRoomB}`)).rows.length, 0);
    assert.equal((await pg.query(`select 1 from chat_messages where room_id = ${chatRoomB}`)).rows.length, 0);
    assert.equal((await pg.query(`select 1 from chat_presence where site_id = ${B}`)).rows.length, 0);
    assert.deepEqual(await macoRows(), beforeMaco);
    assert.equal(JSON.stringify(await kpis()), beforeKpis);
    const k = await kpis();
    assert.deepEqual([k.aman, k.prepare, k.urgent, k.cekHm, k.overdue, k.urgent + k.cekHm + k.overdue], [214, 49, 47, 5, 3, 55]);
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
