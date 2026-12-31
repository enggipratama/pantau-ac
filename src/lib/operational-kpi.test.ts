import assert from "node:assert/strict";
import {test} from "node:test";
import {buildOperationalKpis,kpiMonths,kpiPeriod,emptyKpiSources,type KpiSources,type KpiPs,type KpiBacklog,type KpiKey} from "@/lib/operational-kpi";
import type {ComponentRec,EventRec,UnitRec} from "@/lib/engine";
const today="2026-12-26",unit=(cn:string):UnitRec=>({cn,model:"",eqType:"",kategori:"DT",site:"S",section:"HAJU",status:"Aktif",avgOverride:null});
const units=[unit("A"),unit("B")];
const components:ComponentRec[]=[{id:1,nama:"BELT",spoHm:1000,brand:"",status:"Aktif"},{id:2,nama:"COMP",spoHm:6000,brand:"",status:"Aktif"}];
const event=(id:number,cn:string,tanggal:string,hm:number|null,komponen:string|null="BELT",problem:string|null="AC PANAS"):EventRec=>({id,cn,tanggal,hm,komponen,problem,jenis:komponen===null?"UPDATE HM":"GANTI KOMPONEN"});
const ps=(id:number,override:Partial<KpiPs>={}):KpiPs=>({id,cn:"A",kind:"service",state:"verified",milestone:12500,plannedDate:"2026-12-10",actualDate:"2026-12-09",actualHm:12510,sourceEventId:id,...override});
const backlog=(id:number,override:Partial<KpiBacklog>={}):KpiBacklog=>({id,cn:"A",component:"BELT",workStatus:"open",procurementStatus:"new",targetDate:"2026-12-20",qtyNeeded:2,qtyReceived:0,unitName:"pcs",...override});
const sources:KpiSources={ps:[],backlogs:[],mechanics:[]};
const calc=(events:EventRec[]=[],s:Partial<KpiSources>={},month="2026-12",scope=units)=>buildOperationalKpis({units:scope,events,components,today,month,sources:{...sources,...s}});
const metric=(data:ReturnType<typeof calc>,key:KpiKey)=>[...data.monthly,...data.backlog].find(m=>m.key===key)!;
test("month ends at today or actual last day; future month falls back",()=>{assert.equal(kpiPeriod("2026-12",today).end,today);assert.equal(kpiPeriod("2026-11",today).end,"2026-11-30");assert.equal(kpiPeriod("2024-02",today).end,"2024-02-29");assert.equal(kpiPeriod("2027-01",today).month,"2026-12");});
test("month options include history and blank recent months, no future",()=>{const m=kpiMonths(today,[event(1,"A","2024-09-10",100),event(2,"A","2027-01-10",100)],sources);assert.ok(m.includes("2024-09")&&m.includes("2026-02"));assert.ok(!m.includes("2027-01"));});
test("PS KPI uses due schedule cohort, actual verified dates, no baseline/future/pending completion",()=>{const data=calc([],{ps:[ps(1),ps(2,{milestone:12750,actualDate:"2026-12-12"}),ps(3,{milestone:13000,state:"pending"}),ps(4,{milestone:13250,state:"planned",plannedDate:"2026-12-28",actualDate:null}),ps(5,{kind:"baseline"}),ps(6,{cn:"C"}),ps(7,{milestone:13500,plannedDate:null}),ps(8,{milestone:13750,actualDate:"2026-12-28",plannedDate:"2026-12-20"})]});assert.equal(metric(data,"psAchievement").value,50);assert.match(metric(data,"psAchievement").definition,/1 PS tepat waktu/);assert.equal(metric(data,"psAchievement").rows.length,4);assert.equal(metric(data,"psDone").value,3);assert.match(metric(data,"psDone").definition,/1 PS tanpa jadwal/);});
test("historical PS completed after period remains late/uncompleted in due cohort",()=>{const p=ps(1,{plannedDate:"2026-11-20",actualDate:"2026-12-02"});const nov=calc([],{ps:[p]},"2026-11");assert.equal(metric(nov,"psAchievement").value,0);assert.equal(metric(nov,"psDone").value,0);assert.equal(metric(nov,"psAchievement").rows[0].note,"Selesai setelah periode");assert.equal(metric(calc([],{ps:[p]}),"psDone").value,1);});
test("early PS before selected month on schedule counts as on-time cohort but not monthly actual",()=>{const r=calc([],{ps:[ps(1,{actualDate:"2026-11-29",plannedDate:"2026-12-02"})]});assert.equal(metric(r,"psAchievement").value,100);assert.equal(metric(r,"psDone").value,0);});
test("no due schedule is undefined percent, not zero achievement; missing sources differ from true zero",()=>{const r=calc();assert.equal(metric(r,"psAchievement").value,null);assert.equal(metric(r,"psDone").value,0);const u=calc([],emptyKpiSources);assert.equal(metric(u,"psDone").value,null);assert.equal(metric(u,"mechanic").value,null);assert.equal(metric(u,"backlog").value,null);assert.ok(metric(u,"psDone").unavailable);});
test("breakdown count units unique and repeat by distinct dates, not parts, excludes routine and future",()=>{const r=calc([event(1,"A","2026-12-01",100),event(2,"A","2026-12-01",100,"COMP"),event(3,"A","2026-12-15",200),event(4,"B","2026-12-12",100,"BELT","PS 250"),event(5,"B","2026-12-27",100),event(6,"C","2026-12-12",100)]);assert.equal(metric(r,"breakdown").value,1);assert.match(metric(r,"breakdown").hint,/3 catatan pekerjaan/);assert.equal(metric(r,"repeat").value,1);assert.match(metric(r,"repeat").rows[0].meta,/2 hari/);});
test("repeat uses trailing 30 calendar days as of period end, crosses month boundary",()=>{const r=calc([event(1,"A","2026-11-29",100),event(2,"A","2026-12-20",200)]);assert.equal(metric(r,"repeat").value,1);assert.equal(metric(r,"breakdown").value,1);const prev=calc([event(1,"A","2026-11-01",100),event(2,"A","2026-12-20",200)],{},"2026-11");assert.equal(metric(prev,"repeat").value,0);});
test("lifetime ratio uses completed actual intervals ending in period with prior-month installation",()=>{const r=calc([event(1,"A","2026-11-01",1000),event(2,"A","2026-12-01",1500),event(3,"B","2026-09-29",1000),event(4,"B","2026-12-02",2500)]);assert.equal(metric(r,"lifetime").value,100);assert.equal(metric(r,"lifetime").rows.length,2);assert.match(metric(r,"lifetime").definition,/1 interval < target/);});
test("missing first install and invalid HM pair never inflate lifetime KPI",()=>{const r=calc([event(1,"A","2026-11-01",null),event(2,"A","2026-12-01",500),event(3,"B","2026-12-02",1500)]);assert.equal(metric(r,"lifetime").value,null);assert.equal(metric(r,"lifetime").rows.length,1);assert.equal(metric(r,"lifetime").rows[0].note,"Tidak dihitung");});
test("mechanic identities, shared work and duplicate links counted accurately; raw name excluded",()=>{const r=calc([event(1,"A","2026-12-01",100),event(2,"A","2026-12-02",120),event(3,"B","2026-12-02",150),event(4,"B","2026-12-04",180,null,null),event(5,"A","2026-11-02",90)],{mechanics:[{employeeId:1,name:"Sama",eventId:1},{employeeId:1,name:"Sama",eventId:1},{employeeId:2,name:"Sama",eventId:1},{employeeId:1,name:"Sama",eventId:2},{employeeId:1,name:"Sama",eventId:4},{employeeId:1,name:"Sama",eventId:5}]});const m=metric(r,"mechanic");assert.equal(m.value,2);assert.equal(m.hint,"2 catatan pekerjaan");assert.match(m.definition,/1 catatan belum memiliki/);assert.equal(m.rows[0].children?.length,2);assert.equal(m.rows[1].children?.length,1);});
test("backlog snapshot does not depend on period, includes active only, deadline strictly before today",()=>{const items=[backlog(1),backlog(2,{procurementStatus:"available",qtyReceived:2,targetDate:today}),backlog(3,{targetDate:null}),backlog(4,{workStatus:"done"}),backlog(5,{workStatus:"cancelled"}),backlog(6,{cn:"C"})];const r=calc([],{backlogs:items},"2026-11");assert.equal(metric(r,"backlog").value,3);assert.equal(metric(r,"backlogLate").value,1);assert.equal(metric(r,"waiting").value,2);assert.equal(metric(r,"available").value,1);});
test("all metrics are section scoped and ignore events from other current units",()=>{const r=calc([event(1,"B","2026-12-01",100),event(2,"B","2026-12-12",150)],{ps:[ps(1,{cn:"B"})],backlogs:[backlog(1,{cn:"B"})],mechanics:[{employeeId:1,name:"Tester",eventId:1}]}, "2026-12",[units[0]]);for(const key of ["psDone","breakdown","repeat","mechanic","backlog"] as KpiKey[])assert.equal(metric(r,key).value,0);assert.equal(metric(r,"psAchievement").value,null);});

