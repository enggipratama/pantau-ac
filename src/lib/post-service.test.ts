import assert from "node:assert/strict";
import { test } from "node:test";
import { renderReportHtml } from "@/lib/monthly-report";
import type { EventRec } from "@/lib/engine";
import { buildLifetimeIntervals, replacementHistoryRows, lifetimeEvidence, lifetimeSignature, evaluationRows, needsEvaluation, isScheduledEarly, type PostServiceReview } from "@/lib/post-service";
const today="2026-12-25";
const component={nama:"COMPRESSOR",spoHm:6000};
const event=(id:number,date:string,hm:number|null,part:string|null="COMPRESSOR",cn="U1",work:string|null="AC PANAS"):EventRec=>({id,cn,tanggal:date,hm,komponen:part,problem:work,jenis:part?"GANTI KOMPONEN":"UPDATE HM"});
const initial=event(1,"2025-12-15",10000),replacement=event(2,"2026-12-15",10500);
const intervals=(events:EventRec[],target=6000)=>buildLifetimeIntervals(events,[{...component,spoHm:target}],today);
test("actual lifetime is consecutive same-unit same-part meter difference, not estimate",()=>{
  const rows=intervals([replacement,initial,event(3,"2026-12-25",10600,null)]);
  assert.equal(rows.length,1);assert.equal(rows[0].lifetimeHm,500);assert.equal(rows[0].targetHm,6000);assert.equal(rows[0].percent,500/6000*100);assert.equal(rows[0].status,"early");
  assert.equal(rows[0].installed.id,1);assert.equal(rows[0].replaced.id,2);
});
test("no interval for first installation, different unit, or different component",()=>{
  assert.equal(intervals([initial,event(2,"2026-12-15",10500,"COMPRESSOR","U2"),event(3,"2026-12-15",10500,"DRIER")]).length,0);
});
test("scheduled early replacement is distinguished from explicit breakdown",()=>{
  const [r]=intervals([initial,{...replacement,problem:"PS 2000 - BACKLOG"}]);
  assert.equal(r.status,"early");assert.equal(r.work,"scheduled");
  assert.equal(intervals([initial,{...replacement,problem:"TEMUAN PI"}])[0].work,"unknown");
  assert.equal(intervals([initial,replacement])[0].work,"breakdown");
});
test("exact and exceeded target do not trigger early evaluation; zero actual HM is valid",()=>{
  assert.equal(intervals([initial,{...replacement,hm:16000}])[0].status,"target");
  assert.equal(intervals([initial,{...replacement,hm:17000}])[0].status,"target");
  const zero=intervals([initial,{...replacement,hm:10000}])[0];assert.equal(zero.status,"early");assert.equal(zero.percent,0);
});
test("missing recorded HM never bridges through an intermediate replacement",()=>{
  const rows=intervals([initial,event(3,"2026-12-01",null),replacement]);
  assert.equal(rows.length,2);assert.ok(rows.every(r=>r.status==="invalid"&&r.lifetimeHm===null));
});
test("same day duplicate blocks adjacent pair rather than multiplying cases",()=>{
  const rows=intervals([initial,{...initial,id:3},replacement,event(4,"2026-12-20",10600)]);
  assert.equal(rows.length,2);assert.equal(rows.find(r=>r.replaced.id===2)?.issue,"Catatan part ganda di tanggal sama");
  assert.equal(rows.find(r=>r.replaced.id===4)?.status,"early");
});
test("meter inconsistencies within interval cannot trigger premature replacement",()=>{
  assert.equal(intervals([initial,{...replacement,hm:9999}])[0].issue,"HM ganti turun");
  assert.equal(intervals([initial,event(3,"2026-12-01",10030,null),event(4,"2026-12-02",10010,null),replacement])[0].issue,"HM unit tidak konsisten");
  assert.equal(intervals([initial,event(3,"2026-12-15",10501,null),replacement])[0].issue,"HM unit tidak konsisten");
  assert.equal(intervals([initial,replacement,event(3,"2026-12-20",10000,null)])[0].status,"early");
});
test("missing target is not premature; keep actual HM; ignore future work",()=>{
  const [r]=intervals([initial,replacement],0);assert.equal(r.status,"invalid");assert.equal(r.lifetimeHm,500);assert.equal(r.percent,null);
  assert.equal(intervals([initial,event(3,"2026-12-26",10600)]).length,0);
});
test("saved evidence changes when master target, source, or classification changes",()=>{
  const early=intervals([initial,replacement])[0],evidence=lifetimeEvidence(early)!;
  const saved:PostServiceReview={id:1,cn:"U1",replacementId:2,evidence,state:"done",outcome:"failure",cause:"Diperiksa",action:"Perbaikan",verification:"Selesai",reason:"",revision:1,closedDate:today,updatedAt:today};
  assert.equal(evaluationRows([early],[saved])[0].status,"done");
  assert.equal(evaluationRows(intervals([initial,replacement],7000),[saved])[0].status,"changed");
  assert.equal(evaluationRows(intervals([initial,{...replacement,problem:"PS 250"}]),[saved])[0].status,"changed");
  assert.equal(evaluationRows(intervals([initial,replacement],400),[saved])[0].status,"changed");
  assert.equal(evaluationRows([], [saved])[0].status,"changed");
  assert.equal(evaluationRows([], [{...saved,state:"cancelled"}])[0].status,"cancelled");
  assert.ok(needsEvaluation(evaluationRows([], [saved])[0]));
  assert.equal(lifetimeSignature(evidence),lifetimeSignature({targetHm:evidence.targetHm,replaced:evidence.replaced,installed:evidence.installed,component:evidence.component}));
});
test("new review count includes only early valid records; inadequate data kept separately",()=>{
  const all=intervals([initial,replacement,event(3,"2026-12-20",null)]);
  const rows=evaluationRows(all,[]);
  assert.equal(rows.filter(needsEvaluation).length,1);assert.equal(rows.filter(r=>r.status==="invalid").length,1);
  assert.equal(evaluationRows(intervals([initial,{...replacement,hm:16000}]),[]).length,0);
});

