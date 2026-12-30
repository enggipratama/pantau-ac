import assert from "node:assert/strict";
import { test } from "node:test";
import type { EventRec } from "@/lib/engine";
import { classifyWork, currentRepeats, repeatHistory, unknownWork, windowStart, flattenEvidence, evidenceSignature, evidenceChanged, type PicaCase } from "@/lib/repeat-breakdown";
const event=(id:number,date:string,problem:string|null="AC PANAS",component:string|null="COMPRESSOR",cn="A",hm:number|null=1000):EventRec=>({id,cn,tanggal:date,jenis:problem==null?"UPDATE HM":"GANTI KOMPONEN",problem,komponen:component,hm});
const today="2026-12-25";
test("only explicit breakdown work qualifies; all PS tiers and scheduled work excluded",()=>{
  for(const p of ["AC PANAS"," AC  TIDAK DINGIN ","BUS","BREAKDOWN UNSCHEDULED","AC BOCOR"])assert.equal(classifyWork(event(1,today,p)),"breakdown");
  for(const p of ["PS 250","PS 500","PS 1000","PS 2000","PS 2000 - BACKLOG","PS 2000- SCH CLEAN EVAP","SCHEDULE","SCH OVH","GOH","Periodic Inspection","Breakdown Schedule"])assert.equal(classifyWork(event(1,today,p)),"scheduled",p);
  for(const p of ["MID LIFE","TEMUAN PI","PS memo","AC PANAS?",""])assert.equal(classifyWork({...event(1,today,p),jenis:"GANTI KOMPONEN"}),"unknown",p);
  assert.equal(classifyWork({...event(1,today),jenis:"UPDATE HM",problem:null}),"ignored");
});
test("multiple part records and duplicate IDs on one date are one breakdown day",()=>{
  const e=[event(1,"2026-12-10"),event(2,"2026-12-10","AC PANAS","DRIER"),event(3,"2026-12-10","AC PANAS","COMPRESSOR")];
  assert.equal(currentRepeats(e,today).length,0);
  const [r]=currentRepeats([...e,e[0],event(4,today,"AC PANAS","compressor")],today);
  assert.equal(r.days.length,2);assert.equal(flattenEvidence(r).length,4);assert.deepEqual(r.repeatedComponents,["compressor"].map(x=>x.toUpperCase()));
});
test("30-day inclusive cutoff, no future or invalid dates",()=>{
  assert.equal(windowStart(today),"2026-11-26");
  assert.equal(windowStart("2026-01-01"),"2025-12-03");
  const rows=[event(1,"2026-11-25"),event(2,"2026-11-26"),event(3,today),event(4,"2026-12-26"),event(5,"2026-11-31")];
  const [r]=currentRepeats(rows,today);
  assert.deepEqual(r.days.map(d=>d.date),["2026-11-26",today]);
});
test("unit and component repetition are distinct",()=>{
  const rows=[event(1,"2026-12-10","AC PANAS","DRIER","B"),event(2,"2026-12-11","AC PANAS","COMPRESSOR"),event(3,today,"AC PANAS","DRIER"),event(4,today,"AC PANAS","DRIER","C")];
  const r=currentRepeats(rows,today);
  assert.equal(r.length,1);assert.equal(r[0].cn,"A");assert.deepEqual(r[0].repeatedComponents,[]);
});
test("routine work cannot trigger a repeat",()=>{
  assert.equal(currentRepeats([event(1,"2026-12-15"),event(2,today,"PS 250"),event(3,today,"GOH"),event(4,today,null)],today).length,0);
  assert.deepEqual(unknownWork([event(1,today,"GOH"),event(2,today,"PS 250"),event(3,today,"AC PANAS"),event(4,today,"TEMUAN PI")],today).map(e=>e.id),[4]);
});
test("historical repeat remains after the dashboard window expires",()=>{
  const events=[event(1,"2026-10-01"),event(2,"2026-10-15"),event(3,"2026-12-22")];
  assert.equal(currentRepeats(events,today).length,0);
  const [r]=repeatHistory(events,today);assert.equal(r.anchor,"2026-10-15");assert.equal(r.days.length,2);
});
test("PICA evidence signature detects source correction and is independent of object order",()=>{
  const events=[event(1,"2026-12-10"),event(2,today)];const [r]=repeatHistory(events,today);
  const evidence=flattenEvidence(r);
  const reordered=evidence.map(e=>({work:e.work,component:e.component,hm:e.hm,date:e.date,id:e.id})).reverse();
  assert.equal(evidenceSignature(evidence),evidenceSignature(reordered));
  const c={evidence} as PicaCase;assert.equal(evidenceChanged(c,r),false);
  assert.equal(evidenceChanged(c,repeatHistory([events[0],{...events[1],hm:1001}],today)[0]),true);
  assert.equal(evidenceChanged(c,repeatHistory([events[0],{...events[1],problem:"PS 250"}],today)[0]),true);
});
