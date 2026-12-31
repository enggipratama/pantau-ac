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
import { buildActivityWorkbook, excelDate, parseBook } from "@/lib/excel";
import type { PsRecord } from "@/lib/ps-planning";
import { getBuiltinWorkCategory } from "@/lib/work-category";
import { dbMessage, hmIssues, lastHmBefore, planImport } from "@/lib/import-plan";
import { matchesWorkName, resolveWorkName } from "@/lib/work-name-alias";
import { buildReport, type EventRec } from "@/lib/engine";
import { missingHmIssue, parseStrictInteger, parseWholeHm } from "@/lib/strict-numbers";
import { avgLifetimeRiwayat } from "@/lib/analytics";
import { buildLifetimeIntervals } from "@/lib/post-service";
import { readMasters, readImportMasters, importPlanSignature, runImportWith, type WithTx } from "@/lib/import-run";
import { eventEditSchema, importSchema, inputSchema, unitSchema } from "@/lib/schemas";
import { pendingMigrations } from "../../scripts/migration-plan.mjs";

const TODAY = "2026-11-16";

describe("zod schemas", () => {
  it("accepts a normal input", () => {
    const ok = inputSchema.safeParse({ site: "maco", jenis: "UPDATE HM", cn: "DT030-0191", tanggal: "2026-11-10", hm: 12000, lines: [] });
    assert.equal(ok.success, true);
  });
  it("every write names a valid site", () => {
    const base = { jenis: "UPDATE HM", cn: "DT030-0191", tanggal: "2026-11-10", hm: 12000, lines: [] };
    assert.equal(inputSchema.safeParse(base).success, false);
    for (const site of ["", "MACO", "a", "x'; drop", "-maco", "a".repeat(21)]) assert.equal(inputSchema.safeParse({ ...base, site }).success, false, site);
  });
  it("rejects wrong types, unknown jenis, negative HM and oversize payloads", () => {
    const valid={site:"maco",jenis:"UPDATE HM",cn:"A",tanggal:"2026-11-10",lines:[]};
    const edited={site:"maco",id:1,tanggal:"2026-11-10",komponen:null,problem:null};
    const imported={site:"maco",rows:[{jenis:"UPDATE HM",cn:"A",tanggal:"2026-11-10",komponen:null,problem:null}]};
    for(const hm of [-1,1.5,"12,5","12.5","-1","1e3",Infinity,10_000_001]){
      assert.equal(inputSchema.safeParse({...valid,hm}).success,false,String(hm));
      assert.equal(eventEditSchema.safeParse({...edited,hm}).success,false,String(hm));
      assert.equal(importSchema.safeParse({...imported,rows:[{...imported.rows[0],hm}]}).success,false,String(hm));
    }
    assert.equal(inputSchema.safeParse({...valid,hm:0}).success,true);
    assert.equal(inputSchema.safeParse({ jenis: "HAPUS", cn: "A", tanggal: "2026-11-10", hm: 1, lines: [] }).success, false);
    assert.equal(inputSchema.safeParse({ jenis: "UPDATE HM", cn: "A", tanggal: "2026-11-10", hm: -1, lines: [] }).success, false);
    assert.equal(inputSchema.safeParse({ jenis: "UPDATE HM", cn: 5, tanggal: "2026-11-10", hm: 1, lines: [] }).success, false);
    assert.equal(inputSchema.safeParse({ jenis: "UPDATE HM", cn: "A", tanggal: "2026-11-10", hm: 1.5, lines: [] }).success, false);
    assert.equal(unitSchema.safeParse({ originalCn: "", site: "maco", cn: "A", model: "", eqType: "", kategori: "", section: "", status: "Aktif", avgOverride: 30 }).success, false);
    assert.equal(importSchema.safeParse({ site: "maco", rows: [] }).success, false);
    const row = { jenis: "UPDATE HM", cn: "A", tanggal: "2026-01-01", hm: 1, komponen: null, problem: null };
    assert.equal(importSchema.safeParse({ site: "maco", rows: Array(8001).fill(row) }).success, false);
  });
});