test("scheduled below-target replacement remains visible without obligatory evaluation",()=>{
 const planned=intervals([initial,{...replacement,hm:14500,problem:"PS 500"}])[0];
 assert.equal(planned.percent,75);assert.equal(planned.status,"early");assert.ok(isScheduledEarly(planned));
 const [plannedRow]=evaluationRows([planned],[]);
 assert.equal(plannedRow.status,"scheduled");assert.equal(needsEvaluation(plannedRow),false);
 assert.equal(lifetimeEvidence(planned)?.targetHm,6000);
 const [unknown]=evaluationRows(intervals([initial,{...replacement,problem:"TEMUAN PI"}]),[]);
 assert.equal(unknown.status,"new");assert.ok(needsEvaluation(unknown));
 const [breakdown]=evaluationRows(intervals([initial,{...replacement,hm:15999,problem:"AC PANAS"}]),[]);
 assert.equal(breakdown.status,"new");assert.ok(needsEvaluation(breakdown));
});
test("pre-existing scheduled investigations are preserved for audit, not silently cancelled",()=>{
 const planned=intervals([initial,{...replacement,problem:"PS 250"}])[0],evidence=lifetimeEvidence(planned)!;
 const existing:PostServiceReview={id:1,cn:"U1",replacementId:2,evidence,state:"open",outcome:"planned",cause:"Rencana PS",action:"Ganti",verification:"",reason:"",revision:1,closedDate:null,updatedAt:today};
 const [saved]=evaluationRows([planned],[existing]);
 assert.equal(saved.status,"open");assert.equal(saved.review?.cause,"Rencana PS");
 assert.ok(needsEvaluation(saved));assert.ok(isScheduledEarly(saved.interval));
 const [done]=evaluationRows([planned],[{...existing,state:"done",verification:"Selesai",closedDate:today}]);
 assert.equal(done.status,"done");assert.ok(!needsEvaluation(done));
});


test("unreasonable HM trajectory invalidates a completed lifetime in every history view",()=>{
  const a=event(10,"2026-11-01",1000), b=event(11,"2026-11-10",9000,null), c=event(12,"2026-12-01",9500);
  const [interval]=intervals([a,b,c]);
  assert.equal(interval.lifetimeHm,null);
  assert.equal(interval.percent,null);
  assert.equal(interval.issue,"Kenaikan HM tidak wajar");
  const history=replacementHistoryRows([a,b,c],[component],today);
  assert.equal(history[0].interval?.issue,interval.issue);
  assert.equal(history[0].lifetime,null);
  assert.equal(history[0].achievement,null);
});
test("history does not reinterpret missing target as missing actual HM",()=>{
  const rows=replacementHistoryRows([initial,replacement],[{...component,spoHm:0}],today);
  assert.equal(rows[0].lifetime,500);
  assert.equal(rows[0].achievement,null);
  assert.equal(rows[0].spo,null);
  assert.equal(rows[0].interval?.installed.id,1);
  assert.equal(rows[1].lifetime,null);
});
test("PDF renderer uses the supplied report tables exactly, escapes text and keeps zeros",()=>{
  const tables=[{name:"LIFETIME",headers:["JENIS PEKERJAAN","HM","TARGET"],rows:[["PI <script>",0,null]]},{name:"CATAT HM",headers:["ID"],rows:[[123]]}];
  const html=renderReportHtml(tables);
  assert.match(html,/<h2>LIFETIME<\/h2>/);
  assert.match(html,/<td>PI &lt;script&gt;<\/td><td>0<\/td><td>—<\/td>/);
  assert.match(html,/<h2>CATAT HM<\/h2>/);
  assert.match(html,/<td>123<\/td>/);
  assert.ok(!html.includes("<script>"));
});
