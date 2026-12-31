import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import "./ts-alias.mjs";
const {backlogDate,backlogDeleteConfirmed,requiredDateFields,backlogQuantity,backlogWitaDay,backlogTargetIssue,backlogCreateIssue,backlogProgressIssue,backlogCompletionIssue,backlogEvidenceChronologyIssue,isBacklogHistoricalEvidence}=await import("../src/lib/backlog-rules.ts");
const {replacementBacklogCandidates,completeBacklogFromEvent,backlogEvidenceIssue,reviewBacklogEvidence,linkedBacklogDateIssue}=await import("../src/lib/backlog-completion.ts");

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
test("Quantity input accepts only whole bounded numbers; invalid raw input is not normalized",()=>{
  for(const v of ["-2","1.5","1,5","1e2","1.000","", " ", "abc", -2,1.5,Infinity,100001]) assert.equal(backlogQuantity(v,1),null,String(v));
  assert.equal(backlogQuantity("2",1),2);
  assert.equal(backlogQuantity("0",1),null);
  assert.equal(backlogQuantity("0",0),0);
  assert.equal(backlogQuantity("3",0,2),null);
});
test("Target date respects WITA creation day and permits untouched legacy date only",()=>{
  const creationDay=backlogWitaDay("2026-12-27T18:30:10.000Z");
  assert.equal(creationDay,"2026-12-28");
  assert.match(backlogTargetIssue("2026-12-27",creationDay),/sebelum/);
  assert.equal(backlogTargetIssue("2026-12-27",creationDay,"2026-12-27"),null);
  assert.match(backlogTargetIssue("2026-12-26",creationDay,"2026-12-27"),/sebelum/);
  assert.equal(backlogTargetIssue("2026-12-28",creationDay),null);
  assert.equal(backlogTargetIssue(null,creationDay),null);
});
test("Historical closure has a WITA creation boundary, not a deadline; reason and confirmation are independent",()=>{
  const creation=backlogWitaDay("2026-12-27T18:30:10.000Z");
  assert.equal(creation,"2026-12-28");
  assert.equal(isBacklogHistoricalEvidence("2026-12-27",creation),true);
  assert.equal(isBacklogHistoricalEvidence("2026-12-28",creation),false);
  assert.match(backlogEvidenceChronologyIssue("2026-12-27",creation),/sebelum/);
  assert.match(backlogEvidenceChronologyIssue("2026-12-27",creation,{reason:"Telat catat"}),/Konfirmasi/);
  assert.match(backlogEvidenceChronologyIssue("2026-12-27",creation,{confirmed:true}),/alasan historis/);
  assert.match(backlogEvidenceChronologyIssue("2026-12-27",creation,{confirmed:true,reason:"  x  "}),/alasan historis/);
  assert.equal(backlogEvidenceChronologyIssue("2026-12-27",creation,{confirmed:true,reason:"Telat catat"}),null);
  assert.equal(backlogEvidenceChronologyIssue("2026-12-28",creation),null);
  assert.equal(backlogEvidenceChronologyIssue("2026-12-29",creation),null);
  assert.match(backlogEvidenceChronologyIssue("2026-02-30",creation),/tidak valid/);
});
test("Create/edit share required fields, PO guard, partial receipts and closure reason",()=>{
  const created={cn:"U",component:"P",qtyNeeded:"2",unitName:"pcs",pic:"Andi",targetDate:"2026-12-28"};
  assert.equal(backlogCreateIssue(created,"2026-12-28"),null);
  assert.match(backlogCreateIssue({...created,pic:" "},"2026-12-28"),/PIC/);
  assert.match(backlogCreateIssue({...created,unitName:" "},"2026-12-28"),/Satuan/);
  assert.match(backlogCreateIssue({...created,qtyNeeded:"-2"},"2026-12-28"),/bilangan bulat/);
  const progress={pic:"Andi",receivedDelta:"0",qtyNeeded:2,qtyReceived:0,procurementStatus:"ordered",poNumber:"",workStatus:"open",completionReason:"",targetDate:"2026-12-28",creationDay:"2026-12-28"};
  assert.match(backlogProgressIssue(progress),/Nomor PO/);
  assert.equal(backlogProgressIssue({...progress,poNumber:"PO-123"}),null);
  assert.match(backlogProgressIssue({...progress,receivedDelta:"1.5"}),/bilangan bulat/);
  assert.equal(backlogProgressIssue({...progress,receivedDelta:"1"}),null,"partial receipt valid");
  assert.match(backlogProgressIssue({...progress,procurementStatus:"partial",receivedDelta:"1",workStatus:"done"}),/Alasan/);
  assert.equal(backlogProgressIssue({...progress,procurementStatus:"partial",receivedDelta:"1",workStatus:"done",completionReason:"Stok lain"}),null);
  assert.equal(backlogProgressIssue({...progress,procurementStatus:"available",receivedDelta:"2",workStatus:"done"}),null,"no reason when fully received");
  assert.equal(backlogCompletionIssue(2,1,"Stok lain"),null);
  assert.match(backlogCompletionIssue(2,1," "),/Alasan/);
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
      update part_backlogs set created_at='2026-12-27T18:30:10Z';
    `);
    const wrap=db=>{const sql=async(strings,...values)=>{let text=strings[0];for(let i=0;i<values.length;i++)text+=`$${i+1}${strings[i+1]}`;return (await db.query(text,values)).rows;};sql.query=async(text,params)=> (await db.query(text,params)).rows;return sql;};
    const get=ids=>replacementBacklogCandidates(wrap(pg),1,ids);
    const close=(id,eventId,site=1,reason="",consent)=>pg.transaction(tx=>completeBacklogFromEvent(wrap(tx),site,id,eventId,"u",reason,consent));
    assert.deepEqual((await get([1])).map(r=>r.backlogId),[1,2]);
    assert.deepEqual((await get([3,5])).map(r=>r.backlogId),[]);
    assert.equal((await close(4,1)).ok,false);
    assert.equal((await close(1,3)).ok,false);
    assert.equal((await close(1,2)).ok,false);
    assert.equal((await close(1,4)).ok,false);
    assert.equal((await close(1,5)).ok,false);
    assert.equal((await close(6,1)).ok,false);
    assert.equal((await close(1,1)).ok,false,"cannot close incomplete receipt without reason");
    assert.equal((await close(1,1,1,"Stok lain")).ok,true);
    assert.equal((await close(1,1)).alreadyCompleted,true);
    assert.deepEqual(await get([1]),[]);
    assert.equal((await close(2,1)).ok,false);
    assert.match(await backlogEvidenceIssue(wrap(pg),1,2,"U","P",1),/sudah digunakan/);
    assert.equal((await close(2,6)).ok,false);
    assert.equal((await close(2,6,1,"Stok lama")).ok,true);
    const rows=(await pg.query("select id,work_status,completed_event_id,qty_received,procurement_status from part_backlogs order by id")).rows;
    assert.deepEqual(rows.map(r=>r.work_status),["done","done","open","open","open","cancelled"]);
    assert.equal(rows[0].completed_event_id,1);
    assert.equal(rows[1].completed_event_id,6);
    assert.equal(rows[0].qty_received,1);
    assert.equal(rows[0].procurement_status,"partial");
    assert.equal((await pg.query("select count(*)::int as count from backlog_updates")).rows[0].count,2);
    const history=(await pg.query("select detail,after_data from backlog_updates order by id")).rows;
    assert.match(history[0].detail,/Alasan penyelesaian: Stok lain/);
    assert.equal(history[0].after_data.completionReason,"Stok lain");
    assert.equal(history[1].after_data.completionReason,"Stok lama");
    // Historical exception must be independently confirmed and reasoned, even
    // where all quantities have arrived. Both API paths share this validation.
    await pg.exec(`insert into events values(7,1,'U','P','GANTI KOMPONEN','2026-12-27',250);
      insert into part_backlogs(id,site_id,cn_unit,component_name,kind,qty_needed,qty_received,procurement_status,work_status,created_at,required_date)
      values(7,1,'U','P','corrective',1,1,'available','open','2026-12-30T18:30:10Z','2027-01-10');`);
    assert.deepEqual((await get([7])).map(r=>[r.backlogId,r.historicalEvidence]),[[7,true]]);
    assert.match(await backlogEvidenceIssue(wrap(pg),1,7,"U","P",7),/sebelum/);
    assert.equal((await close(7,7)).ok,false);
    assert.equal((await close(7,7,1,"Stok lain")).ok,false,"quantity reason is not historical consent");
    assert.equal((await close(7,7,1,"",{confirmed:true})).ok,false);
    assert.equal((await close(7,7,1,"",{reason:"Backlog terlambat dicatat"})).ok,false);
    assert.equal((await pg.query("select work_status from part_backlogs where id=7")).rows[0].work_status,"open");
    const consent={confirmed:true,reason:" Backlog terlambat dicatat "};
    const review=await reviewBacklogEvidence(wrap(pg),1,7,"U","P",7,consent);
    assert.deepEqual(review,{ok:true,historicalException:{reason:"Backlog terlambat dicatat",eventDate:"2026-12-27",creationDay:"2026-12-31"}});
    assert.equal((await close(7,7,1,"",consent)).ok,true);
    const last=(await pg.query("select detail,after_data from backlog_updates where backlog_id=7")).rows[0];
    assert.match(last.detail,/Pengecualian historis: ganti 2026-12-27, backlog dibuat 2026-12-31/);
    assert.deepEqual(last.after_data.historicalException,review.historicalException);
    assert.equal((await pg.query("select qty_received from part_backlogs where id=7")).rows[0].qty_received,1);
    // Existing historical evidence is preserved but cannot be silently moved to a new earlier date.
    assert.equal(await linkedBacklogDateIssue(wrap(pg),1,7,"2026-12-27","2026-12-27"),null);
    assert.match(await linkedBacklogDateIssue(wrap(pg),1,7,"2026-12-27","2026-12-26"),/#7/);
    assert.equal(await linkedBacklogDateIssue(wrap(pg),1,7,"2026-12-27","2026-12-31"),null);
    assert.match(await linkedBacklogDateIssue(wrap(pg),1,1,"2026-12-28","2026-12-27"),/#1/);
    assert.equal(await linkedBacklogDateIssue(wrap(pg),2,1,"2026-12-28","2026-12-27"),null);
    // Failed follow-up cannot alter the saved Catat records.
    assert.equal((await pg.query("select count(*)::int as count from events")).rows[0].count,7);
  }finally{await pg.close();}
});
test("Catat uses only committed event IDs and explicit closure; manual closure serializes event mutations",()=>{
  const src=path=>readFileSync(new URL(path,import.meta.url),"utf8");
  assert.match(src("../src/lib/api.ts"),/return \{ ok: true as const, savedEvents \}/);
  assert.match(src("../src/routes/_app/input.tsx"),/setSavedEventIds\(result.savedEvents\)/);
  assert.match(src("../src/components/catat-backlog.tsx"),/<ConfirmDialog open=\{chosen!==null&&!requiresReason\}/);
  assert.match(src("../src/components/catat-backlog.tsx"),/source:"catat"/);
  assert.match(src("../src/components/catat-backlog.tsx"),/BacklogHistoricalConfirmation/);
  assert.match(src("../src/routes/_app/backlog.tsx"),/BacklogHistoricalConfirmation/);
  assert.match(src("../src/lib/backlog-api.ts"),/if\(historicalException\)details.push\(historicalExceptionDetail/);
  assert.match(src("../src/lib/backlog-api.ts"),/await lockEvents\(tx,a.site.id\);[\s\S]+reviewBacklogEvidence\(tx,a.site.id/);
});
test("Backlog form preserves raw quantity text and shares write validation with the server",()=>{
  const ui=readFileSync(new URL("../src/routes/_app/backlog.tsx",import.meta.url),"utf8");
  const api=readFileSync(new URL("../src/lib/backlog-api.ts",import.meta.url),"utf8");
  assert.match(ui,/qtyNeeded:e\.target\.value/);
  assert.match(ui,/setDelta\(e\.target\.value\)/);
  assert.doesNotMatch(ui,/qtyNeeded:Number\(e\.target\.value\)|setDelta\(Number\(e\.target\.value\)\)/);
  assert.match(ui,/backlogCreateIssue\(draft,today\)/);
  assert.match(ui,/backlogProgressIssue\(/);
  assert.match(api,/backlogCreateIssue\(data,clock.day\)/);
  assert.match(api,/backlogProgressIssue\(/);
  assert.match(api,/now\(\) at time zone 'Asia\/Makassar'/);
  assert.match(ui,/poRequired\?"Nomor PO \*":"Nomor PO"/);
});