test("PS susulan counts one actual service, never individual scheduled skipped completion",()=>{
 const r=calc([],{ps:[ps(1,{milestone:2250,actualTargetHm:2500,actualHm:2700})]});
 const planned=metric(r,"psAchievement"),actual=metric(r,"psDone");assert.equal(planned.value,0);assert.match(planned.rows[0].note??"",/Tercakup PS 500/);assert.equal(actual.value,1);assert.match(actual.rows[0].title,/PS 500/);assert.match(actual.rows[0].note??"",/PS susulan/);
});

test("PI without replacement counts mechanic work, not lifetime or PS completion; unplanned no-part work counts breakdown",()=>{
  const pi=event(10,"A","2026-12-05",100,null,"PI");
  const plain=event(11,"A","2026-12-06",110,null,null);
  const bd=event(12,"B","2026-12-07",120,null,"AC PANAS");
  const psHm=event(13,"A","2026-12-08",130,null,"PS 250");
  const r=calc([pi,plain,bd,psHm],{mechanics:[{employeeId:1,name:"QA",eventId:10},{employeeId:2,name:"Plain",eventId:11},{employeeId:3,name:"QA repair",eventId:12}]});
  assert.equal(metric(r,"mechanic").value,2);
  assert.equal(metric(r,"psDone").value,0);
  assert.equal(metric(r,"lifetime").value,null);
  assert.equal(metric(r,"breakdown").value,1);
  assert.match(metric(r,"mechanic").hint,/2 catatan pekerjaan/);
});

test("lifetime KPI shows valid duration without target and does not claim percentage",()=>{
  const result=buildOperationalKpis({units,events:[event(1,"A","2026-11-01",1000),event(2,"A","2026-12-01",1500)],components:[{...components[0],spoHm:0}],today,month:"2026-12",sources});
  const k=metric(result,"lifetime");
  assert.equal(k.value,null);
  assert.equal(k.rows[0].detail,"500 HM / —");
  assert.match(k.rows[0].note??"",/Umur valid/);
});