describe("strict raw HM input",()=>{
  it("preserves empty and zero, rejects raw minus/decimal/exponent without stripping",()=>{
    assert.deepEqual(parseWholeHm(""),{kind:"empty",value:null});
    assert.deepEqual(parseWholeHm("   "),{kind:"empty",value:null});
    assert.deepEqual(parseWholeHm("0"),{kind:"valid",value:0});
    assert.deepEqual(parseWholeHm(12000),{kind:"valid",value:12000});
    assert.deepEqual(parseWholeHm(" 00123 "),{kind:"valid",value:123});
    for(const value of ["-12","12,5","12.5","1.000","1e3","+12","12 34","1,000","a123",-1,7.5,Infinity,10_000_001,true])assert.deepEqual(parseWholeHm(value),{kind:"invalid",value:null},String(value));
    assert.equal(parseStrictInteger("8",{min:10,max:20}).kind,"invalid");
    assert.equal(parseStrictInteger("12",{min:10,max:20}).kind,"valid");
    assert.deepEqual(parseWholeHm("1.000",true),{kind:"valid",value:1000});
    for(const value of ["12.5","12,5","1.00","1.000,5","-1.000","0.123","1.2.3"])assert.equal(parseWholeHm(value,true).kind,"invalid",value);
  });
  it("requires explicit acknowledgement of new or cleared HM but preserves already-incomplete history",()=>{
    assert.match(missingHmIssue("GANTI KOMPONEN",null,false)??"",/Konfirmasi/);
    assert.equal(missingHmIssue("GANTI KOMPONEN",null,true),null);
    assert.match(missingHmIssue("GANTI KOMPONEN",null,false,100)??"",/Konfirmasi/);
    assert.equal(missingHmIssue("GANTI KOMPONEN",null,false,null),null);
    assert.equal(missingHmIssue("UPDATE HM",null,false,null),null);
    assert.match(missingHmIssue("UPDATE HM",null,true)??"",/wajib/);
    assert.match(missingHmIssue("UPDATE HM",null,true,100)??"",/wajib/);
    assert.equal(missingHmIssue("GANTI KOMPONEN",0,false),null);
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
  it("accepts Jenis pekerjaan and legacy Problem headings", () => {
    for (const column of ["JENIS PEKERJAAN", "JENIS_PEKERJAAN", "PROBLEM"]) {
      const out = parseBook(XLSX, book([[...header.slice(0,5),column],["GANTI KOMPONEN","A","10/11/2026",110,"V-BELT","PS 250"]]));
      assert.equal(out.error,undefined);
      assert.equal(out.rows[0].problem,"PS 250");
    }
  });
  it("imports mechanic names while accepting legacy workbooks without that column", () => {
    const newer = parseBook(XLSX, book([
      [...header, "NAMA_MEKANIK"],
      ["GANTI KOMPONEN", "A", "10/11/2026", 110, "V-BELT", "PS 2000", "Andi Pratama"],
      ["UPDATE HM", "A", "11/11/2026", 130, "", "", ""],
    ]));
    assert.equal(newer.error, undefined);
    assert.equal(newer.rows[0].mechanicName, "Andi Pratama");
    assert.equal(newer.rows[1].mechanicName, null);
    const legacy = parseBook(XLSX, book([header, ["GANTI KOMPONEN", "A", "10/11/2026", 110, "V-BELT", "PS 2000"]]));
    assert.equal(legacy.error, undefined);
    assert.equal(legacy.rows[0].mechanicName, null);
  });
  it("retains readable rows and the original Excel row number when a row has a bad date", () => {
    const out = parseBook(XLSX, book([header, ["UPDATE HM", "A", "10/11/2026", 100, "", ""], ["UPDATE HM", "B", "31/02/2026", 5, "", ""]]));
    assert.ok(out.error);
    assert.match(out.error!, /Baris 3 \(B\): tanggal tidak valid/);
    assert.equal(out.invalidCount,1);
    assert.equal(out.rows.length,1);
    assert.equal(out.rows[0].excelRow,2);
  });
});

const masters = {
  units: [{ site: "maco", cn: "A", model: "", eqType: "", kategori: "", section: "", status: "Aktif", avgOverride: null }],
  components: [{ id: 1, nama: "V-BELT", spoHm: 2000, brand: "", status: "Aktif" }],
  problems: [{ id: 1, nama: "PS 2000" }],
  events: [{ id: 1, jenis: "UPDATE HM" as const, cn: "A", tanggal: "2026-01-01", hm: 100, komponen: null, problem: null }],
};
const upd = (cn: string, tanggal: string, hm: number | null) => ({ jenis: "UPDATE HM" as const, cn, tanggal, hm, komponen: null, problem: null });

describe("incomplete HM remains history, not part lifetime",()=>{
  const replace=(id:number,tanggal:string,hm:number|null):EventRec=>({id,jenis:"GANTI KOMPONEN",cn:"A",tanggal,hm,komponen:"V-BELT",problem:"PS 2000"});
  it("does not bridge a missing-HM middle replacement or estimate an incomplete active replacement",()=>{
    const events=[replace(40,"2026-01-01",100),replace(41,"2026-02-01",null),replace(42,"2026-03-01",200)];
    const report=buildReport({today:TODAY,units:masters.units,components:masters.components,categories:[],events});
    assert.equal(report.parts.length,3);
    assert.equal(report.parts.find(p=>p.id===41)?.hmGanti,null);
    assert.equal(report.parts.find(p=>p.id===41)?.aktual,null);
    assert.equal(report.parts.find(p=>p.id===41)?.hmPlanNext,null);
    assert.equal(report.parts.find(p=>p.id===40)?.lifetimeRiwayat,null);
    assert.equal(avgLifetimeRiwayat(report.parts),null);
    const intervals=buildLifetimeIntervals(events,masters.components,TODAY);
    assert.equal(intervals.length,2);
    assert.ok(intervals.every(interval=>interval.status==="invalid"&&interval.lifetimeHm===null));
    const latestMissing=buildReport({today:TODAY,units:masters.units,components:masters.components,categories:[],events:[...events,replace(43,"2026-04-01",null)]}).parts.find(p=>p.id===43)!;
    assert.equal(latestMissing.aktif,true);
    assert.deepEqual([latestMissing.hmGanti,latestMissing.aktual,latestMissing.estimasi,latestMissing.sisaHm,latestMissing.tglPlan,latestMissing.status],[null,null,null,null,null,null]);
  });
});

describe("work aliases", () => {
  it("maps only a recognized, unique alias to the exact site Master name", ()=>{
    const names=["General Overhaul (GOH)", "PS 1 (250 HM)", "PS 2 (500 HM)", "PS 3 (1000 HM)", "PS 4 (2000 HM)", "Periodic inspection (PI)"];
    for(const [name,expected] of [[" go h ","General Overhaul (GOH)"],["PS1","PS 1 (250 HM)"],["ps  2","PS 2 (500 HM)"],["PS3","PS 3 (1000 HM)"],["PS 2000","PS 4 (2000 HM)"],["pi","Periodic inspection (PI)"]]) {
      assert.deepEqual(resolveWorkName(name,names),{name:expected,ambiguous:false});
    }
    assert.deepEqual(resolveWorkName("GOH",["General Overhaul","General Overhaul (GOH)"]),{name:null,ambiguous:true});
    assert.deepEqual(resolveWorkName("GOH",["GOH","General Overhaul (GOH)"]),{name:"GOH",ambiguous:false});
    assert.equal(resolveWorkName("PS1",["PS 3 (1000 HM)"]).name,null);
    assert.equal(resolveWorkName(" ac   panas ",["AC PANAS"]).name,"AC PANAS");
    assert.equal(resolveWorkName("GOH",["GOH TERJADWAL"]).name,null);
    assert.ok(matchesWorkName("PS 1 (250 HM)","PS1"));
    assert.equal(matchesWorkName("PS 1000","PS1"),false);
    assert.ok(matchesWorkName("General Overhaul (GOH)","goh"));
  });
  it("normalizes aliases before plan validation and duplicate detection", ()=>{
    const replacement={jenis:"GANTI KOMPONEN" as const,cn:"A",tanggal:"2026-02-01",hm:200,komponen:"V-BELT",problem:"ps4",excelRow:7};
    const plan=planImport([replacement,{...replacement,problem:"PS 2000",excelRow:8}],masters,TODAY);
    assert.equal(plan.pending[0].problem,"PS 2000");
    assert.equal(plan.skipped,1);
    assert.deepEqual(plan.validIndices,[0,1]);
    assert.equal(plan.errors.length,0);
  });
});
describe("planImport", () => {
  it("skips rows already saved and adds new ones", () => {
    const plan = planImport([upd("A", "2026-01-01", 100), upd("A", "2026-02-01", 400)], masters, TODAY);
    assert.deepEqual([plan.pending.length, plan.skipped, plan.errors.length], [1, 1, 0]);
  });
  it("rejects conflicting HM for the same activity within one workbook", () => {
    const plan = planImport([
      upd("A", "2026-02-01", 400),
      upd("A", "2026-02-01", 420),
    ], masters, TODAY);
    assert.equal(plan.pending.length, 1);
    assert.equal(plan.skipped, 0);
    assert.match(plan.errors.join(" "), /HM berbeda/);
    assert.equal(plan.blocked,true);
  });
  it("plans mechanic-only updates for exact matching replacements, never for Update HM", () => {
    const replacement: EventRec = {id: 20, jenis:"GANTI KOMPONEN", cn:"A", tanggal:"2026-02-01",
      hm:400, komponen:"V-BELT", problem:"PS 2000", mechanicName:null};
    const current = {...masters, events:[...masters.events, replacement]};
    const file = [
      {jenis:"GANTI KOMPONEN" as const, cn:"A", tanggal:"2026-02-01", hm:400,
        komponen:"V-BELT", problem:"PS 2000", mechanicName:"Andi Pratama"},
      {...upd("A","2026-01-01",100), mechanicName:"Nama Salah"},
    ];
    const planned = planImport(file, current, TODAY, true);
    assert.deepEqual([planned.pending.length, planned.updates.length, planned.skipped, planned.errors.length], [0,1,1,0]);
    assert.deepEqual([planned.updates[0].id, planned.updates[0].before,planned.updates[0].after], [20,null,"Andi Pratama"]);
    const disabled = planImport(file, current, TODAY);
    assert.deepEqual([disabled.updates.length,disabled.skipped], [0,2]);
    const empty = planImport([{...file[0],mechanicName:""}], {...current,events:[...masters.events,{...replacement,mechanicName:"Budi"}]}, TODAY, true);
    assert.equal(empty.updates.length,0);
    const conflicting = planImport([{...file[0],hm:401}],current,TODAY,true);
    assert.match(conflicting.errors.join(" "),/HM berbeda/);
    const wrongProblem = planImport([{...file[0],problem:"LAIN"}], {...current,problems:[...current.problems,{id:2,nama:"LAIN"}]},TODAY,true);
    assert.match(wrongProblem.errors.join(" "),/jenis pekerjaan berbeda/);
    const duplicateNames = planImport([file[0],{...file[0],mechanicName:"Orang lain"}],current,TODAY,true);
    assert.match(duplicateNames.errors.join(" "),/berulang.*mekanik.*berbeda/);
  });

  it("fills only empty jobs on exact existing HM; no metadata overwrite or duplicate",()=>{
    const file={...upd("A","2026-01-01",100),problem:"PS 2000"};
    const current={...masters,events:masters.events.map(e=>({...e,mechanicName:"Nama lama",note:"Note lama"}))};
    const off=planImport([file],current,TODAY,false,false);
    assert.deepEqual([off.pending.length,off.hmWorkUpdates.length,off.skipped],[0,0,1]);
    const on=planImport([file,file],current,TODAY,false,true);
    assert.deepEqual([on.pending.length,on.hmWorkUpdates.length,on.skipped,on.errors.length],[0,1,1,0]);
    assert.equal(on.hmWorkUpdates[0].after,"PS 2000");
    assert.equal(on.hmWorkUpdates[0].hm,100);
    for(const other of [{...file,hm:101},{...file,note:"Ubah note"},{...file,mechanicName:"Ubah mekanik"}]){
      assert.equal(planImport([other],current,TODAY,false,true).errors.length,1);
    }
    const filled={...current,events:current.events.map(e=>({...e,problem:"PS 2000"}))};
    assert.equal(planImport([file],filled,TODAY,false,true).skipped,1);
    assert.equal(planImport([{...file,problem:""}],filled,TODAY,false,true).skipped,1);
    assert.equal(planImport([file],{...current,events:current.events.map(e=>({...e,problem:"Lain"}))},TODAY,false,true).blocked,true);
    const conflict=planImport([file,{...file,problem:""}],current,TODAY,false,true);
    assert.equal(conflict.blocked,true);
  });
  it("checks actual linked PS nominal tier, including catch-up, before enriching HM",()=>{
    const current={...masters,workCategoryAvailable:true,problems:[{id:1,nama:"PS 2000",workCategory:getBuiltinWorkCategory("ps2000")},{id:2,nama:"PS 250",workCategory:getBuiltinWorkCategory("ps250")}]};
    const id=current.events[0].id;
    const linked={...current,psEvidence:[{sourceEventId:id,cn:"A",tanggal:"2026-01-01",hm:100,targetHm:2000}]};
    assert.equal(planImport([{...upd("A","2026-01-01",100),problem:"PS 2000"}],linked,TODAY,false,true).hmWorkUpdates.length,1);
    const conflict=planImport([{...upd("A","2026-01-01",100),problem:"PS 250"}],linked,TODAY,false,true);
    assert.equal(conflict.hmWorkUpdates.length,0);
    assert.match(conflict.errors[0],/realisasi PS/);
    assert.equal(conflict.blocked,false);
    const absent=planImport([{...upd("A","2026-01-01",100),problem:"PS 2000"}],{...current,problems:[{id:1,nama:"PS 2000",workCategory:null}]},TODAY,false,true);
    assert.match(absent.errors[0],/kategori/);
  });

  it("tracks duplicate counts by type for the server review", () => {
    const plan = planImport([upd("A", "2026-01-01", 100), upd("A", "2026-02-01", 400)], masters, TODAY);
    assert.deepEqual(plan.skippedByKind, { hm: 1, part: 0 });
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
  it("separates row-local errors from conflicts and keeps original Excel references",()=>{
    const plan=planImport([
      {...upd("A","2027-01-01",105),excelRow:9},
      {...upd("A","2026-02-01",120),excelRow:10},
      {...upd("Z","2026-02-01",120),excelRow:11}
    ],masters,TODAY);
    assert.deepEqual(plan.validIndices,[1]);
    assert.deepEqual(plan.invalidRows.map(row=>row.sourceRow).sort((a,b)=>a-b),[9,11]);
    assert.equal(plan.blocked,false);
    const conflict=planImport([upd("A","2026-02-01",120),upd("A","2026-02-01",130)],masters,TODAY);
    assert.equal(conflict.blocked,true);
  });
  it("turns database errors into Indonesian text", () => {
    assert.match(dbMessage({ code: "23505", message: "duplicate key" }), /sudah ada/);
    assert.doesNotMatch(dbMessage(new Error("connection refused at 10.0.0.1")), /10\.0\.0\.1/);
  });
});

const MACO = 1;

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
    dir = mkdtempSync(join(tmpdir(), "pac-import-test-"));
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

  it("migration adds mechanic field without changing legacy events", async () => {
    const cols = await pg.query<{ column_name: string }>("select column_name from information_schema.columns where table_name = 'events' and column_name = 'mechanic_name'");
    assert.equal(cols.rows.length, 1);
    const old = await pg.query<{ n: number }>("select count(*)::int as n from events where mechanic_name is not null");
    assert.equal(Number(old.rows[0].n), 0);
  });

  it("persists mechanic names for imported replacements and leaves Update HM unchanged", async () => {
    const beforeCount = await count();
    const rows = [
      { jenis: "GANTI KOMPONEN" as const, cn: "DT030-0191", tanggal: "2026-11-14", hm: null, komponen: "V-BELT", problem: "PS 2000", mechanicName: "Budi Santoso" },
    ];
    const denied=await runImportWith(withTx, MACO, rows, TODAY);
    assert.equal(denied.ok,false);
    assert.match(denied.message,/Konfirmasi.*tanpa HM/);
    assert.equal(await count(),beforeCount);
    const res = await runImportWith(withTx, MACO, rows, TODAY, undefined, false, undefined, true);
    assert.equal(res.ok, true, res.message);
    assert.equal(await count(), beforeCount + 1);
    const saved = await pg.query<{ mechanic_name: string | null; hm:number|null }>("select mechanic_name,hm from events where site_id = $1 and cn_unit = $2 and jenis = 'GANTI KOMPONEN' and tanggal = $3", [MACO, "DT030-0191", "2026-11-14"]);
    assert.equal(saved.rows[0].mechanic_name, "Budi Santoso");
    assert.equal(saved.rows[0].hm,null);
    const masters = await withTx((tx) => readMasters(tx, MACO));
    assert.equal(masters.events.find((event) => event.cn === "DT030-0191" && event.tanggal === "2026-11-14")?.mechanicName, "Budi Santoso");
  });

  it("updates a mechanic name in place without adding an event, changing HM, or updating HM-log rows", async () => {
    const file = [{jenis:"GANTI KOMPONEN" as const,cn:"DT030-0191",tanggal:"2026-11-14",hm:null,
      komponen:"V-BELT",problem:"PS 2000",mechanicName:"Andi Pratama"}];
    const originalCount=await count();
    const hmBefore=JSON.stringify((await pg.query("select id,hm,mechanic_name from events where site_id=1 and jenis='UPDATE HM' order by id")).rows);
    const result=await runImportWith(withTx,MACO,file,TODAY,undefined,true);
    assert.equal(result.ok,true,result.message);
    assert.deepEqual([result.added,result.updated,result.skipped],[0,1,0]);
    assert.equal(await count(),originalCount);
    const saved=await pg.query<{hm:number|null;mechanic_name:string|null;problem:string}>(
      "select hm,mechanic_name,problem from events where site_id=1 and cn_unit='DT030-0191' and jenis='GANTI KOMPONEN' and tanggal='2026-11-14'");
    assert.deepEqual([saved.rows[0].hm,saved.rows[0].mechanic_name,saved.rows[0].problem],[null,"Andi Pratama","PS 2000"]);
    assert.equal(JSON.stringify((await pg.query("select id,hm,mechanic_name from events where site_id=1 and jenis='UPDATE HM' order by id")).rows),hmBefore);
    const again=await runImportWith(withTx,MACO,file,TODAY,undefined,true);
    assert.deepEqual([again.added,again.updated,again.skipped],[0,0,1]);
    const blank=await runImportWith(withTx,MACO,[{...file[0],mechanicName:""}],TODAY,undefined,true);
    assert.deepEqual([blank.added,blank.updated,blank.skipped],[0,0,1]);
    const old=await runImportWith(withTx,MACO,[{...file[0],mechanicName:"Budi Santoso"}],TODAY);
    assert.deepEqual([old.added,old.updated,old.skipped],[0,0,1]);
    assert.equal((await pg.query<{mechanic_name:string}>("select mechanic_name from events where site_id=1 and cn_unit='DT030-0191' and tanggal='2026-11-14' and jenis='GANTI KOMPONEN'")).rows[0].mechanic_name,"Andi Pratama");
    const failed=await runImportWith(withTx,MACO,[file[0],{...file[0],hm:22}],TODAY,undefined,true);
    assert.equal(failed.ok,false);
    assert.equal((await pg.query<{mechanic_name:string}>("select mechanic_name from events where site_id=1 and cn_unit='DT030-0191' and tanggal='2026-11-14' and jenis='GANTI KOMPONEN'")).rows[0].mechanic_name,"Andi Pratama");
  });

  it("seed has no duplicates under the new unique index", async () => {
    const rows = await pg.query("select indexname from pg_indexes where indexname = 'events_site_unit_day_kind_part_uq'");
    assert.equal(rows.rows.length, 1);
  });

  it("a file with one bad row imports nothing", async () => {
    const before = await count();
    const res = await runImportWith(withTx, MACO, [upd("DT030-0191", "2026-11-14", 999999), upd("DT030-0191", "2026-02-30", 1)], TODAY);
    assert.equal(res.ok, false);
    assert.match(res.message, /Tidak ada yang diimpor/);
    assert.equal(await count(), before);
  });

  it("a database error halfway rolls back the rows already inserted", async () => {
    const m = await withTx((tx) => readMasters(tx, MACO));
    const units = m.units.filter((u) => u.status === "Aktif").slice(0, 100);
    const lastHm = new Map<string, number>();
    for (const e of m.events) if (e.hm != null) lastHm.set(e.cn, Math.max(lastHm.get(e.cn) ?? 0, e.hm));
    // 100 rows -> two insert chunks (80 + 20); the second one fails.
    const rows = units.map((u) => upd(u.cn, TODAY, (lastHm.get(u.cn) ?? 0) + 50));
    const before = await count();
    failOnSecondInsert = true;
    const res = await runImportWith(withTx, MACO, rows, TODAY);
    failOnSecondInsert = false;
    assert.equal(res.ok, false);
    assert.match(res.message, /Tidak ada yang diimpor\. Data yang sama sudah ada/);
    assert.equal(await count(), before);

    const good = await runImportWith(withTx, MACO, rows, TODAY);
    assert.equal(good.ok, true, good.message);
    assert.equal(good.added, 100);
    assert.equal(await count(), before + 100);
    const again = await runImportWith(withTx, MACO, rows, TODAY);
    assert.deepEqual([again.ok, again.added, again.skipped], [true, 0, 100]);
  });

  it("the unique index blocks a duplicate written behind the app's back", async () => {
    await assert.rejects(
      pg.query("insert into events (jenis, cn_unit, tanggal, hm) select jenis, cn_unit, tanggal, hm from events where jenis = 'UPDATE HM' limit 1"),
      /duplicate key|unique/i,
    );
  });

  it("migration 0007 put every existing row in SIS Maco", async () => {
    const site = await pg.query<{ id: number; nama: string }>("select id, nama from sites where kode = 'maco'");
    assert.deepEqual([Number(site.rows[0].id), site.rows[0].nama], [MACO, "SIS Maco"]);
    for (const t of ["units", "components", "problems", "categories", "events"]) {
      const r = await pg.query<{ n: number }>(`select count(*)::int as n from ${t} where site_id is distinct from ${MACO}`);
      assert.equal(Number(r.rows[0].n), 0, t);
    }
  });

  describe("two sites", () => {
    let B = 0;
    before(async () => {
      B = Number((await pg.query<{ id: number }>("insert into sites (kode, nama) values ('situs-b', 'Site B') returning id")).rows[0].id);
      // Same CN, same part names as Maco: allowed, keys are per site.
      await pg.query(`insert into units (site_id, cn_unit, kategori, status) values (${B}, 'DT030-0191', 'DUMP TRUCK', 'Aktif')`);
      await pg.query(`insert into components (site_id, nama, spo_hm) select ${B}, nama, spo_hm from components where site_id = ${MACO}`);
      await pg.query(`insert into problems (site_id, nama) select ${B}, nama from problems where site_id = ${MACO}`);
      await pg.query(`insert into categories (site_id, nama, avg_hm_hari, sort_order) select ${B}, nama, avg_hm_hari, sort_order from categories where site_id = ${MACO}`);
    });

    it("readMasters returns only the asked site", async () => {
      const b = await withTx((tx) => readMasters(tx, B));
      assert.deepEqual(b.units.map((u) => u.cn), ["DT030-0191"]);
      assert.equal(b.units[0].site, "Site B");
      assert.equal(b.events.length, 0);
    });

    it("history ignores cross-site mechanic links and employees without site membership",async()=>{
      const rollback=new Error("End isolated fixture");
      await assert.rejects(pg.transaction(async tx=>{
        const part=(await tx.query<{nama:string}>("select nama from components where site_id=$1 limit 1",[B])).rows[0].nama;
        const job=(await tx.query<{nama:string}>("select nama from problems where site_id=$1 limit 1",[B])).rows[0].nama;
        const id=(await tx.query<{id:number}>("insert into events(site_id,jenis,cn_unit,tanggal,hm,komponen,problem,mechanic_name) values($1,'GANTI KOMPONEN','DT030-0191','2026-10-01',100,$2,$3,'Legacy') returning id",[B,part,job])).rows[0].id;
        const own=(await tx.query<{id:number}>("insert into employees(nrp,full_name) values ('QA-ISOLATION-B','QA Own Site') returning id")).rows[0].id;
        const other=(await tx.query<{id:number}>("insert into employees(nrp,full_name) values ('QA-ISOLATION-A','QA Other Site') returning id")).rows[0].id;
        await tx.query("insert into employee_sites(employee_id,site_id,active,ended_at) values($1,$2,false,now()),($3,$4,true,null)",[own,B,other,MACO]);
        await tx.query("insert into event_mechanics(event_id,employee_id,site_id,raw_name_snapshot) values($1,$2,$3,'Own inactive historical'),($1,$4,$3,'Wrong membership')",[id,own,B,other]);
        const sql=wrap(async(q,p)=>(await tx.query(q,p)).rows);
        const b=await readMasters(sql,B);
        assert.equal(b.events.find(e=>e.id===Number(id))?.mechanicNameDisplay,"QA Own Site");
        const a=await readMasters(sql,MACO);
        assert.ok(!a.events.some(e=>e.id===Number(id)));
        throw rollback;
      }),err=>err===rollback);
    });

    it("mechanic selection distinguishes homonyms by ID and preserves site-scoped inactive historical links",async()=>{
      const rollback=new Error("End isolated identity fixture");
      await assert.rejects(pg.transaction(async tx=>{
        const sql=wrap(async(q,p)=>(await tx.query(q,p)).rows);
        const names=(await tx.query<{id:number}>("insert into employees(nrp,full_name) values ('QA-DUP1','QA SAMA'),('QA-DUP2','QA SAMA'),('QA-DUP3','QA SAMA') returning id")).rows.map(e=>Number(e.id));
        const [one,two,away]=names;
        await tx.query("insert into employee_sites(employee_id,site_id) values($1,$3),($2,$3),($4,$5)",[one,two,B,away,MACO]);
        const {resolveWorkMechanics,hmWorkEmployees,replaceHmWorkMechanics,mechanicSnapshot}=await import("./hm-work-store.ts");
        await assert.rejects(resolveWorkMechanics(sql,B,"QA SAMA"),/tidak unik/);
        assert.deepEqual((await resolveWorkMechanics(sql,B,"",[two,one])).map(e=>e.id),[two,one]);
        await assert.rejects(resolveWorkMechanics(sql,B,"",[away]),/site ini/);
        await assert.rejects(resolveWorkMechanics(sql,B,"",[one,one]),/dua kali/);
        await assert.rejects(hmWorkEmployees(sql,B,null,"",true,[one]),/jenis pekerjaan/);
        const [component]=(await tx.query<{nama:string}>("select nama from components where site_id=$1 limit 1",[B])).rows;
        const [problem]=(await tx.query<{nama:string}>("select nama from problems where site_id=$1 limit 1",[B])).rows;
        const event=(await tx.query<{id:number}>("insert into events(site_id,jenis,cn_unit,tanggal,hm,komponen,problem,mechanic_name) values($1,'GANTI KOMPONEN','DT030-0191','2026-10-02',100,$2,$3,'QA SAMA') returning id",[B,component.nama,problem.nama])).rows[0].id;
        await tx.query("insert into \"user\" (id,name,email,\"emailVerified\") values ('qa-identity','QA Identity','qa-identity@example.invalid',true)");
        const team=await resolveWorkMechanics(sql,B,"",[two,one]);
        assert.equal(mechanicSnapshot(team),"QA SAMA, QA SAMA");
        await replaceHmWorkMechanics(sql,B,event,"qa-identity",team);
        await tx.query("update events set mechanic_name='QA SAMA, QA SAMA' where site_id=$1 and id=$2",[B,event]);
        const {eventMechanics,mechanicOptions,matchesMechanic}=await import("./mechanic-identity.ts");
        const snapshot=await readMasters(sql,B),found=snapshot.events.find(e=>e.id===Number(event))!;
        assert.deepEqual(found.mechanics?.map(e=>e.id).sort((a,b)=>a-b),[one,two].sort((a,b)=>a-b));
        assert.equal(eventMechanics(found).filter(e=>e.verified).length,2);
        assert.equal(mechanicOptions([found]).length,2);
        assert.ok(matchesMechanic(found,"employee:"+two));
        assert.ok(!matchesMechanic(found,"employee:"+away));
        await tx.query("update employee_sites set active=false,ended_at=now() where site_id=$1 and employee_id=$2",[B,two]);
        await assert.rejects(resolveWorkMechanics(sql,B,"",[two]),/site ini/);
        assert.equal((await resolveWorkMechanics(sql,B,"",[two],Number(event)))[0].id,two);
        const {queueLegacyMechanics}=await import("./import-run.ts");
        const legacy=(await tx.query<{id:number}>("insert into events(site_id,jenis,cn_unit,tanggal,hm,komponen,problem,mechanic_name) values($1,'GANTI KOMPONEN','DT030-0191','2026-10-03',102,$2,$3,'QA SAMA, QA LEGACY') returning id",[B,component.nama,problem.nama])).rows[0].id;
        await queueLegacyMechanics(sql,B,[Number(legacy)]);
        await queueLegacyMechanics(sql,B,[Number(legacy)]);
        assert.equal((await tx.query("select raw_name from event_mechanic_reviews where site_id=$1 and event_id=$2",[B,legacy])).rows.length,2);
        assert.equal((await tx.query("select employee_id from event_mechanics where site_id=$1 and event_id=$2",[B,legacy])).rows.length,0);
        throw rollback;
      }),err=>err===rollback);
    });

    it("an import into site B leaves SIS Maco untouched", async () => {
      const snapshot = async () => (await pg.query("select id, site_id, jenis, cn_unit, tanggal::text, hm, komponen, problem from events where site_id = 1 order by id")).rows;
      const maco = JSON.stringify(await snapshot());
      const res = await runImportWith(withTx, B, [upd("DT030-0191", "2026-11-01", 100), upd("DT030-0191", "2026-11-10", 180)], TODAY);
      assert.equal(res.ok, true, res.message);
      assert.equal(res.added, 2);
      assert.equal(JSON.stringify(await snapshot()), maco);
      const inB = await pg.query<{ n: number }>(`select count(*)::int as n from events where site_id = ${B}`);
      assert.equal(Number(inB.rows[0].n), 2);
    });

    it("imports only explicitly selected valid rows and still rejects all global conflicts",async()=>{
      const source=[upd("DT030-0191","2027-01-01",260),upd("DT030-0191","2026-11-15",220)];
      const before=await count();
      const invalidSelection=await runImportWith(withTx,B,source,TODAY,undefined,false,[0]);
      assert.equal(invalidSelection.ok,false);
      assert.equal(await count(),before);
      const conflict=await runImportWith(withTx,B,[source[1],{...source[1],hm:230}],TODAY,undefined,false,[0]);
      assert.equal(conflict.ok,false);
      assert.equal(await count(),before);
      const partial=await runImportWith(withTx,B,source,TODAY,undefined,false,[1]);
      assert.equal(partial.ok,true,partial.message);
      assert.deepEqual([partial.added,partial.excluded],[1,1]);
      assert.equal(await count(),before+1);
      const stale=await runImportWith(withTx,B,[{...source[1],hm:230}],TODAY,undefined,false,[0]);
      assert.equal(stale.ok,false);
      assert.equal(await count(),before+1);
      await pg.query("delete from problems where site_id=$1 and upper(nama)='GOH'",[B]);
      await pg.query("insert into problems (site_id,nama) values ($1,'General Overhaul (GOH)')",[B]);
      const alias=await runImportWith(withTx,B,[{jenis:"GANTI KOMPONEN",cn:"DT030-0191",tanggal:"2026-11-15",hm:220,komponen:"V-BELT",problem:"goh"}],TODAY);
      assert.equal(alias.ok,true,alias.message);
      assert.equal((await pg.query<{problem:string}>("select problem from events where site_id=$1 and jenis='GANTI KOMPONEN'",[B])).rows[0].problem,"General Overhaul (GOH)");
    });
    it("an import into site B refuses a CN that only exists in SIS Maco", async () => {
      const res = await runImportWith(withTx, B, [upd("DT030-0074", "2026-11-01", 100)], TODAY);
      assert.equal(res.ok, false);
    });

    it("enriches existing HM in place with explicit opt-in, PS guard, audit and site isolation",async()=>{
      await pg.query("insert into units(site_id,cn_unit,kategori,status) values($1,'QA-HM-FILL','DUMP TRUCK','Aktif'),($2,'QA-HM-FILL','DUMP TRUCK','Aktif')",[B,MACO]);
      await pg.query("insert into problems(site_id,nama,work_category_code) values($1,'QA PS 250','ps250'),($1,'QA PS 500','ps500'),($1,'QA PI FILL','pi')",[B]);
      const insert=await pg.query<{id:number}>(`insert into events(site_id,jenis,cn_unit,tanggal,hm,mechanic_name,note)
        values($1,'UPDATE HM','QA-HM-FILL','2026-10-01',250,'Legacy','Note asli'),
        ($1,'UPDATE HM','QA-HM-FILL','2026-10-02',500,null,''),
        ($2,'UPDATE HM','QA-HM-FILL','2026-10-01',250,null,'') returning id`,[B,MACO]);
      const id=Number(insert.rows[0].id);
      await pg.query("insert into ps_service_plans(site_id,cn_unit,milestone_hm,kind,state,actual_date,actual_hm,source_event_id,verified_at) values($1,'QA-HM-FILL',250,'baseline','verified','2026-10-01',250,$2,now())",[B,id]);
      const before=await pg.query("select * from ps_service_plans where site_id=$1 and cn_unit='QA-HM-FILL'",[B]);
      const file=[{...upd("QA-HM-FILL","2026-10-01",250),problem:"QA PS 250"},{...upd("QA-HM-FILL","2026-10-02",500),problem:"QA PI FILL"}];
      const originalCount=await count();
      const noOpt=await runImportWith(withTx,B,file,TODAY);
      assert.deepEqual([noOpt.added,noOpt.updated,noOpt.skipped],[0,0,2]);
      const wrong=await runImportWith(withTx,B,[{...file[0],problem:"QA PS 500"},file[1]],TODAY,undefined,false,undefined,false,true);
      assert.equal(wrong.ok,false);
      assert.equal((await pg.query<{problem:string|null}>("select problem from events where id=$1",[id])).rows[0].problem,null);
      let auditChanges:unknown[]=[];
      const preview=planImport(file,await withTx(tx=>readImportMasters(tx,B)),TODAY,false,true);
      const signature=importPlanSignature(B,preview);
      const stale=await runImportWith(withTx,B,file,TODAY,undefined,false,undefined,false,true,"0".repeat(64));
      assert.equal(stale.ok,false);
      assert.match(stale.message,/Data berubah sejak pratinjau/);
      const good=await runImportWith(withTx,B,file,TODAY,async(_tx,_added,_updated,_mechanics,changes)=>{auditChanges=changes;},false,undefined,false,true,signature);
      assert.equal(good.ok,true,good.message);
      assert.deepEqual([good.added,good.updated,good.updatedHmWork,good.updatedMechanics],[0,2,2,0]);
      assert.equal(auditChanges.length,2);
      assert.equal(await count(),originalCount);
      assert.deepEqual((await pg.query("select hm,problem,mechanic_name,note from events where site_id=$1 and id=$2",[B,id])).rows[0],{hm:250,problem:"QA PS 250",mechanic_name:"Legacy",note:"Note asli"});
      assert.equal((await pg.query<{problem:string|null}>("select problem from events where site_id=$1 and cn_unit='QA-HM-FILL'",[MACO])).rows[0].problem,null);
      assert.deepEqual((await pg.query("select * from ps_service_plans where site_id=$1 and cn_unit='QA-HM-FILL'",[B])).rows,before.rows);
      const again=await runImportWith(withTx,B,file,TODAY,undefined,false,undefined,false,true);
      assert.deepEqual([again.added,again.updated,again.skipped],[0,0,2]);
      const reject=await runImportWith(withTx,B,[{...file[0],problem:"QA PS 500"}],TODAY,undefined,false,undefined,false,true);
      assert.equal(reject.ok,false);
      // Remove only dedicated test fixtures so subsequent shared fixture checks remain unchanged.
      await pg.query("delete from ps_service_plans where site_id=$1 and cn_unit='QA-HM-FILL'",[B]);
      await pg.query("delete from events where cn_unit='QA-HM-FILL' and site_id in ($1,$2)",[B,MACO]);
      await pg.query("delete from units where cn_unit='QA-HM-FILL' and site_id in ($1,$2)",[B,MACO]);
    });

    it("PI in Catat HM persists work and note without part; older HM and other sites stay unchanged",async()=>{
      const original=await pg.query("select id,tanggal,hm,problem,note from events where site_id=1 and jenis='UPDATE HM' order by id");
      const old=await pg.query("select id,tanggal,hm,problem,note from events where site_id=$1 and jenis='UPDATE HM' order by id",[B]);
      await pg.query("insert into problems (site_id,nama,work_category_code) values ($1,'QA PI','pi')",[B]);
      const book=XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([["JENIS","CN_UNIT","TANGGAL","HM","KOMPONEN","PROBLEM","NAMA_MEKANIK","NOTE"],["UPDATE HM","DT030-0191","2026-11-16",230,"","QA PI","QA Mekanik","Kondisi AC normal"]]),"INPUT");
      const parsed=parseBook(XLSX,book);
      assert.equal(parsed.error,undefined);
      assert.equal(parsed.rows[0].note,"Kondisi AC normal");
      assert.equal(parsed.rows[0].komponen,null);
      const imported=await runImportWith(withTx,B,parsed.rows,TODAY);
      assert.equal(imported.ok,true,imported.message);
      const snapshot=await withTx(tx=>readMasters(tx,B));
      const pi=snapshot.events.find(e=>e.tanggal==="2026-11-16")!;
      assert.deepEqual([pi.jenis,pi.komponen,pi.problem,pi.note,pi.mechanicName,pi.workCategory?.code],["UPDATE HM",null,"QA PI","Kondisi AC normal","QA Mekanik","pi"]);
      assert.equal((await runImportWith(withTx,B,parsed.rows,TODAY)).skipped,1);
      const legacy=await runImportWith(withTx,B,[upd("DT030-0191","2026-11-16",230)],TODAY);
      assert.equal(legacy.ok,true);assert.equal(legacy.skipped,1);
      assert.equal((await runImportWith(withTx,B,[{...parsed.rows[0],note:"Berbeda"}],TODAY)).ok,false);
      assert.deepEqual((await pg.query("select id,tanggal,hm,problem,note from events where site_id=1 and jenis='UPDATE HM' order by id")).rows,original.rows);
      assert.deepEqual((await pg.query("select id,tanggal,hm,problem,note from events where site_id=$1 and jenis='UPDATE HM' and tanggal<'2026-11-16' order by id",[B])).rows,old.rows);
      const report=buildReport({...snapshot,today:TODAY});
      assert.ok(!report.parts.some(p=>p.id===pi.id));
      const {rankWorkCategoryActivities}=await import("./analytics.ts");
      assert.equal(rankWorkCategoryActivities(snapshot.events).byName.get("Periodic Inspection")?.length,1);
      const {classifyWork}=await import("./repeat-breakdown.ts");
      assert.equal(classifyWork(pi),"scheduled");assert.equal(classifyWork({...pi,problem:null,workCategory:null}),"ignored");
      const {psFromEvent}=await import("./ps-planning.ts");assert.equal(psFromEvent(pi),null);
      assert.equal(psFromEvent({...pi,problem:"PS 250",workCategory:undefined}),250);
      await assert.rejects(pg.query("update events set komponen='V-BELT' where site_id=$1 and id=$2",[B,pi.id]),/check constraint/i);
      const {hmWorkEmployees,replaceHmWorkMechanics}=await import("./hm-work-store.ts");
      await pg.query("insert into \"user\" (id,name,email,\"emailVerified\") values ('qa-pi','QA PI','qa-pi@example.invalid',true)").catch(async()=>{throw new Error("QA user fixture failed")});
      const emp=(await pg.query<{id:number}>("insert into employees(nrp,full_name) values ('QA-PI','QA Mekanik') returning id")).rows[0].id;
      await pg.query("insert into employee_sites(employee_id,site_id,active) values ($1,$2,true)",[emp,B]);
      await withTx(async tx=>{
        await assert.rejects(hmWorkEmployees(tx,MACO,"QA PI","QA Mekanik"),/Master/);
        await assert.rejects(hmWorkEmployees(tx,B,"QA PI","Wrong employee"),/site ini/);
        const team=await hmWorkEmployees(tx,B,"QA PI","QA Mekanik, QA Mekanik");assert.equal(team.length,1);
        await replaceHmWorkMechanics(tx,B,pi.id,"qa-pi",team);
      });
      assert.equal((await pg.query("select event_id from event_mechanics where site_id=$1 and employee_id=$2",[B,emp])).rows.length,1);

    });

    it("the database refuses an event of site B pointing at a SIS Maco-only unit", async () => {
      await assert.rejects(
        pg.query(`insert into events (site_id, jenis, cn_unit, tanggal, hm) values (${B}, 'UPDATE HM', 'DT030-0074', '2026-11-01', 1)`),
        /foreign key/i,
      );
    });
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

it("activity import rejects ambiguous fractional HM rather than rounding or dropping decimal marks",()=>{
  for(const value of [1.5,-12,"-12","1.5","12,5","1,000","1.2.3","1e3","+12","0.123"]){
    const wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["JENIS","CN_UNIT","TANGGAL","HM"],["UPDATE HM","A","2026-11-10",value]]),"INPUT");
    assert.ok(parseBook(XLSX,wb).error,String(value));
  }
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["JENIS","CN_UNIT","TANGGAL","HM"],["UPDATE HM","A","2026-11-10","1.000"]]),"RIWAYAT_AKTIVITAS");
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["SITE","maco"],["JENIS_FILE","AKTIVITAS"]]),"META");
  const result=parseBook(XLSX,wb);assert.equal(result.sourceSite,"maco");assert.equal(result.rows[0].hm,1000);
});

