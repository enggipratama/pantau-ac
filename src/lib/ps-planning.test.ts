import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { parseStrictInteger } from "@/lib/strict-numbers";
import { psNominalHmSchema, psActualHmSchema } from "@/lib/ps-planning-input";
import { buildPsRows, psScheduleIssue, PS_AVG_SOURCE_LABEL, PS_BASELINE_HISTORY_LABEL, previewPsBaseline, psCatchUpTargets, psCatchUpCovered, psCatchUpEvidenceMatches, psActualMilestone, psFromWork, psIntervalAt, suggestMilestone, proposePsBaseline, samePsBaselineProposal, PS_BASELINE_BATCH_LIMIT, type PsRecord } from "@/lib/ps-planning";
import type { UnitRec, EventRec, CategoryRec } from "@/lib/engine";

const unit:UnitRec={cn:"QA-001",model:"MODEL",eqType:"TRUCK",kategori:"TRUCK",site:"MACO",section:"HAJU",status:"Aktif",avgOverride:15};
const category:CategoryRec={id:1,nama:"TRUCK",avgHmHari:10,sort:1};
const ev=(hm:number,tanggal:string,id=1,problem:string|null=null):EventRec=>({id,cn:unit.cn,hm,tanggal,jenis:problem?"GANTI KOMPONEN":"UPDATE HM",komponen:problem?"FILTER":null,problem});
const base:PsRecord={id:1,cn:unit.cn,milestone:9750,kind:"baseline",state:"verified",plannedDate:null,assignedEmployeeId:null,assignedName:"",actualDate:"2026-12-15",actualHm:9750,actualMechanicName:"",actualEmployeeId:null,sourceEventId:1,note:"",verifiedAt:"2026-12-15T01:00:00Z",verifiedByName:"QA"};
const row=(events:EventRec[],records:PsRecord[]=[base],u=unit,today="2026-12-25")=>buildPsRows([u],[category],events,records,today)[0];
test("PS milestones classify the highest service tier",()=>{
 assert.deepEqual([250,500,750,1000,1250,1500,1750,2000,10000,10250].map(psIntervalAt),[250,500,250,1000,250,500,250,2000,2000,250]);
 assert.equal(psIntervalAt(6132),null);assert.equal(psIntervalAt(0),null);
 assert.equal(psFromWork(" PS 2000 "),2000);assert.equal(psFromWork("PS 2000 - BACKLOG"),null);
 assert.equal(suggestMilestone(10032,2000),10000);
});
test("historic part replacement is a candidate, never a confirmed PS",()=>{
 const result=row([ev(9750,"2026-12-15",1,"PS 250")],[]);
 assert.equal(result.status,"baseline");assert.equal(result.last,null);assert.equal(result.next,null);assert.equal(result.candidate?.id,1);
});
test("uses explicitly confirmed nominal PS and actual HM for planning",()=>{
 const result=row([ev(9750,"2026-12-15"),ev(9850,"2026-12-25",2)]);
 assert.equal(result.next,10000);assert.equal(result.interval,2000);assert.equal(result.remaining,150);assert.equal(result.estimate,"2027-01-04");assert.equal(result.avg,15);
 assert.equal(result.status,"upcoming");
});
test("does not jump over overdue PS after HM increases",()=>{
 const result=row([ev(9750,"2026-11-15"),ev(10555,"2026-12-25",2)],[{...base,actualDate:"2026-11-15"}]);
 assert.equal(result.next,10000);assert.equal(result.remaining,-555);assert.equal(result.status,"overdue");assert.equal(result.estimate,null);
});
test("pending verification never advances the milestone",()=>{
 const pending:PsRecord={...base,id:2,kind:"service",milestone:10000,state:"pending",actualHm:10015,actualDate:"2026-12-25",sourceEventId:null,verifiedAt:null};
 const earlier={...base,actualDate:"2026-12-13"};
 const result=row([ev(9750,"2026-12-13"),ev(10015,"2026-12-25",2)],[earlier,pending]);
 assert.equal(result.next,10000);assert.equal(result.remaining,-15);assert.equal(result.status,"pending");
 const verified:PsRecord={...pending,state:"verified",sourceEventId:2,verifiedAt:"2026-12-25T01:00:00Z"};
 const closed=row([ev(9750,"2026-12-13"),ev(10015,"2026-12-25",2)],[earlier,verified]);
 assert.equal(closed.next,10250);assert.equal(closed.last?.id,2);assert.equal(closed.remaining,235);
});
test("stale HM and forecast dates never claim actual overdue",()=>{
 const result=row([ev(9750,"2026-12-15")]);
 assert.equal(result.status,"hm");assert.equal(result.remaining,250);
 const result2=row([ev(9750,"2026-12-09"),ev(9995,"2026-12-20",2)],[{...base,actualDate:"2026-12-09"}]);
 assert.equal(result2.status,"hm");assert.equal(result2.estimatedPast,true);assert.equal(result2.remaining,5);
});
test("inconsistent HM is flagged and not used for estimate",()=>{
 const result=row([ev(9750,"2026-12-15"),ev(9900,"2026-12-24",2),ev(9800,"2026-12-25",3)]);
 assert.equal(result.status,"hm");assert.equal(result.remaining,null);assert.equal(result.estimate,null);
 assert.equal(result.hmIssue,"HM turun dari riwayat");
 const mismatch=row([ev(9750,"2026-12-15"),ev(9800,"2026-12-25",2),ev(9810,"2026-12-25",3)]);
 assert.equal(mismatch.hmIssue,"HM tanggal sama berbeda");
});
test("uses unit reference then category; rejects invalid rates, ignores future readings",()=>{
 const result=row([ev(9850,"2026-12-25"),ev(15000,"2027-01-01",2)],[base],{...unit,avgOverride:null});
 assert.equal(result.hm,9850);assert.equal(result.avg,10);assert.equal(result.estimate,"2027-01-09");
 assert.equal(row([ev(9850,"2026-12-25")],[base],{...unit,avgOverride:26}).avg,10);
 assert.equal(buildPsRows([{...unit,status:"Nonaktif"}],[category],[],[],"2026-12-25").length,0);
});

