import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import type {Sql} from "./db.ts";
import type {EventRec,UnitRec,ComponentRec} from "./engine.ts";
import {BUILTIN_WORK_CATEGORIES,inferBuiltinWorkCategory,resolveWorkCategory,isBuiltinWorkCategory} from "./work-category.ts";
import {readWorkTaxonomy,attachWorkCategories,copyWorkCategories} from "./work-category-store.ts";
import {classifyWork,currentRepeats,flattenEvidence,evidenceChanged,unknownWork,type PicaCase} from "./repeat-breakdown.ts";
import {buildLifetimeIntervals,evaluationRows,needsEvaluation,lifetimeEvidence,lifetimeSignature} from "./post-service.ts";
import {buildPsRows,psFromEvent} from "./ps-planning.ts";
import {buildOperationalKpis} from "./operational-kpi.ts";
import {planMasterImport} from "./master-import-plan.ts";
const today="2026-12-27";
const unit:UnitRec={cn:"QA-1",model:"QA",eqType:"QA",kategori:"QA",site:"A",section:"HAJU",status:"Aktif",avgOverride:15};
const components:ComponentRec[]=[{id:1,nama:"COMPRESSOR",spoHm:6000,brand:"",status:"Aktif"}];
const history:EventRec[]=[
  {id:1,cn:unit.cn,jenis:"GANTI KOMPONEN",tanggal:"2026-11-28",hm:10000,komponen:"COMPRESSOR",problem:"Kerja QA"},
  {id:2,cn:unit.cn,jenis:"GANTI KOMPONEN",tanggal:"2026-12-10",hm:10500,komponen:"COMPRESSOR",problem:"Kerja QA"},
];
const kpi=(events:EventRec[])=>buildOperationalKpis({units:[unit],events,components,today,month:"2026-12",sources:{ps:[],backlogs:[],mechanics:[]}}).monthly;
const wrap=(runner:{query:(s:string,p?:unknown[])=>Promise<{rows:unknown[]}>})=>{
 const sql=async(strings:TemplateStringsArray,...args:unknown[])=>runner.query(strings.reduce((s,v,i)=>s+(i?"$"+i:"")+v,""),args).then(v=>v.rows);
 sql.query=async(s:string,p?:unknown[])=>runner.query(s,p).then(v=>v.rows);
 return sql as unknown as Sql;
};
test("exactly eight protected built-ins, correct PS intervals and explicit scheduled labels",()=>{
 assert.deepEqual(BUILTIN_WORK_CATEGORIES.map(x=>x.label),["PS 250","PS 500","PS 1000","PS 2000","GOH","Breakdown Schedule","Breakdown Unschedule","Periodic Inspection"]);
 assert.ok(BUILTIN_WORK_CATEGORIES.every(c=>isBuiltinWorkCategory(c.code)&&c.builtin));
 assert.deepEqual(BUILTIN_WORK_CATEGORIES.filter(c=>c.psInterval).map(c=>c.psInterval),[250,500,1000,2000]);
 assert.equal(inferBuiltinWorkCategory("PS 2")?.code,"ps500");
 assert.equal(inferBuiltinWorkCategory("PS 1 (250 HM)")?.code,"ps250");
 assert.equal(inferBuiltinWorkCategory("PS 2 (500 HM)")?.code,"ps500");
 assert.equal(inferBuiltinWorkCategory("PS 1 (500 HM)"),null);
 assert.equal(inferBuiltinWorkCategory("General Overhaul (GOH)")?.code,"goh");
 assert.equal(inferBuiltinWorkCategory("Periodic Inspection (PI)")?.code,"pi");
 assert.equal(resolveWorkCategory("PS 1 (250 HM)","breakdown-schedule",BUILTIN_WORK_CATEGORIES)?.code,"breakdown-schedule");
 assert.equal(inferBuiltinWorkCategory("Periodic Inspection")?.code,"pi");
 assert.equal(inferBuiltinWorkCategory("GOH")?.behavior,"scheduled");
 assert.equal(inferBuiltinWorkCategory("Breakdown Schedule")?.behavior,"scheduled");
 assert.equal(inferBuiltinWorkCategory("Breakdown Unschedule")?.behavior,"breakdown");
 assert.equal(inferBuiltinWorkCategory(" AC  PANAS ")?.code,"breakdown-unschedule");
 assert.equal(inferBuiltinWorkCategory("TEMUAN PI"),null);
 assert.equal(inferBuiltinWorkCategory("Kerja QA"),null);
 assert.equal(resolveWorkCategory("AC PANAS","missing",BUILTIN_WORK_CATEGORIES),null);
});
test("migration and category assignment are site isolated; reclassification updates all analytics without changing event history",async()=>{
 const db=new PGlite();
 const code="custom-00000000-0000-4000-8000-000000000001";
 try{
  await db.exec(`create table sites(id int primary key);insert into sites values(1),(2),(3);
  create table problems(id serial primary key,site_id int references sites(id),nama text,unique(site_id,nama));
  insert into problems(site_id,nama) values(1,'Kerja QA'),(2,'Kerja QA'),(3,'Kerja QA'),(1,'AC PANAS'),(2,'AC PANAS'),(1,'GOH'),(1,'PS 500');`);
  const pre=await readWorkTaxonomy(wrap(db),1);assert.equal(pre.available,false);assert.equal(pre.categories.length,8);
  assert.deepEqual(attachWorkCategories(history,pre),history);
  await db.exec(readFileSync(new URL("../../migrations/0027_work_categories.sql",import.meta.url),"utf8"));
  const unassigned=attachWorkCategories(history,await readWorkTaxonomy(wrap(db),1));
  assert.equal(unknownWork(unassigned,today).length,2);assert.equal(currentRepeats(unassigned,today).length,0);
  await db.query("insert into work_categories(site_id,code,nama,behavior) values(1,$1,'Korektif QA','breakdown')",[code]);
  await assert.rejects(()=>db.query("update problems set work_category_code=$1 where site_id=2 and nama='Kerja QA'",[code]));
  await db.query("update problems set work_category_code=$1 where site_id=1 and nama='Kerja QA'",[code]);
  const a=await readWorkTaxonomy(wrap(db),1);assert.equal(a.categories.length,9);
  const classified=attachWorkCategories(history,a);
  assert.equal(currentRepeats(classified,today).length,1);
  assert.equal(unknownWork(classified,today).length,0);
  assert.equal(kpi(classified).find(x=>x.key==="breakdown")?.value,1);
  assert.equal(kpi(classified).find(x=>x.key==="repeat")?.value,1);
  const beforeEval=buildLifetimeIntervals(classified,components,today)[0];
  const oldEvidence=lifetimeEvidence(beforeEval)!;assert.ok(needsEvaluation(evaluationRows([beforeEval],[])[0]));
  assert.equal(classifyWork(attachWorkCategories(history,await readWorkTaxonomy(wrap(db),2))[0]),"unknown");
  const repeat=currentRepeats(classified,today)[0];
  const pica:PicaCase={id:1,cn:unit.cn,anchor:repeat.anchor,evidence:flattenEvidence(repeat),state:"done",rootCause:"QA",action:"QA",pic:"",targetDate:null,verification:"QA",reason:"",revision:1,closedDate:today,updatedAt:today};
  await db.query("update work_categories set behavior='scheduled' where site_id=1 and code=$1",[code]);
  const planned=attachWorkCategories(history,await readWorkTaxonomy(wrap(db),1));
  assert.equal(currentRepeats(planned,today).length,0);assert.ok(evidenceChanged(pica,undefined));
  const afterEval=buildLifetimeIntervals(planned,components,today)[0];
  assert.equal(afterEval.percent,beforeEval.percent);
  assert.equal(evaluationRows([afterEval],[])[0].status,"scheduled");
  assert.notEqual(lifetimeSignature(lifetimeEvidence(afterEval)),lifetimeSignature(oldEvidence));
  assert.equal(kpi(planned).find(x=>x.key==="breakdown")?.value,0);
  assert.equal(kpi(planned).find(x=>x.key==="lifetime")?.value,kpi(classified).find(x=>x.key==="lifetime")?.value);
  assert.equal(history[0].problem,"Kerja QA");assert.equal(history[0].workCategory,undefined);assert.equal(pica.state,"done");
  await db.query("update problems set work_category_code='ps500' where site_id=1 and nama='Kerja QA'");
  const ps=attachWorkCategories(history,await readWorkTaxonomy(wrap(db),1));
  assert.equal(psFromEvent(ps[1]),500);
  assert.equal(buildPsRows([unit],[],ps,[],today)[0].baselineProposal?.milestone,10500);
  assert.equal(psFromEvent({...ps[1],problem:"PS 500 - BACKLOG"}),null);
  // Clone category definitions and assignments without leaking other site changes.
  await db.query("update problems set work_category_code=$1 where site_id=1 and nama='Kerja QA'",[code]);
  await db.transaction(async tx=>copyWorkCategories(wrap(tx),1,2));
  const copied=await readWorkTaxonomy(wrap(db),2);assert.equal(copied.categories.length,9);assert.equal(copied.byProblem.get("Kerja QA")?.behavior,"scheduled");
  await db.query("update work_categories set behavior='breakdown' where site_id=1 and code=$1",[code]);
  assert.equal((await readWorkTaxonomy(wrap(db),2)).byProblem.get("Kerja QA")?.behavior,"scheduled");
  assert.equal((await readWorkTaxonomy(wrap(db),3)).categories.length,8);
  await assert.rejects(()=>db.query("delete from work_categories where site_id=1 and code=$1",[code]));
  // Exercise actual Master Excel update under the new schema, not only the pure preview.
  await db.exec(`create table units(site_id int,cn_unit text,eq_model text,eq_type text,kategori text,section text,status text,avg_override double precision);
    create table components(site_id int,nama text,spo_hm int,brand text,status text);
    create table categories(site_id int,nama text,avg_hm_hari double precision,sort_order int);
    create table audit_log(user_id text,user_email text,site_id int,aksi text,entitas text,entitas_id text,ringkasan text,before jsonb,after jsonb);`);
  const {readExistingMasters,applyMasterPlan}=await import("./master-import-store.ts");
  const excel={units:[],components:[],categories:[],problems:[{nama:"Kerja QA",workCategoryName:"GOH"}]};
  await db.transaction(async tx=>{
    const sql=wrap(tx),plan=planMasterImport(excel,await readExistingMasters(sql,1,true),"upsert");
    assert.deepEqual(plan.errors,[]);assert.equal(plan.problems.length,1);
    await applyMasterPlan(sql,1,{id:null,email:"qa@example.test"},plan);
  });
  assert.equal((await readWorkTaxonomy(wrap(db),1)).byProblem.get("Kerja QA")?.code,"goh");
  assert.equal((await readWorkTaxonomy(wrap(db),2)).byProblem.get("Kerja QA")?.code,code);
  assert.equal(planMasterImport(excel,await readExistingMasters(wrap(db),1),"upsert").problems.length,0);
 }finally{await db.close();}
});
test("Excel mapping preserves blanks, previews changed category and rejects unknown category",()=>{
 const old={units:[],components:[],categories:[],problems:[{nama:"AC PANAS",workCategoryCode:"breakdown-unschedule",workCategoryName:"Breakdown Unschedule",workCategoryBehavior:"breakdown" as const}],workCategories:[...BUILTIN_WORK_CATEGORIES],workCategoryAvailable:true};
 const input={units:[],components:[],categories:[],problems:[{nama:"AC PANAS",workCategoryName:"GOH"}]};
 const changed=planMasterImport(input,old,"upsert");assert.deepEqual(changed.errors,[]);assert.equal(changed.problems[0].after.workCategoryCode,"goh");assert.equal(changed.changes[0].fields[0].after,"GOH");
 assert.equal(planMasterImport({...input,problems:[{nama:"AC PANAS"}]},old,"upsert").problems.length,0);
 assert.equal(planMasterImport({...input,problems:[{nama:"AC PANAS",workCategoryName:"Tidak dikenal"}]},old,"upsert").errors.length,1);
 assert.equal(planMasterImport(input,{...old,workCategoryAvailable:false},"upsert").errors.length,1);
 assert.equal(planMasterImport(input,old,"add-only").problems.length,0);
});