it("activity Excel retains blank HM only for Ganti Part and refreshes no fake reading",()=>{
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["JENIS","CN_UNIT","TANGGAL","HM","KOMPONEN","PROBLEM"],["GANTI KOMPONEN","A","2026-11-10","","V-BELT","PS 2000"],["UPDATE HM","A","2026-11-11",""]]),"INPUT");
  const parsed=parseBook(XLSX,wb);assert.equal(parsed.rows.length,1);assert.equal(parsed.rows[0].hm,null);assert.equal(parsed.invalidCount,1);
});

describe("split activity export and re-import",()=>{
  const events:EventRec[]=[
    {id:1,jenis:"GANTI KOMPONEN",cn:"A",tanggal:"2026-11-01",hm:12750,komponen:"V-BELT",problem:"PS 250",workCategory:getBuiltinWorkCategory("ps250"),mechanicName:"A ANDI",note:"Part diganti"},
    {id:2,jenis:"UPDATE HM",cn:"A",tanggal:"2026-11-02",hm:12800,komponen:null,problem:null},
    {id:3,jenis:"UPDATE HM",cn:"A",tanggal:"2026-11-03",hm:13100,komponen:null,problem:"PS 1000",workCategory:getBuiltinWorkCategory("ps1000"),mechanicName:"A ANDI, B BUDI",note:"Service"},
    {id:4,jenis:"GANTI KOMPONEN",cn:"A",tanggal:"2026-11-05",hm:null,komponen:"V-BELT",problem:"PS 250",mechanicName:"A ANDI"},
  ];
  const psBase:PsRecord={id:1,cn:"A",milestone:12750,kind:"service",state:"verified",plannedDate:"2026-11-02",assignedEmployeeId:null,assignedName:"A ANDI",actualDate:"2026-11-03",actualHm:13100,actualMechanicName:"A ANDI, B BUDI",actualEmployeeId:null,sourceEventId:3,note:"Service",actualTargetHm:13000,catchUpReason:"PS susulan",verifiedAt:"2026-11-03T06:00:00Z",verifiedByName:"Admin Demo"};
  const planned:PsRecord={...psBase,id:2,state:"planned",milestone:13250,actualDate:null,actualHm:null,actualTargetHm:null,actualMechanicName:"",sourceEventId:null,verifiedAt:null,verifiedByName:null,catchUpReason:""};
  const inspect=(wb:XLSX.WorkBook,name:string)=>XLSX.utils.sheet_to_json<Record<string,unknown>>(wb.Sheets[name],{defval:"",raw:true});
  it("writes three distinct sheets, keeps factual PS target and actual nominal, and round-trips only activity",()=>{
    const wb=buildActivityWorkbook(XLSX,events,"maco",{available:true,records:[psBase,planned]});
    assert.deepEqual(wb.SheetNames,["Replace Part","Catat HM","Riwayat PS","META"]);
    const replace=inspect(wb,"Replace Part"),hm=inspect(wb,"Catat HM"),ps=inspect(wb,"Riwayat PS");
    assert.equal(replace.length,2);assert.equal(hm.length,2);assert.equal(ps.length,2);
    assert.equal(replace[0].KATEGORI_PEKERJAAN,"PS 250");
    assert.equal(replace[1].HM,"");
    assert.equal(hm[0].JENIS_PEKERJAAN,"");
    assert.equal(hm[1].JENIS_PEKERJAAN,"PS 1000");assert.equal(hm[1].KATEGORI_PEKERJAAN,"PS 1000");
    assert.equal(hm[1].NAMA_MEKANIK,"A ANDI, B BUDI");assert.equal(hm[1].NOTE,"Service");
    assert.equal(ps[0].PS_TARGET,"PS 250");assert.equal(ps[0].TARGET_HM,12750);
    assert.equal(ps[0].PS_AKTUAL,"PS 1000");assert.equal(ps[0].TARGET_HM_AKTUAL,13000);assert.equal(ps[0].HM_AKTUAL,13100);
    assert.equal(ps[0].STATUS,"Terverifikasi");assert.equal(ps[0].ID_CATATAN_SUMBER,3);
    assert.equal(ps[1].PS_AKTUAL,"");assert.equal(ps[1].STATUS,"Rencana");
    const bytes=XLSX.write(wb,{type:"buffer",bookType:"xlsx"});
    const result=parseBook(XLSX,XLSX.read(bytes,{type:"buffer"}));
    assert.equal(result.error,undefined);assert.equal(result.sourceSite,"maco");assert.equal(result.rows.length,4);
    assert.deepEqual(result.rows.map(r=>r.excelSheet),["Replace Part","Replace Part","Catat HM","Catat HM"]);
    assert.deepEqual(result.rows.map(r=>r.hm),[12750,null,12800,13100]);
    assert.equal(result.rows[3].problem,"PS 1000");
    const plan=planImport(result.rows,{...masters,events,problems:[{id:1,nama:"PS 250"},{id:2,nama:"PS 1000"}]},TODAY);
    assert.equal(plan.blocked,false);assert.equal(plan.pending.length,0);assert.equal(plan.updates.length,0);assert.equal(plan.skipped,4);
  });
  it("retains the exact sheet and row for local and server invalid rows, and rejects mixed workbook formats",()=>{
    const wb=buildActivityWorkbook(XLSX,events,"maco",{available:true,records:[]});
    wb.Sheets["Catat HM"]["D2"]={t:"s",v:"12,5"};
    const out=parseBook(XLSX,wb);assert.equal(out.rows.length,3);assert.equal(out.invalidCount,1);assert.match(out.problems![0],/Catat HM · Baris 2/);
    const bad=planImport([{...out.rows[2],cn:"MISSING"}],masters,TODAY);
    assert.match(bad.errors[0],/Catat HM · Baris 3/);
    XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["JENIS","CN_UNIT","TANGGAL","HM"]]),"INPUT");
    assert.match(parseBook(XLSX,wb).error!,/format aktivitas lama dan baru/);
  });
  it("ignores report-only PS data, permits a single activity sheet, and does not invent unavailable PS",()=>{
    const wb=buildActivityWorkbook(XLSX,events,"maco",{available:false,records:[psBase]});
    assert.equal(inspect(wb,"Riwayat PS").length,0);
    const only=XLSX.utils.book_new();XLSX.utils.book_append_sheet(only,wb.Sheets["Riwayat PS"],"Riwayat PS");
    assert.match(parseBook(XLSX,only).error!,/hanya laporan/);
    XLSX.utils.book_append_sheet(only,wb.Sheets["Catat HM"],"Catat HM");
    assert.equal(parseBook(XLSX,only).rows.length,2);
    const empty=buildActivityWorkbook(XLSX,[],"maco",{available:true,records:[planned]});
    assert.equal(parseBook(XLSX,empty).rows.length,0);
  });
  it("rejects a replacement row placed on the HM sheet",()=>{
    const wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["JENIS","CN_UNIT","TANGGAL","HM","KOMPONEN"],["GANTI KOMPONEN","A","2026-11-10",1000,"V-BELT"]]),"Catat HM");
    const result=parseBook(XLSX,wb);assert.equal(result.rows.length,0);assert.match(result.error!,/Catat HM · Baris 2.*jenis aktivitas tidak sesuai/);
  });
});

