import "./ts-alias.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
const { activeUnitInstalledParts,isFuturePartForecast }=await import("../src/lib/operational-parts.ts");
const { partitionPartNeed }=await import("../src/lib/part-need.ts");
const { allYearStatus,yearStatus,namesInMonth,installedMonths,sumCounts }=await import("../src/lib/insights.ts");
const { sectionUnitSummary }=await import("../src/lib/section-unit-summary.ts");
const { operationalNotices }=await import("../src/lib/ui-notifications.ts");
const { rankWorkCategoryActivities }=await import("../src/lib/analytics.ts");
const units=[{cn:"A",status:"Aktif",section:"Section A"},{cn:"B",status:"Nonaktif",section:"Section A"}];
const today="2026-12-31";
const mk=(id,cn,status,tglPlan=null,aktif=true)=>({id,cn,status,tglPlan,aktif,tglGanti:"2026-12-01",komponen:"FILTER"});
const parts=[
  mk(1,"A","OVERDUE","2026-12-28"),mk(2,"A",null),mk(3,"A","PREPARE PART","2027-01-07"),
  mk(4,"A","CEK HM","2027-01-04"),mk(5,"A","URGENT PREPARE",today),
  mk(6,"B","OVERDUE","2026-12-20"),mk(7,"B","PREPARE PART","2027-01-09"),
  mk(8,"A","OVERDUE","2026-12-29",false),mk(9,"X","OVERDUE","2026-12-30"),
  mk(10,"A",null,"2027-01-01"),mk(11,"A","AMAN","2027-02-30"),
];

test("operational needs and forecast exclude nonactive and missing Master units, retain original records",()=>{
  const active=activeUnitInstalledParts(parts,units);
  assert.deepEqual(active.map(p=>p.id),[1,2,3,4,5,10,11]);
  assert.equal(parts.length,11);
  const result=partitionPartNeed(active,today,"2027-01-01","2027-01-31",true);
  assert.deepEqual(result.confirmed.map(p=>p.id),[1]);
  assert.deepEqual(result.waiting.map(p=>p.id),[4,5]);
  assert.deepEqual(result.future.map(p=>p.id),[3]);
  assert.deepEqual(result.unknown.map(p=>p.id),[2,10,11]);
  assert.deepEqual(active.filter(p=>isFuturePartForecast(p,today)).map(p=>p.id),[3]);
  assert.equal(Object.values(result).flat().length,active.length);
});

test("installed chart all-year/year/month include missing status with exact detail cohort totals",()=>{
  const active=activeUnitInstalledParts(parts,units);
  const yearly=allYearStatus(active,p=>p.tglGanti,true);
  const months=yearStatus(active,2026,today,p=>p.tglGanti,true);
  const byName=namesInMonth(active,"2026-12",p=>p.tglGanti,p=>p.komponen,true);
  const rows=[yearly[0],months[11],byName[0]];
  for(const row of rows){
    assert.equal(row.total,active.length);
    assert.equal(row.total,sumCounts(row)+row.unclassified);
    assert.equal(row.unclassified,2);
  }
  assert.equal(installedMonths(active,today).months.reduce((n,r)=>n+r.total,0),active.length);
  const forecast=active.filter(p=>isFuturePartForecast(p,today));
  assert.equal(allYearStatus(forecast,p=>p.tglPlan)[0].total,1);
});

test("Section summary keeps unit nonactive inventory and history, not current part tasks",()=>{
  const events=[{id:1,cn:"A",jenis:"GANTI KOMPONEN",tanggal:"2026-12-01"},{id:2,cn:"B",jenis:"UPDATE HM",tanggal:"2026-12-01"}];
  const [group]=sectionUnitSummary(units,events,parts,u=>u.section);
  assert.equal(group.active,1);
  assert.equal(group.total,2);
  assert.equal(group.installed,9);
  assert.equal(group.followUp,4);
  assert.equal(group.unknown,2);
  const inactive=group.units.find(r=>r.unit.cn==="B");
  assert.equal(inactive.installed,2);
  assert.equal(inactive.records,1);
  assert.equal(inactive.followUp,0);
  assert.equal(inactive.unknown,0);
});

test("work category ranking counts records, not unique service visits; plain HM excluded",()=>{
  const base={cn:"A",tanggal:"2026-12-01",workCategory:{label:"PS 250"},hm:100};
  const events=[
    {...base,id:1,jenis:"GANTI KOMPONEN",problem:"PS 250",komponen:"FILTER"},
    {...base,id:2,jenis:"GANTI KOMPONEN",problem:"PS 250",komponen:"BELT"},
    {...base,id:3,jenis:"UPDATE HM",problem:"PS 250",komponen:null},
    {...base,id:4,jenis:"UPDATE HM",problem:"",komponen:null}
  ];
  const ranked=rankWorkCategoryActivities(events);
  assert.equal(ranked.rows[0].n,3);
  assert.deepEqual(ranked.byName.get("PS 250").map(e=>e.id),[1,2,3]);
});

test("notification priorities and missing status reflect active-unit scope and matching link",()=>{
  const snapshot={parts,units:units.map(u=>({...u,kategori:"TRUCK",avgOverride:20})),categories:[{nama:"TRUCK",avgHmHari:20}],components:[],problems:[],events:[],today,thresholds:{prepareMonths:2,urgentMonths:1}};
  const notices=operationalNotices(snapshot);
  assert.equal(notices.find(n=>n.id==="overdue").count,1);
  assert.equal(notices.find(n=>n.id==="missing-data").count,2);
  assert.equal(notices.find(n=>n.id==="cek-hm").count,1);
  for(const n of notices.filter(n=>n.destination==="/monitoring")) assert.equal(n.search.scope,"unit-aktif");
});
