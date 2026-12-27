import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPsRows, psFromWork, psIntervalAt, suggestMilestone, type PsRecord } from "@/lib/ps-planning";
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
 const result=row([ev(9750,"2026-12-15"),ev(10555,"2026-12-25",2)]);
 assert.equal(result.next,10000);assert.equal(result.remaining,-555);assert.equal(result.status,"overdue");assert.equal(result.estimate,null);
});
test("pending verification never advances the milestone",()=>{
 const pending:PsRecord={...base,id:2,kind:"service",milestone:10000,state:"pending",actualHm:10015,actualDate:"2026-12-25",sourceEventId:null,verifiedAt:null};
 const result=row([ev(9750,"2026-12-15"),ev(10015,"2026-12-25",2)],[base,pending]);
 assert.equal(result.next,10000);assert.equal(result.remaining,-15);assert.equal(result.status,"pending");
 const verified:PsRecord={...pending,state:"verified",sourceEventId:2,verifiedAt:"2026-12-25T01:00:00Z"};
 const closed=row([ev(9750,"2026-12-15"),ev(10015,"2026-12-25",2)],[base,verified]);
 assert.equal(closed.next,10250);assert.equal(closed.last?.id,2);assert.equal(closed.remaining,235);
});
test("stale HM and forecast dates never claim actual overdue",()=>{
 const result=row([ev(9750,"2026-12-15")]);
 assert.equal(result.status,"hm");assert.equal(result.remaining,250);
 const result2=row([ev(9750,"2026-12-15"),ev(9995,"2026-12-20",2)]);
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