test("usulan acuan mengisi target dan aktual dari PS terbaru tanpa konfirmasi otomatis",()=>{
 const events=[ev(9750,"2026-12-01",1,"PS 250"),ev(10032,"2026-12-15",2,"PS 2000"),ev(10032,"2026-12-15",3,"PS 2000"),ev(10100,"2026-12-25",4)];
 const expected={cn:unit.cn,sourceEventId:3,actualDate:"2026-12-15",actualHm:10032,milestone:10000};
 assert.deepEqual(proposePsBaseline(unit.cn,events,"2026-12-25"),expected);
 const result=row(events,[]);
 assert.deepEqual(result.baselineProposal,expected);assert.equal(result.status,"baseline");assert.equal(result.next,null);
 assert.equal(row(events,[{...base,milestone:10000,actualHm:10032}]).baselineProposal,null);
 assert.ok(samePsBaselineProposal(expected,expected));
 assert.ok(!samePsBaselineProposal(expected,{...expected,actualHm:10033}));
 assert.ok(!samePsBaselineProposal(expected,{...expected,sourceEventId:2}));
 assert.equal(PS_BASELINE_BATCH_LIMIT,50);
});
test("usulan massal tidak mengira nominal yang jauh, catatan bertentangan, atau data tanpa PS",()=>{
 const today="2026-12-25", proposal=(e:EventRec[])=>proposePsBaseline(unit.cn,e,today);
 assert.equal(proposal([ev(12750,"2026-12-15",1,"PS 500")]),null);
 assert.equal(proposal([ev(10125,"2026-12-15",1,"PS 2000")]),null);
 assert.equal(proposal([ev(10032,"2026-12-15",1,"PS 2000"),ev(10032,"2026-12-15",2,"PS 500")]),null);
 assert.equal(proposal([ev(10032,"2026-12-15",1,"PS 2000"),ev(10033,"2026-12-15",2,"PS 2000")]),null);
 assert.equal(proposal([ev(10032,"2026-12-15",1,"PS 2000"),{...ev(10250,"2026-12-18",2,"PS 250"),hm:null}]),null);
 assert.equal(proposal([ev(10032,"2026-12-15",1,"PS 2000"),ev(9900,"2026-12-20",2)]),null);
 assert.equal(proposal([ev(10032,"2026-12-15",1,"PS 2000 - BACKLOG")]),null);
 assert.equal(proposal([ev(10000,"2026-12-26",1,"PS 2000")]),null);
 assert.equal(proposal([{...ev(10000,"2026-12-15",1,"PS 2000"),cn:"OTHER"}]),null);
 assert.equal(proposal([ev(10000,"2026-02-30",1,"PS 2000")]),null);
});

