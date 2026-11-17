/**
 * Input validation, Excel date parsing, the import plan, and the
 * all-or-nothing import against a real (throwaway) PGLite database.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import * as XLSX from "xlsx";
import type { Sql } from "@/lib/db";
import { excelDate, parseBook } from "@/lib/excel";
import { dbMessage, hmIssues, lastHmBefore, planImport } from "@/lib/import-plan";
import type { EventRec } from "@/lib/engine";
import { readMasters, runImportWith, type WithTx } from "@/lib/import-run";
import { importSchema, inputSchema, unitSchema } from "@/lib/schemas";
import { pendingMigrations } from "../../scripts/migration-plan.mjs";

const TODAY = "2026-11-16";

describe("zod schemas", () => {
  it("accepts a normal input", () => {
    const ok = inputSchema.safeParse({ jenis: "UPDATE HM", cn: "DT030-0191", tanggal: "2026-11-10", hm: 12000, lines: [] });
    assert.equal(ok.success, true);
  });
  it("rejects wrong types, unknown jenis, negative HM and oversize payloads", () => {
    assert.equal(inputSchema.safeParse({ jenis: "HAPUS", cn: "A", tanggal: "2026-11-10", hm: 1, lines: [] }).success, false);
    assert.equal(inputSchema.safeParse({ jenis: "UPDATE HM", cn: "A", tanggal: "2026-11-10", hm: -1, lines: [] }).success, false);
    assert.equal(inputSchema.safeParse({ jenis: "UPDATE HM", cn: 5, tanggal: "2026-11-10", hm: 1, lines: [] }).success, false);
    assert.equal(inputSchema.safeParse({ jenis: "UPDATE HM", cn: "A", tanggal: "2026-11-10", hm: 1.5, lines: [] }).success, false);
    assert.equal(unitSchema.safeParse({ originalCn: "", cn: "A", model: "", eqType: "", kategori: "", site: "", section: "", status: "Aktif", avgOverride: 30 }).success, false);
    assert.equal(importSchema.safeParse({ rows: [] }).success, false);
    const row = { jenis: "UPDATE HM", cn: "A", tanggal: "2026-01-01", hm: 1, komponen: null, problem: null };
    assert.equal(importSchema.safeParse({ rows: Array(4001).fill(row) }).success, false);
  });
});

describe("excelDate", () => {
  it("reads serial numbers, ISO and day-first text", () => {
    assert.equal(excelDate(46342), "2026-11-16");
    assert.equal(excelDate("2026-11-16"), "2026-11-16");
    assert.equal(excelDate("16/11/2026"), "2026-11-16");
    assert.equal(excelDate("5-1-2026"), "2026-01-05");
  });
  it("rejects impossible or empty dates", () => {
    for (const bad of ["31/02/2026", "2026-02-30", "2026-13-01", "00/01/2026", "", "besok", 0, -5, 99999999, null])
      assert.equal(excelDate(bad), null, String(bad));
  });
});

describe("parseBook", () => {
  const book = (rows: unknown[][]) => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "INPUT");
    return wb;
  };
  const header = ["JENIS", "CN_UNIT", "TANGGAL", "HM", "KOMPONEN", "PROBLEM"];
  it("parses a good INPUT sheet", () => {
    const out = parseBook(XLSX, book([header, ["UPDATE HM", "A", "10/11/2026", 100, "", ""], ["GANTI KOMPONEN", "A", 46336, 110, "V-BELT", "PS 2000"]]));
    assert.equal(out.error, undefined);
    assert.equal(out.rows.length, 2);
    assert.equal(out.rows[1].tanggal, "2026-11-10");
  });
  it("rejects the whole file when one row has a bad date", () => {
    const out = parseBook(XLSX, book([header, ["UPDATE HM", "A", "10/11/2026", 100, "", ""], ["UPDATE HM", "B", "31/02/2026", 5, "", ""]]));
    assert.ok(out.error);
    assert.match(out.error!, /Baris 3 \(B\): tanggal tidak valid/);
  });
});

const masters = {
  units: [{ cn: "A", model: "", eqType: "", kategori: "", site: "", section: "", status: "Aktif", avgOverride: null }],
  components: [{ id: 1, nama: "V-BELT", spoHm: 2000, brand: "", status: "Aktif" }],
  problems: [{ id: 1, nama: "PS 2000" }],
  events: [{ id: 1, jenis: "UPDATE HM" as const, cn: "A", tanggal: "2026-01-01", hm: 100, komponen: null, problem: null }],
};
const upd = (cn: string, tanggal: string, hm: number | null) => ({ jenis: "UPDATE HM" as const, cn, tanggal, hm, komponen: null, problem: null });

describe("planImport", () => {
  it("skips rows already saved and adds new ones", () => {
    const plan = planImport([upd("A", "2026-01-01", 100), upd("A", "2026-02-01", 400)], masters, TODAY);
    assert.deepEqual([plan.pending.length, plan.skipped, plan.errors.length], [1, 1, 0]);
  });
  it("reports bad dates, future dates, unknown units and falling HM", () => {
    const plan = planImport(
      [upd("A", "2026-02-30", 200), upd("A", "2027-01-01", 200), upd("Z", "2026-02-01", 200), upd("A", "2026-03-01", 50)],
      masters,
      TODAY,
    );
    assert.equal(plan.pending.length, 0);
    assert.equal(plan.errors.length, 4);
    assert.match(plan.errors.join(" "), /tanggal tidak valid/);
    assert.match(plan.errors.join(" "), /tanggal masih di depan/);
    assert.match(plan.errors.join(" "), /unit belum ada/);
    assert.match(plan.errors.join(" "), /lebih kecil/);
  });
  it("turns database errors into Indonesian text", () => {
    assert.match(dbMessage({ code: "23505", message: "duplicate key" }), /sudah ada/);
    assert.doesNotMatch(dbMessage(new Error("connection refused at 10.0.0.1")), /10\.0\.0\.1/);
  });
});

describe("runImportWith on PGLite (all-or-nothing)", () => {
  let dir = "";
  let pg: PGlite;
  let withTx: WithTx;
  let failOnSecondInsert = false;

  const wrap = (run: (text: string, params: unknown[]) => Promise<unknown[]>): Sql => {
    const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
      let text = strings[0];
      for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1]}`;
      return run(text, values);
    }) as unknown as Sql;
    sql.query = ((text: string, params: unknown[] = []) => run(text, params)) as Sql["query"];
    return sql;
  };
  const count = async () => Number((await pg.query<{ n: number }>("select count(*)::int as n from events")).rows[0].n);

  before(async () => {
    dir = mkdtempSync(join(tmpdir(), "pantau-ac-test-"));
    pg = new PGlite(dir, { parsers: { 1082: (v: string) => v, 20: Number } });
    await pg.waitReady;
    const migDir = new URL("../../migrations/", import.meta.url);
    const files = readdirSync(migDir).filter((f) => f.endsWith(".sql"));
    for (const { name } of pendingMigrations(files, [])) await pg.exec(readFileSync(new URL(name, migDir), "utf8"));
    withTx = (fn) =>
      pg.transaction(async (tx) => {
        let inserts = 0;
        return fn(
          wrap(async (text, params) => {
            if (/^insert into events/.test(text) && failOnSecondInsert && ++inserts === 2) {
              throw Object.assign(new Error("simulated failure"), { code: "23505" });
            }
            return (await tx.query(text, params)).rows;
          }),
        );
      });
  });
  after(async () => {
    await pg?.close();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("seed has no duplicates under the new unique index", async () => {
    const rows = await pg.query("select indexname from pg_indexes where indexname = 'events_unit_day_kind_part_uq'");
    assert.equal(rows.rows.length, 1);
  });

  it("a file with one bad row imports nothing", async () => {
    const before = await count();
    const res = await runImportWith(withTx, [upd("DT030-0191", "2026-11-14", 999999), upd("DT030-0191", "2026-02-30", 1)], TODAY);
    assert.equal(res.ok, false);
    assert.match(res.message, /Tidak ada yang diimpor/);
    assert.equal(await count(), before);
  });

  it("a database error halfway rolls back the rows already inserted", async () => {
    const m = await withTx((tx) => readMasters(tx));
    const units = m.units.filter((u) => u.status === "Aktif").slice(0, 100);
    const lastHm = new Map<string, number>();
    for (const e of m.events) if (e.hm != null) lastHm.set(e.cn, Math.max(lastHm.get(e.cn) ?? 0, e.hm));
    // 100 rows -> two insert chunks (80 + 20); the second one fails.
    const rows = units.map((u) => upd(u.cn, TODAY, (lastHm.get(u.cn) ?? 0) + 50));
    const before = await count();
    failOnSecondInsert = true;
    const res = await runImportWith(withTx, rows, TODAY);
    failOnSecondInsert = false;
    assert.equal(res.ok, false);
    assert.match(res.message, /Tidak ada yang diimpor\. Data yang sama sudah ada/);
    assert.equal(await count(), before);

    const good = await runImportWith(withTx, rows, TODAY);
    assert.equal(good.ok, true, good.message);
    assert.equal(good.added, 100);
    assert.equal(await count(), before + 100);
    const again = await runImportWith(withTx, rows, TODAY);
    assert.deepEqual([again.ok, again.added, again.skipped], [true, 0, 100]);
  });

  it("the unique index blocks a duplicate written behind the app's back", async () => {
    await assert.rejects(
      pg.query("insert into events (jenis, cn_unit, tanggal, hm) select jenis, cn_unit, tanggal, hm from events where jenis = 'UPDATE HM' limit 1"),
      /duplicate key|unique/i,
    );
  });
});

describe("lastHmBefore (Catat prefill)", () => {
  const ev = (id: number, cn: string, tanggal: string, hm: number | null): EventRec => ({ id, jenis: "UPDATE HM", cn, tanggal, hm, komponen: null, problem: null });
  const events = [ev(1, "A", "2026-01-01", 100), ev(2, "A", "2026-02-01", 250), ev(3, "A", "2026-03-01", null), ev(4, "B", "2026-02-15", 999)];
  it("takes the latest HM on or before the date, per unit, skipping empty HM", () => {
    assert.deepEqual(lastHmBefore(events, "A", "2026-03-10"), { hm: 250, tanggal: "2026-02-01" });
    assert.deepEqual(lastHmBefore(events, "A", "2026-01-20"), { hm: 100, tanggal: "2026-01-01" });
    assert.equal(lastHmBefore(events, "A", "2025-12-31"), null);
    assert.equal(lastHmBefore(events, "C", "2026-12-31"), null);
  });
  it("a prefilled HM passes the not-decreasing rule", () => {
    const last = lastHmBefore(events, "A", "2026-03-10")!;
    assert.equal(hmIssues(events.filter((e) => e.cn === "A"), "2026-03-10", last.hm), null);
    assert.match(hmIssues(events.filter((e) => e.cn === "A"), "2026-03-10", last.hm - 1) ?? "", /lebih kecil/);
  });
});