it("mechanic reports use individual verified identities and separate unverified legacy names",async()=>{
  const {eventMechanics,matchesMechanic,mechanicOptions}=await import("./mechanic-identity.ts");
  const event={
    mechanics:[{id:7,name:"Nama Sama",nrp:"S01",rawName:"Nama Lama",rawNames:["Alias"]},{id:8,name:"Nama Sama",nrp:"S02",rawName:"Nama Sama"}],
    mechanicName:"Nama Lama, Alias, Nama Sama, Unverified",
    mechanicNameDisplay:"Nama Sama, Nama Sama",
  };
  const options=mechanicOptions([event,{mechanicName:"Nama Sama",mechanicNameDisplay:null}]);
  assert.deepEqual(new Set(options.map(o=>o.value)),new Set(["employee:7","employee:8","legacy:unverified","legacy:nama sama"]));
  assert.equal(eventMechanics(event).length,3);
  assert.equal(matchesMechanic(event,"employee:7"),true);
  assert.equal(matchesMechanic(event,"employee:8"),true);
  assert.equal(matchesMechanic(event,"legacy:nama sama"),false);
  assert.equal(matchesMechanic(event,"legacy:unverified"),true);
  assert.equal(matchesMechanic({mechanicName:""},"__empty"),true);
});

describe("HM rate quality guard on new/changed readings",()=>{
  const ev=(id:number,tanggal:string,hm:number):EventRec=>({id,cn:"QA-HM",jenis:"UPDATE HM",tanggal,hm,komponen:null,problem:null});
  it("rejects impossible forward jumps and a reading that creates a next-reading spike",()=>{
    assert.match(hmIssues([ev(1,"2026-12-01",1000)],"2026-12-20",9000)??"",/Kenaikan HM tidak wajar/);
    const ends=[ev(1,"2026-12-01",1000),ev(2,"2026-12-30",1500)];
    assert.match(hmIssues(ends,"2026-12-29",1010)??"",/Kenaikan HM tidak wajar/);
    assert.equal(hmIssues(ends,"2026-12-15",1250),null);
  });
  it("allows unrelated plausible readings and corrections to historical anomaly without rewriting existing entries",()=>{
    const legacy=[ev(1,"2026-12-01",1000),ev(2,"2026-12-20",9000)];
    assert.equal(hmIssues(legacy,"2026-12-25",9100),null);
    assert.equal(hmIssues(legacy,"2026-12-20",1300,[2]),null);
    assert.equal(legacy[1].hm,9000);
  });
});