test("realisasi PS 250 pada 2700 HM tidak melompati target 2500",()=>{
 const baseline:PsRecord={...base,milestone:2000,actualHm:2000,actualDate:"2026-11-20"};
 const verified:PsRecord={...baseline,id:2,kind:"service",milestone:2250,actualHm:2700,actualDate:"2026-12-25",sourceEventId:2};
 const result=row([ev(2000,"2026-11-20"),ev(2700,"2026-12-25",2,"PS 250")],[baseline,verified]);
 assert.equal(result.next,2500);assert.equal(result.interval,500);assert.equal(result.remaining,-200);assert.equal(result.status,"overdue");
});
test("PS susulan only follows a higher nominal tier covering smaller milestones",()=>{
 assert.deepEqual(psCatchUpTargets(2250,2700),[2500]);
 assert.deepEqual(psCatchUpTargets(2250,2750),[2500]);
 assert.deepEqual(psCatchUpTargets(2250,4000),[2500,3000,4000]);
 assert.deepEqual(psCatchUpTargets(2000,4000),[]);
 assert.deepEqual(psCatchUpTargets(2250,2400),[]);
 assert.deepEqual(psCatchUpCovered(2250,2500),[2250]);
 assert.deepEqual(psCatchUpCovered(2250,3000),[2250,2500,2750]);
 assert.deepEqual(psCatchUpCovered(2250,2750),[]);
});
test("confirmed higher PS advances only on review; original nominal and schedule remain",()=>{
 const baseline:PsRecord={...base,milestone:2000,actualHm:2000,actualDate:"2026-11-20"};
 const pending:PsRecord={...baseline,id:2,kind:"service",milestone:2250,actualTargetHm:2500,catchUpReason:"PS500 benar-benar selesai",plannedDate:"2026-12-20",state:"pending",actualHm:2700,actualDate:"2026-12-25",sourceEventId:2,verifiedAt:null};
 const readings=[ev(2000,"2026-11-20"),ev(2700,"2026-12-25",2,"PS 500")];
 const pendingRow=row(readings,[baseline,pending]);assert.equal(pendingRow.next,2250);assert.equal(pendingRow.remaining,-450);assert.equal(pendingRow.status,"pending");
 const verified:PsRecord={...pending,state:"verified",verifiedAt:"2026-12-25T02:00:00Z"};
 const final=row(readings,[baseline,verified]);assert.equal(final.next,2750);assert.equal(final.interval,250);assert.equal(final.remaining,50);assert.equal(final.status,"upcoming");assert.equal(final.last?.milestone,2250);assert.equal(final.last?.plannedDate,"2026-12-20");assert.equal(psActualMilestone(final.last!),2500);
 const corrected=row(readings,[baseline,{...pending,state:"planned",actualTargetHm:null,catchUpReason:"",actualHm:null,actualDate:null,sourceEventId:null}]);assert.equal(corrected.next,2250);
});

test("PS susulan source evidence rejects HM-only, wrong PS tier, wrong unit/date/HM and backlog",()=>{
 const good=ev(2700,"2026-12-25",2,"PS 500");
 const check=(event:EventRec|null)=>psCatchUpEvidenceMatches(event,unit.cn,"2026-12-25",2700,2500);
 assert.ok(check(good));
 for(const bad of [null,ev(2700,"2026-12-25"),ev(2700,"2026-12-25",2,"PS 250"),ev(2700,"2026-12-25",2,"PS 500 - BACKLOG"),{...good,cn:"OTHER"},{...good,tanggal:"2026-12-24"},{...good,hm:2699}])assert.equal(check(bad),false);
});

