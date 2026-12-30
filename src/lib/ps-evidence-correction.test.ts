import { test } from "node:test";
import assert from "node:assert/strict";
import type { Sql } from "./db";
import { applyEvidenceCorrection,correctionPreview,readEvidencePlans,type LinkedPsEvidence,type EvidenceCorrection } from "./ps-evidence-correction";
import type { EventRec } from "./engine";
const ev=(id:number,tanggal:string,hm:number,problem:string|null=null,cn="QA"):EventRec=>({id,cn,tanggal,hm,jenis:problem?"GANTI KOMPONEN":"UPDATE HM",komponen:problem?"FILTER":null,problem});
const plan:LinkedPsEvidence={id:20,cn_unit:"QA",milestone_hm:27250,actual_target_hm:null,kind:"service",state:"verified",actual_date:"2026-08-21",actual_hm:27224,source_event_id:1};
const previous:LinkedPsEvidence={...plan,id:19,milestone_hm:27000,actual_date:"2026-08-01",actual_hm:27000,source_event_id:4};
const following:LinkedPsEvidence={...plan,id:21,milestone_hm:27500,state:"planned",actual_date:null,actual_hm:null,source_event_id:null};
const events=[ev(1,"2026-08-16",27224),ev(2,"2026-08-21",27224),ev(3,"2026-08-21",27224,"PS 500"),ev(4,"2026-08-01",27000),ev(5,"2026-08-21",27224,null,"OTHER"),ev(6,"2026-08-25",27300)];
const input:EvidenceCorrection={eventId:1,psId:20,expectedDate:"2026-08-16",expectedHm:27224,expectedActualDate:"2026-08-21",expectedActualHm:27224,reason:"Tanggal catatan HM keliru",confirmed:true,mode:"replace",replacementId:2,deleteOld:true};
test("PS evidence preview only proposes exact actual date/HM, same unit and appropriate unused work category",()=>{
 const p=correctionPreview([previous,plan,following],events,1)!;
 assert.equal(p.canEdit,true);
 assert.deepEqual(p.replacements.map(x=>x.id),[2]);
 assert.deepEqual(correctionPreview([previous,plan,{...following,source_event_id:2}],events,1)!.replacements,[]);
 assert.deepEqual(correctionPreview([{...plan,actual_target_hm:27500}],events,1)!.replacements.map(x=>x.id),[3]);
 assert.equal(correctionPreview([{...plan,actual_target_hm:27500}],events,1)!.canEdit,false);
});
test("atomic linked HM correction preserves legitimate next PS and previous history, checks chronology and backlog",async()=>{
 const {PGlite}=await import("@electric-sql/pglite");
 const db=new PGlite();
 const query=async<T>(sql:string,params:unknown[]=[])=>((await db.query<T>(sql,params)).rows);
 const tagged=async<T>(strings:TemplateStringsArray,...values:unknown[])=>query<T>(strings.reduce((s,p,i)=>s+(i?"$"+i:"")+p,""),values);
 const tx=Object.assign(tagged,{query}) as Sql;
 const read=()=>readEvidencePlans(tx,1,"QA",true);
 try{
  await db.exec(`create table events(id integer primary key,site_id int, tanggal text,hm int);create table ps_service_plans(id int primary key,site_id int,cn_unit text,milestone_hm int,kind text,state text,actual_date text,actual_hm int,source_event_id int unique references events(id) on delete restrict,updated_by text,updated_at timestamptz,planned_date text,verified_by text,verified_at timestamptz,return_reason text);
  create table part_backlogs(id int primary key,site_id int,completed_event_id int references events(id));
  insert into events values(1,1,'2026-08-16',27224),(2,1,'2026-08-21',27224),(3,1,'2026-08-21',27224),(4,1,'2026-08-01',27000),(5,2,'2026-08-21',27224),(6,1,'2026-08-25',27300);
  insert into ps_service_plans values
  (19,1,'QA',27000,'service','verified','2026-08-01',27000,4,null,null,'2026-08-01','qa',now(),''),
  (20,1,'QA',27250,'service','verified','2026-08-21',27224,1,null,null,'2026-08-21','qa',now(),''),
  (21,1,'QA',27500,'service','planned',null,null,null,null,null,'2026-09-01',null,null,'Kembalikan'),
  (22,2,'QA',27500,'service','verified','2026-08-21',27224,5,null,null,null,'qa',now(),'');
  insert into part_backlogs values(1,1,1);`);
  const unitEvents=events.filter(e=>e.cn==="QA");
  const run=async(data:EvidenceCorrection,es=unitEvents)=>{
   await db.exec("begin");try{
    const result=await applyEvidenceCorrection(tx,1,"qa",await read(),es,data,"2026-12-30");await db.exec("commit");return result;
   }catch(err){await db.exec("rollback");throw err;}
  };
  const before=(await query("select id,state,actual_date,actual_hm,source_event_id,planned_date,verified_by,verified_at,return_reason from ps_service_plans order by id"));
  await assert.rejects(run(input),/backlog/);
  await assert.rejects(run({...input,replacementId:5}),/site yang sama/);
  await assert.rejects(run({...input,replacementId:3}),/kategori PS/);
  await assert.rejects(run({...input,expectedActualHm:27200}),/telah berubah/);
  await assert.rejects(run({...input,confirmed:false}),/konfirmasi/);
  await assert.rejects(run({...input,mode:"edit",date:"2026-08-21",hm:27224,deleteOld:false}),/sudah dicatat/);
  await assert.rejects(run({...input,mode:"edit",date:"2026-07-31",hm:27100,deleteOld:false}),/tanggal sesudahnya|urutan/);
  assert.deepEqual(await query("select id,state,actual_date,actual_hm,source_event_id,planned_date,verified_by,verified_at,return_reason from ps_service_plans order by id"),before);
  await db.exec("delete from part_backlogs");
  const result=await run(input);
  assert.equal(result.after.deletedOld,true);
  assert.deepEqual(await query("select id from events where id=1"),[]);
  const after=await query("select id,state,actual_date,actual_hm,source_event_id,planned_date,verified_by,verified_at,return_reason from ps_service_plans order by id");
  assert.deepEqual(after,[before[0],{...before[1] as object,source_event_id:2},before[2],before[3]]);
  // With source #2 now linked, edit the reading directly (no replacement required).
  const nextEvents=unitEvents.filter(e=>e.id!==1&&e.id!==3);
  await run({...input,eventId:2,expectedDate:"2026-08-21",mode:"edit",date:"2026-08-22",hm:27250,deleteOld:false},nextEvents);
  assert.deepEqual(await query("select actual_date,actual_hm,source_event_id,state from ps_service_plans where id=20"),[{actual_date:"2026-08-22",actual_hm:27250,source_event_id:2,state:"verified"}]);
  assert.deepEqual(await query("select tanggal,hm from events where id=2"),[{tanggal:"2026-08-22",hm:27250}]);
 }finally{await db.close();}
});
