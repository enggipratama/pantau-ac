import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import "./ts-alias.mjs";
const {backlogDate,backlogDeleteConfirmed,requiredDateFields}=await import("../src/lib/backlog-rules.ts");
const {replacementBacklogCandidates,completeBacklogFromEvent,backlogEvidenceIssue}=await import("../src/lib/backlog-completion.ts");

test("Backlog required date automatically fills target but keeps a distinct manual target",()=>{
  assert.deepEqual(requiredDateFields("","","2026-12-28"),{requiredDate:"2026-12-28",targetDate:"2026-12-28"});
  assert.deepEqual(requiredDateFields("2026-12-28","2026-12-28","2026-12-30"),{requiredDate:"2026-12-30",targetDate:"2026-12-30"});
  assert.deepEqual(requiredDateFields("2026-12-28","2027-01-05","2026-12-30"),{requiredDate:"2026-12-30",targetDate:"2027-01-05"});
  assert.equal(requiredDateFields("2026-12-28","2026-12-28","").targetDate,"");
});
test("Backlog date-only and ISO WITA timestamp are consistent, including midnight rollover",()=>{
  assert.equal(backlogDate("2026-12-28"),"28 Des 2026");
  assert.equal(backlogDate("2026-12-27T18:30:00.000Z"),"28 Des 2026");
  assert.match(backlogDate("2026-12-27T18:30:00.000Z",true),/28 Des 2026 · 02[.:]30 WITA/);
  assert.equal(backlogDate(null),"—");
});
test("Backlog delete confirmation accepts HAPUS alone; explicit target ID is separate",()=>{
  for(const valid of ["HAPUS","  HAPUS ","hapus"])assert.equal(backlogDeleteConfirmed(valid),true);
  for(const invalid of ["","HAPUS 4","HAPUSS"])assert.equal(backlogDeleteConfirmed(invalid),false);
});
test("Catat backlog candidates and atomic closure are exact site/unit/part/event and reject duplicates",async()=>{
  const pg=new PGlite({parsers:{20:Number,1082:v=>v}});
  try {
    await pg.waitReady;
    await pg.exec(`
      create table sites(id integer primary key);
      create table "user"(id text primary key);
      create table units(site_id integer,cn_unit text,primary key(site_id,cn_unit));
      create table components(site_id integer,nama text,primary key(site_id,nama));
      create table events(id integer primary key,site_id integer,cn_unit text,komponen text,jenis text,tanggal date,hm integer);
      insert into sites values(1),(2);
      insert into "user" values('u');
      insert into units values(1,'U'),(1,'V'),(2,'U');
      insert into components values(1,'P'),(1,'Q'),(2,'P');
      insert into events values(1,1,'U','P','GANTI KOMPONEN','2026-12-28',250),(2,1,'U','Q','GANTI KOMPONEN','2026-12-28',250),(3,2,'U','P','GANTI KOMPONEN','2026-12-28',250),(4,1,'V','P','GANTI KOMPONEN','2026-12-28',250),(5,1,'U',null,'UPDATE HM','2026-12-28',250),(6,1,'U','P','GANTI KOMPONEN','2026-12-29',260);
    `);
    await pg.exec(readFileSync(new URL("../migrations/0017_part_backlogs.sql",import.meta.url),"utf8"));
    await pg.exec(`
      insert into part_backlogs(id,site_id,cn_unit,component_name,kind,qty_needed,qty_received,procurement_status,work_status) values
      (1,1,'U','P','corrective',2,1,'partial','open'),
      (2,1,'U','P','preventive',1,0,'new','scheduled'),
      (3,1,'U','Q','corrective',1,0,'new','open'),
      (4,2,'U','P','corrective',1,0,'new','open'),
      (5,1,'V','P','corrective',1,0,'new','open'),
      (6,1,'U','P','corrective',1,0,'new','cancelled');
    `);
    const wrap=db=>{const sql=async(strings,...values)=>{let text=strings[0];for(let i=0;i<values.length;i++)text+=`$${i+1}${strings[i+1]}`;return (await db.query(text,values)).rows;};sql.query=async(text,params)=> (await db.query(text,params)).rows;return sql;};
    const get=ids=>replacementBacklogCandidates(wrap(pg),1,ids);
    const close=(id,eventId,site=1)=>pg.transaction(tx=>completeBacklogFromEvent(wrap(tx),site,id,eventId,"u"));
    assert.deepEqual((await get([1])).map(r=>r.backlogId),[1,2]);
    assert.deepEqual((await get([3,5])).map(r=>r.backlogId),[]);
    assert.equal((await close(4,1)).ok,false);
    assert.equal((await close(1,3)).ok,false);
    assert.equal((await close(1,2)).ok,false);
    assert.equal((await close(1,4)).ok,false);
    assert.equal((await close(1,5)).ok,false);
    assert.equal((await close(6,1)).ok,false);
    assert.equal((await close(1,1)).ok,true);
    assert.equal((await close(1,1)).alreadyCompleted,true);
    assert.deepEqual(await get([1]),[]);
    assert.equal((await close(2,1)).ok,false);
    assert.match(await backlogEvidenceIssue(wrap(pg),1,2,"U","P",1),/sudah digunakan/);
    assert.equal((await close(2,6)).ok,true);
    const rows=(await pg.query("select id,work_status,completed_event_id,qty_received,procurement_status from part_backlogs order by id")).rows;
    assert.deepEqual(rows.map(r=>r.work_status),["done","done","open","open","open","cancelled"]);
    assert.equal(rows[0].completed_event_id,1);
    assert.equal(rows[1].completed_event_id,6);
    assert.equal(rows[0].qty_received,1);
    assert.equal(rows[0].procurement_status,"partial");
    assert.equal((await pg.query("select count(*)::int as count from backlog_updates")).rows[0].count,2);
    // Failed follow-up cannot alter the saved Catat records.
    assert.equal((await pg.query("select count(*)::int as count from events")).rows[0].count,6);
  }finally{await pg.close();}
});
test("Catat uses only committed event IDs and explicit closure; manual closure serializes event mutations",()=>{
  const src=path=>readFileSync(new URL(path,import.meta.url),"utf8");
  assert.match(src("../src/lib/api.ts"),/return \{ ok: true as const, savedEvents \}/);
  assert.match(src("../src/routes/_app/input.tsx"),/setSavedEventIds\(result.savedEvents\)/);
  assert.match(src("../src/components/catat-backlog.tsx"),/<ConfirmDialog open=\{chosen!==null\}/);
  assert.match(src("../src/components/catat-backlog.tsx"),/source:"catat"/);
  assert.match(src("../src/lib/backlog-api.ts"),/await lockEvents\(tx,a.site.id\);[\s\S]+backlogEvidenceIssue\(tx,a.site.id/);
});