test("PS catch-up migration preserves old schedules and guards new state",async()=>{
 const db=new PGlite();
 try{
   await db.waitReady;
   await db.exec(`create table sites(id integer primary key);create table units(site_id integer,cn_unit text,primary key(site_id,cn_unit));
     create table employees(id bigint primary key);create table events(id integer primary key);create table "user"(id text primary key);
     insert into sites values(1);insert into units values(1,'QA');insert into events values(1),(2);`);
   await db.exec(readFileSync(new URL("../../migrations/0023_ps_service_plans.sql",import.meta.url),"utf8"));
   await db.exec(`insert into ps_service_plans(site_id,cn_unit,milestone_hm,kind,state,actual_date,actual_hm,source_event_id,verified_at)
     values(1,'QA',2000,'baseline','verified','2026-12-15',2000,1,now());
     insert into ps_service_plans(site_id,cn_unit,milestone_hm,state,planned_date) values(1,'QA',2250,'planned','2026-12-20');`);
   await db.exec(readFileSync(new URL("../../migrations/0028_ps_catch_up.sql",import.meta.url),"utf8"));
   const prior=await db.query<{milestone_hm:number;actual_target_hm:number|null;planned_date:Date}>("select milestone_hm,actual_target_hm,planned_date from ps_service_plans where milestone_hm=2250");
   assert.equal(prior.rows[0].actual_target_hm,null);assert.equal(prior.rows[0].milestone_hm,2250);
   assert.equal(prior.rows[0].planned_date.toISOString().slice(0,10),"2026-12-20");
   await assert.rejects(db.query("update ps_service_plans set actual_target_hm=2500,catch_up_reason='invalid' where milestone_hm=2250"),/constraint/);
   await db.exec(`update ps_service_plans set state='pending',actual_hm=2700,actual_date='2026-12-25',source_event_id=2 where milestone_hm=2250`);
   await assert.rejects(db.query("update ps_service_plans set actual_target_hm=2750,catch_up_reason='invalid' where milestone_hm=2250"),/constraint/);
   await assert.rejects(db.query("update ps_service_plans set actual_target_hm=2500 where milestone_hm=2250"),/constraint/);
   await db.exec(`update ps_service_plans set actual_target_hm=2500,catch_up_reason='PS 500 dilakukan' where milestone_hm=2250;
     update ps_service_plans set state='verified',verified_at=now() where milestone_hm=2250`);
   const done=await db.query<{milestone_hm:number;actual_target_hm:number;planned_date:Date;catch_up_reason:string}>("select milestone_hm,actual_target_hm,planned_date,catch_up_reason from ps_service_plans where milestone_hm=2250");
   assert.deepEqual([done.rows[0].milestone_hm,done.rows[0].actual_target_hm,done.rows[0].planned_date.toISOString().slice(0,10),done.rows[0].catch_up_reason],[2250,2500,"2026-12-20","PS 500 dilakukan"]);
 }finally{await db.close();}
});


test("acuan distinguishes an empty unit, non-PS HM/part history, and ambiguous PS",()=>{
 const result=(events:EventRec[])=>row(events,[]);
 assert.equal(result([]).baselineHistoryState,"empty");
 assert.equal(PS_BASELINE_HISTORY_LABEL.empty,"Belum ada riwayat HM/part");
 assert.equal(result([ev(9000,"2026-12-15")]).baselineHistoryState,"no-ps");
 assert.equal(result([{...ev(9000,"2026-12-15",1,"AC PANAS"),hm:null}]).baselineHistoryState,"no-ps");
 assert.equal(PS_BASELINE_HISTORY_LABEL["no-ps"],"Belum ada catatan PS");
 assert.equal(result([ev(9000,"2026-02-30")]).baselineHistoryState,"check-history");
 assert.equal(result([ev(9000,"2026-02-30",1,"PS 1000")]).baselineHistoryState,"check-ps");
 assert.equal(result([ev(9000,"2026-12-15",1,"PS 1000 - BACKLOG")]).baselineHistoryState,"check-ps");
 assert.equal(result([ev(9000,"2026-12-15",1,"PS 1 (250 HM)")]).baselineHistoryState,"check-ps");
 assert.equal(result([ev(12750,"2026-12-15",1,"PS 500")]).baselineHistoryState,"check-ps");
 assert.equal(result([ev(10032,"2026-12-15",1,"PS 2000")]).baselineHistoryState,"proposal");
 const laterAmbiguous=[ev(10032,"2026-12-15",1,"PS 2000"),{...ev(10250,"2026-12-16",2,"PS 250"),workCategory:null}];
 assert.equal(result(laterAmbiguous).baselineProposal,null);
 assert.equal(result(laterAmbiguous).baselineHistoryState,"check-ps");
});
test("preview shows fixed nominal PS cycle and remaining from reliable current meter",()=>{
 const model={nominal:12750,actualHm:12765,actualDate:"2026-12-15",latestHm:12800,latestDate:"2026-12-25",today:"2026-12-25",hmIssue:null,events:[ev(12765,"2026-12-15"),ev(12800,"2026-12-25",2)]};
 const p=previewPsBaseline(model)!;
 assert.deepEqual([p.last,p.lastInterval,p.next,p.nextInterval,p.basisHm,p.remaining,p.basis],[12750,250,13000,1000,12800,200,"latest"]);
 const overdue=previewPsBaseline({...model,nominal:2250,actualHm:2700,latestHm:null,latestDate:null,events:[]})!;
 assert.deepEqual([overdue.next,overdue.nextInterval,overdue.remaining,overdue.basis],[2500,500,-200,"draft"]);
 const newer=previewPsBaseline({...model,actualHm:12805,actualDate:"2026-12-25",latestHm:12800,latestDate:"2026-12-24",events:[ev(12800,"2026-12-24")]})!;
 assert.equal(newer.basis,"draft");assert.equal(newer.remaining,195);
 assert.equal(previewPsBaseline({...model,actualHm:null,latestHm:null,latestDate:null,events:[]})!.remaining,null);
 assert.equal(previewPsBaseline({...model,nominal:6132}),null);
 assert.equal(previewPsBaseline({...model,nominal:0,actualHm:0,latestHm:null,latestDate:null,events:[]})!.next,250);
 assert.match(previewPsBaseline({...model,nominal:0,actualHm:1})!.issue??"",/Awal unit/);
 assert.equal(previewPsBaseline({...model,actualDate:"2026-12-26"})!.remaining,null);
 assert.equal(previewPsBaseline({...model,actualHm:13000})!.remaining,null);
 assert.equal(previewPsBaseline({...model,hmIssue:"HM turun dari riwayat"})!.remaining,null);
});