test("Excel category workbook roundtrip maintains label and old one-column format",async()=>{
 const {buildMasterWorkbook,parseMasterWorkbook}=await import("./master-excel.ts");
 const XLSX=await import("xlsx");
 const input={units:[],components:[],categories:[],problems:[{nama:"Perbaikan QA",workCategoryName:"Breakdown Schedule"}]};
 const book=await buildMasterWorkbook(input,"maco","JENIS_PEKERJAAN");
 const bytes=XLSX.write(book,{type:"array",bookType:"xlsx"}) as ArrayBuffer;
 const parsed=await parseMasterWorkbook(bytes);
 assert.deepEqual(parsed.errors,[]);assert.deepEqual(parsed.data.problems,input.problems);
 const prior=XLSX.utils.book_new();XLSX.utils.book_append_sheet(prior,XLSX.utils.aoa_to_sheet([["NAMA_JENIS_PEKERJAAN"],["Legacy"]]),"JENIS_PEKERJAAN");
 const r=await parseMasterWorkbook(XLSX.write(prior,{type:"array",bookType:"xlsx"}) as ArrayBuffer);
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.data.problems,[{nama:"Legacy"}]);
});

test("dashboard ranks by assigned work category, not raw work name or service count",async()=>{
  const {rankWorkCategoryReplacements}=await import("./analytics.ts");
  const {workCategoryDetailRows}=await import("./chart-detail.ts");
  const ps500=BUILTIN_WORK_CATEGORIES.find(c=>c.code==="ps500")!;
  const unscheduled=BUILTIN_WORK_CATEGORIES.find(c=>c.code==="breakdown-unschedule")!;
  const custom={code:"custom-test",label:"Korektif QA",behavior:"scheduled" as const,psInterval:null,builtin:false};
  const e=(id:number,problem:string,komponen:string|null,workCategory?:EventRec["workCategory"]):EventRec=>({
    ...history[0],id,problem,komponen,workCategory,
  });
  const rows=[
    e(1,"PS 500","COMPRESSOR",ps500),
    e(2,"PS 2","DRIER",ps500),
    e(3,"PS 2","BELT",ps500),
    e(4,"AC PANAS","BELT",unscheduled),
    e(5,"SCHEDULE OVERHAUL","HOSE",custom),
    e(6,"AC PANAS","HOSE",null), // explicit null must not silently infer breakdown
    e(7,"PS 500","EVAP"), // older snapshot can infer the explicit PS
    e(8,"TEMUAN PI","FILTER",null),
    {...e(9,"PS 500",null,ps500),jenis:"UPDATE HM" as const},
    e(10,"PS 500",null,ps500),
  ];
  const result=rankWorkCategoryReplacements(rows);
  assert.deepEqual(result.rows.map(x=>[x.name,x.n]),[["PS 500",4],["Belum berkategori",2],["Breakdown Unschedule",1],["Korektif QA",1]]);
  assert.equal(result.rows.reduce((sum,row)=>sum+row.n,0),8);
  const details=workCategoryDetailRows(result.byName.get("PS 500")!);
  assert.deepEqual(details.map(d=>[d.id,d.group,d.title,d.cn]),[[1,"PS 500","COMPRESSOR",unit.cn],[2,"PS 2","DRIER",unit.cn],[3,"PS 2","BELT",unit.cn],[7,"PS 500","EVAP",unit.cn]]);
  assert.ok(details.every(d=>d.description?.includes("HM")));
  assert.equal(new Set(details.map(d=>d.cn)).size,1);
  assert.equal(rankWorkCategoryReplacements(rows.filter(x=>x.id!==2&&x.id!==3)).rows[0].n,2);
  const remapped=rankWorkCategoryReplacements(rows.map(x=>x.id===5?{...x,workCategory:ps500}:x));
  assert.equal(remapped.byName.get("PS 500")?.length,5);
  assert.equal(remapped.byName.has("Korektif QA"),false);
  const namedUnknown={...custom,label:"Belum berkategori"};
  const collision=rankWorkCategoryReplacements([e(11,"CUSTOM","BELT",namedUnknown),e(12,"OTHER","DRIER",null)]);
  assert.equal(collision.rows.length,2);
  assert.equal(collision.byName.get("Belum berkategori")?.[0].id,11);
});

test("new work master requires an explicit category when available; legacy unclassified remains reviewable",async()=>{
 const {newWorkCategoryIssue}=await import("./master-audit.ts");
 const old={units:[],components:[],categories:[],problems:[{nama:"Legacy",workCategoryCode:null,workCategoryName:""}],workCategories:[...BUILTIN_WORK_CATEGORIES],workCategoryAvailable:true};
 const input={units:[],components:[],categories:[],problems:[{nama:"PS 250"}]};
 assert.ok(newWorkCategoryIssue(true,true,null)?.includes("wajib"));
 assert.equal(newWorkCategoryIssue(false,true,null),null);
 assert.equal(newWorkCategoryIssue(true,false,null),null);
 assert.ok(planMasterImport(input,old,"upsert").errors.some(e=>e.includes("Kategori pekerjaan wajib")));
 const valid=planMasterImport({...input,problems:[{nama:"PS 250",workCategoryName:"PS 250"}]},old,"upsert");
 assert.equal(valid.problems[0].after.workCategoryCode,"ps250");
 const legacy=planMasterImport({...input,problems:[{nama:"Legacy"}]},old,"upsert");
 assert.equal(legacy.errors.length,0);assert.equal(legacy.problems.length,0);
});