test("Planning HM raw inputs cannot silently change negative, decimal, or grouped values",()=>{
 for(const raw of ["-50","12,5","12.5","1.000","1e3","50-"," +50","-0"]){
   assert.deepEqual(parseStrictInteger(raw,{max:999999999}),{kind:"invalid",value:null},raw);
 }
 assert.deepEqual(parseStrictInteger("0",{max:999999999}),{kind:"valid",value:0});
 assert.deepEqual(parseStrictInteger("12500",{max:999999750}),{kind:"valid",value:12500});
 assert.deepEqual(parseStrictInteger("",{max:999999999}),{kind:"empty",value:null});
 for(const schema of [psNominalHmSchema,psActualHmSchema]){
   for(const invalid of [-50,12.5,NaN,Infinity,"-50","12,5","12.5","500",null])assert.equal(schema.safeParse(invalid).success,false,String(invalid));
   for(const valid of [0,250,12500])assert.equal(schema.safeParse(valid).success,true,String(valid));
 }
 assert.equal(psNominalHmSchema.safeParse(999999751).success,false);
 assert.equal(psActualHmSchema.safeParse(1000000000).success,false);
});

test("Planning cannot save an empty new or existing plan unless clearing an existing plan explicitly",()=>{
 assert.match(psScheduleIssue(false,null,null)??"",/Isi tanggal atau mekanik/);
 assert.match(psScheduleIssue(true,null,null)??"",/Hapus rencana/);
 assert.match(psScheduleIssue(false,null,null,true)??"",/Tidak ada rencana/);
 assert.match(psScheduleIssue(true,"2026-12-25",null,true)??"",/kosong/);
 assert.match(psScheduleIssue(true,null,1,true)??"",/kosong/);
 assert.equal(psScheduleIssue(true,null,null,true),null);
 assert.equal(psScheduleIssue(false,"2026-12-25",null),null);
 assert.equal(psScheduleIssue(false,null,1),null);
 assert.equal(psScheduleIssue(true,"2026-12-25",1),null);
});
test("Planning labels the actual HM/day calculation source without changing estimates",()=>{
 const events=[ev(9850,"2026-12-25")];
 const direct=row(events);assert.deepEqual([direct.avg,direct.avgSource,direct.estimate],[15,"unit","2027-01-04"]);
 const fallback=row(events,[base],{...unit,avgOverride:null});
 assert.deepEqual([fallback.avg,fallback.avgSource,fallback.estimate],[10,"category","2027-01-09"]);
 const invalidOverride=row(events,[base],{...unit,avgOverride:26});
 assert.deepEqual([invalidOverride.avg,invalidOverride.avgSource,invalidOverride.estimate],[10,"category","2027-01-09"]);
 const unavailable=buildPsRows([{...unit,avgOverride:null}],[{...category,avgHmHari:0}],events,[base],"2026-12-25")[0];
 assert.deepEqual([unavailable.avg,unavailable.avgSource,unavailable.estimate],[null,"unavailable",null]);
 assert.equal(unavailable.remaining,150);
 assert.deepEqual(PS_AVG_SOURCE_LABEL,{unit:"Unit (manual)",category:"Kategori",unavailable:"Belum ada acuan"});
});

test("legacy implausible meter cannot set overdue, and suspicious PS cannot become baseline",()=>{
 const start={...base,milestone:1000,actualHm:1000,actualDate:"2026-12-01"};
 const events=[ev(1000,"2026-12-01",1),ev(9000,"2026-12-20",2,"PS 1000")];
 const result=row(events,[start]);
 assert.equal(result.hm,9000);assert.equal(result.last?.id,start.id);assert.equal(result.next,1250);
 assert.equal(result.status,"hm");assert.equal(result.remaining,null);assert.equal(result.estimate,null);assert.match(result.hmIssue??"",/Kenaikan HM tidak wajar/);
 assert.equal(proposePsBaseline(unit.cn,events,"2026-12-25"),null);
});
