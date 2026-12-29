import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { parseMasterWorkbook } from "./master-excel.ts";

function file(sheets: Record<string, unknown[][]>) {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets))
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
  return XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

test("master template headers parse all four types and ignore blank rows", async () => {
  const result = await parseMasterWorkbook(file({
    UNIT: [["CN_UNIT", "EQ_MODEL", "EQ_TYPE", "KATEGORI", "SECTION", "STATUS", "AVG_HM_HARI"], ["DT001", "FMX", "DUMP TRUCK", "", "PPS", "Aktif", 12]],
    KOMPONEN: [["NAMA_KOMPONEN", "SPO_HM", "BRAND", "STATUS"], ["COMPRESSOR", 8000, "DENSO", "Aktif"]],
    KERUSAKAN: [["NAMA_KERUSAKAN"], ["RUSAK"]],
    KATEGORI: [["NAMA_KATEGORI", "AVG_HM_HARI"], ["DUMP TRUCK", 12]],
    PETUNJUK: [["Contoh, tidak diimpor"]],
  }));
  assert.deepEqual(result.errors, []);
  assert.equal(result.count, 4);
  assert.equal(result.data.units[0].cn, "DT001");
  assert.equal(result.data.units[0].avgOverride, 12);
  assert.equal(result.data.components[0].spoHm, 8000);
  assert.equal(result.data.problems[0].nama, "RUSAK");
  assert.equal(result.data.categories[0].nama, "DUMP TRUCK");
});

test("invalid master values reject the workbook before any server write", async () => {
  const result = await parseMasterWorkbook(file({
    KOMPONEN: [["NAMA_KOMPONEN", "SPO_HM", "BRAND", "STATUS"], ["COMPRESSOR", "not-a-number", "", "Aktif"]],
  }));
  assert.equal(result.count, 1);
  assert.ok(result.errors.length);
  assert.equal(result.data.components.length, 0);
});

test("missing required columns are rejected", async () => {
  const result = await parseMasterWorkbook(file({
    UNIT: [["CN_UNIT"], ["DT001"]],
  }));
  assert.ok(result.errors.some((error) => error.includes("kolom wajib")));
});

test("master parser rejects files above 2,000 rows without writing data", async () => {
  const large = [["NAMA_KERUSAKAN"], ...Array.from({ length: 2001 }, (_, i) => [`KERUSAKAN-${i}`])];
  const result = await parseMasterWorkbook(file({ KERUSAKAN: large }));
  assert.ok(result.errors.some((msg) => msg.includes("2.000")));
  assert.equal(result.data.problems.length, 0);
});

test("filtered master workbook round-trips only selected group and source site", async () => {
  const { buildMasterWorkbook } = await import("./master-excel.ts");
  const book = await buildMasterWorkbook({
    units:[{cn:"WT020-0052",model:"FMX",eqType:"WATER TRUCK",kategori:"SUPPORT",section:"SUPPORT HAJU",status:"Aktif",avgOverride:null}],
    components:[{nama:"FILTER",spoHm:1000,brand:"",status:"Aktif"}],problems:[],categories:[],
  },"maco","UNIT","Section SUPPORT");
  assert.deepEqual(book.SheetNames,["UNIT","META"]);
  const result=await parseMasterWorkbook(XLSX.write(book,{type:"array",bookType:"xlsx"}) as ArrayBuffer);
  assert.equal(result.sourceSite,"maco");
  assert.equal(result.data.units[0].section,"SUPPORT HAJU");
  assert.equal(result.data.components.length,0);
  assert.equal(result.count,1);
  assert.deepEqual(result.errors,[]);
});

test("partial master file preserves blank fields and normalizes case in status", async () => {
  const result=await parseMasterWorkbook(file({
    UNIT:[["CN_UNIT","SECTION"],["wt020-0052","SUPPORT FMC"]],
    KOMPONEN:[["NAMA_KOMPONEN","SPO_HM","STATUS"],["FILTER","1.000","nonaktif"]],
    JENIS_PEKERJAAN:[["NAMA_JENIS_PEKERJAAN"],["PS 250"]],
  }));
  assert.deepEqual(result.errors,[]);
  assert.equal(result.data.units[0].status,null);
  assert.equal(result.data.units[0].avgOverride,null);
  assert.equal(result.data.components[0].spoHm,1000);
  assert.equal(result.data.components[0].status,"Nonaktif");
  assert.equal(result.data.problems[0].nama,"PS 250");
});

test("ambiguous header and unrelated export are rejected", async () => {
  const duplicate=await parseMasterWorkbook(file({UNIT:[["CN_UNIT","SECTION","SECTION"],["U1","A","B"]]}));
  assert.ok(duplicate.errors.some(e=>e.includes("ganda")));
  const unrelated=await parseMasterWorkbook(file({UNIT:[["CN_UNIT","SECTION"],["U1","A"]],META:[["SITE","maco"],["JENIS_FILE","AKTIVITAS"]]}));
  assert.ok(unrelated.errors.some(e=>e.includes("bukan data master")));
});

test("master plan updates existing unit, part and category but preserves identity and blanks", async () => {
  const { planMasterImport }=await import("./master-import-plan.ts");
  const existing={
    units:[{cn:"WT020-0052",model:"FMX",eqType:"WATER TRUCK",kategori:"SUPPORT",section:"SUPPORT",status:"Nonaktif" as const,avgOverride:10}],
    components:[{nama:"FILTER",spoHm:1000,brand:"DENSO",status:"Aktif" as const}],
    problems:[{nama:"PS 250"}],categories:[{nama:"SUPPORT",avgHmHari:12,sort:1}],
  };
  const upload={units:[{cn:"wt020-0052",model:"",eqType:"",kategori:"",section:"SUPPORT HAJU",status:null,avgOverride:null}],
    components:[{nama:"filter",spoHm:1500,brand:"",status:null}],problems:[{nama:"PS 250"}],categories:[{nama:"support",avgHmHari:14}]};
  const plan=planMasterImport(upload,existing,"upsert");
  assert.deepEqual(plan.errors,[]);
  assert.deepEqual(plan.units[0].after,{...existing.units[0],section:"SUPPORT HAJU"});
  assert.deepEqual(plan.components[0].after,{...existing.components[0],spoHm:1500});
  assert.equal(plan.categories[0].after.avgHmHari,14);
  assert.equal(plan.problems.length,0);
  assert.deepEqual(plan.changes.find(c=>c.key==="WT020-0052")?.fields,[{label:"Section",before:"SUPPORT",after:"SUPPORT HAJU"}]);
  assert.equal(plan.groups.reduce((n,g)=>n+g.updated,0),3);
  const additive=planMasterImport(upload,existing,"add-only");
  assert.equal(additive.changes.length,0);
  assert.equal(additive.groups.reduce((n,g)=>n+g.duplicate,0),4);
  const repeat=planMasterImport(upload,{units:plan.units.map(v=>v.after),components:plan.components.map(v=>v.after),categories:plan.categories.map(v=>v.after),problems:existing.problems},"upsert");
  assert.equal(repeat.changes.length,0);
  assert.equal(repeat.groups.reduce((n,g)=>n+g.duplicate,0),4);
});

test("conflicting duplicate identity blocks batch, exact duplicates counted, new numeric fields required",async()=>{
  const {planMasterImport}=await import("./master-import-plan.ts");
  const empty={units:[],components:[],problems:[],categories:[]};
  const existing={...empty,categories:[{nama:"TRUCK",avgHmHari:12,sort:1}]};
  const unit={cn:"U01",model:"",eqType:"",kategori:"TRUCK",section:"A",status:null,avgOverride:null};
  const conflict=planMasterImport({...empty,units:[unit,{...unit,section:"B"}]},existing,"upsert");
  assert.ok(conflict.errors.some(e=>e.includes("ganda")));
  const same=planMasterImport({...empty,units:[unit,unit]},existing,"upsert");
  assert.deepEqual(same.errors,[]);assert.equal(same.units.length,1);assert.equal(same.units[0].after.status,"Aktif");
  assert.equal(same.groups[0].duplicate,1);
  const missing=planMasterImport({...empty,components:[{nama:"FILTER",spoHm:null,brand:"",status:null}]},empty,"upsert");
  assert.ok(missing.errors.some(e=>e.includes("SPO_HM wajib")));
});

test("employee export preserves inactive site membership and NRP text; blank fields do not change status",async()=>{
  const {buildEmployeeWorkbook,parseEmployeeWorkbook}=await import("./employee-excel.ts");
  const {planEmployeeImport}=await import("./employee-import-plan.ts");
  const old={id:7,nrp:"00123",name:"QA Mekanik",jobTitle:"Teknisi",status:"Nonaktif" as const,siteActive:false};
  const wb=buildEmployeeWorkbook(XLSX,[old],"maco");
  const read=XLSX.read(XLSX.write(wb,{type:"array",bookType:"xlsx"}),{type:"array"});
  const parsed=parseEmployeeWorkbook(XLSX,read);
  assert.equal(parsed.sourceSite,"maco");assert.equal(parsed.rows[0].nrp,"00123");assert.equal(parsed.rows[0].siteActive,false);
  assert.equal(planEmployeeImport(parsed.rows,[old]).duplicate,1);
  const blank={...parsed.rows[0],jobTitle:null,status:null,siteActive:null};
  assert.equal(planEmployeeImport([blank],[old]).duplicate,1);
  const changed=planEmployeeImport([{...blank,jobTitle:"Senior"}],[old]);
  assert.equal(changed.updated,1);assert.equal(changed.changes[0].after.siteActive,false);assert.equal(changed.changes[0].after.status,"Nonaktif");
  assert.ok(planEmployeeImport([{...blank,siteActive:true}],[old]).errors.length);
  assert.ok(planEmployeeImport([blank,{...blank,jobTitle:"Lain"}],[old]).errors.length);
  assert.ok(planEmployeeImport([{...blank,jobTitle:"Lain"}],[{...old,siteActive:null}]).errors.length);
  const linked=planEmployeeImport([blank],[{...old,siteActive:null}]);
  assert.equal(linked.added,1);assert.equal(linked.changes[0].after.jobTitle,"Teknisi");
});

test("master store persists batch edits in a transaction without affecting another site or unit history",async()=>{
  const {PGlite}=await import("@electric-sql/pglite");
  const {readExistingMasters,applyMasterPlan}=await import("./master-import-store.ts");
  const {planMasterImport}=await import("./master-import-plan.ts");
  const db=new PGlite();
  try {
    await db.exec(`
      create table units(site_id int,cn_unit text,eq_model text,eq_type text,kategori text,section text,status text,avg_override double precision,updated_at timestamptz default now(),primary key(site_id,cn_unit));
      create table components(site_id int,nama text,spo_hm int,brand text,status text,primary key(site_id,nama));
      create table problems(id serial unique,site_id int,nama text,primary key(site_id,nama));
      create table categories(site_id int,nama text,avg_hm_hari double precision,sort_order int,primary key(site_id,nama));
      create table events(id serial primary key,site_id int,cn_unit text, foreign key(site_id,cn_unit) references units(site_id,cn_unit));
      create table audit_log(user_id text,user_email text,site_id int,aksi text,entitas text,entitas_id text,ringkasan text,before jsonb,after jsonb);
      insert into units(site_id,cn_unit,eq_model,eq_type,kategori,section,status,avg_override) values(1,'U01','M','T','CAT','SUPPORT','Nonaktif',12),(2,'U01','M2','T2','CAT','OTHER','Aktif',20);
      insert into components values(1,'FILTER',1000,'DENSO','Aktif'),(2,'FILTER',900,'OTHER','Aktif');
      insert into categories values(1,'CAT',12,1),(2,'CAT',20,1);
      insert into events(site_id,cn_unit) values(1,'U01'),(2,'U01');
    `);
    const asSql=(runner:{query:(s:string,p?:unknown[])=>Promise<{rows:unknown[]}>})=>{
      const sql=async(strings:TemplateStringsArray,...args:unknown[])=>runner.query(strings.reduce((s,v,i)=>s+(i?"$"+i:"")+v,""),args).then(v=>v.rows);
      sql.query=async(s:string,p?:unknown[])=>runner.query(s,p).then(v=>v.rows);
      return sql as unknown as import("./db.ts").Sql;
    };
    const beforeSite2=await readExistingMasters(asSql(db),2);
    const upload={units:[{cn:"U01",model:"",eqType:"",kategori:"",section:"SUPPORT HAJU",status:null,avgOverride:null}],components:[{nama:"FILTER",spoHm:1500,status:null,brand:""}],categories:[{nama:"CAT",avgHmHari:14}],problems:[{nama:"PS 250"}]};
    await db.transaction(async tx=>{
      const sql=asSql(tx);
      const plan=planMasterImport(upload,await readExistingMasters(sql,1,true),"upsert");
      assert.deepEqual(plan.errors,[]);
      await applyMasterPlan(sql,1,{id:null,email:"qa@example.test"},plan);
    });
    const after=await readExistingMasters(asSql(db),1);
    assert.equal(after.units[0].section,"SUPPORT HAJU");
    assert.equal(after.units[0].status,"Nonaktif");
    assert.equal(after.units[0].avgOverride,12);
    assert.equal(after.components[0].spoHm,1500);
    assert.equal(after.categories[0].avgHmHari,14);
    assert.equal(after.problems[0].nama,"PS 250");
    assert.deepEqual(await readExistingMasters(asSql(db),2),beforeSite2);
    assert.equal((await db.query<{count:number}>("select count(*)::int as count from events")).rows[0].count,2);
    assert.equal((await db.query<{count:number}>("select count(*)::int as count from audit_log where aksi='ubah' and before is not null and after is not null")).rows[0].count,3);
    assert.equal(planMasterImport(upload,after,"upsert").groups.reduce((n,g)=>n+g.duplicate,0),4);
    const bad={...upload,units:[upload.units[0],{...upload.units[0],section:"CONFLICT"}]};
    await assert.rejects(()=>db.transaction(async tx=>applyMasterPlan(asSql(tx),1,{id:null,email:"qa@example.test"},planMasterImport(bad,await readExistingMasters(asSql(tx),1,true),"upsert"))));
    assert.deepEqual(await readExistingMasters(asSql(db),1),after);
  }finally{await db.close();}
});

test("master review accepts unique category aliases and categories added in same workbook, rejects site-unknown categories",async()=>{
  const {planMasterImport}=await import("./master-import-plan.ts");
  const unit=(cn:string,kategori:string,eqType="")=>({cn,model:"",eqType,kategori,section:"A",status:null,avgOverride:null});
  const existing={units:[],components:[],problems:[],categories:[{nama:"WASHING TRUCK",avgHmHari:8,sort:1},{nama:"DUMP TRUCK",avgHmHari:12,sort:2}]};
  const base={units:[unit("W1","WASH TRUCK"),unit("A1","","ARTICULATED DUMP TRUCK VOLVO"),unit("W1","WASHING TRUCK")],components:[],problems:[],categories:[{nama:"ARTICULATED DUMP TRUCK",avgHmHari:0}]};
  const plan=planMasterImport(base,existing,"upsert");
  assert.deepEqual(plan.errors,[]);
  assert.deepEqual(plan.units.map(v=>v.after.kategori),["WASHING TRUCK","ARTICULATED DUMP TRUCK"]);
  assert.equal(plan.groups[0].duplicate,1);
  assert.ok(plan.categoryNotes.some(note=>note.includes("WASH TRUCK → WASHING TRUCK")));
  assert.equal(plan.categories[0].after.avgHmHari,0);
  const invalid=planMasterImport({...base,units:[unit("X1","EXTERNAL CATEGORY")]},existing,"add-only");
  assert.ok(invalid.errors.some(e=>e.includes("EXTERNAL CATEGORY")&&e.includes("Master Kategori site ini")));
  assert.equal(invalid.units.length,0);
  assert.equal(invalid.groups.find(g=>g.label==="Unit")?.total,1);
});
test("blank existing category retains legacy value, explicitly supplying its alias repairs only that unit",async()=>{
  const {planMasterImport}=await import("./master-import-plan.ts");
  const old={cn:"WT01",model:"M",eqType:"WASH TRUCK HINO",kategori:"WASH TRUCK",section:"B",status:"Aktif" as const,avgOverride:4};
  const existing={units:[old],components:[],problems:[],categories:[{nama:"WASHING TRUCK",avgHmHari:0,sort:1}]};
  const blank={...old,model:"",eqType:"",kategori:"",section:"A",status:null,avgOverride:null};
  const plan=planMasterImport({units:[blank],components:[],problems:[],categories:[]},existing,"upsert");
  assert.equal(plan.units[0].after.kategori,old.kategori);
  assert.ok(plan.categoryNotes.some(note=>note.includes("dipertahankan")));
  const repair=planMasterImport({units:[{...blank,kategori:old.kategori}],components:[],problems:[],categories:[]},existing,"upsert");
  assert.equal(repair.units[0].after.kategori,"WASHING TRUCK");
  assert.equal(repair.units[0].after.eqType,old.eqType);
  assert.equal(repair.units[0].after.avgOverride,4);
});
test("known spelling corrections never merge separate master identities or change input without explicit rename",async()=>{
  const {correctedPartName,correctedWorkName,masterRenameCollision}=await import("./master-spelling.ts");
  const {planMasterImport}=await import("./master-import-plan.ts");
  assert.equal(correctedPartName("EXPANTION VALVE"),"EXPANSION VALVE");
  assert.equal(correctedPartName("IDLE PULLY"),"IDLER PULLEY");
  assert.equal(correctedPartName("EVAPORATOR (ROTABLE)"),"EVAPORATOR (ROTABLE)");
  assert.equal(correctedWorkName("schedule overhoul"),"SCHEDULED OVERHAUL");
  assert.equal(masterRenameCollision("expansion valve",[{nama:"EXPANTION VALVE"}],"part"),"EXPANTION VALVE");
  assert.equal(masterRenameCollision("scheduled overhaul",[{nama:"SCHEDULE OVERHOUL"}],"work"),"SCHEDULE OVERHOUL");
  const existing={units:[],components:[{nama:"EXPANTION VALVE",spoHm:1000,brand:"",status:"Aktif" as const}],categories:[],problems:[{nama:"SCHEDULE OVERHOUL"}]};
  const plan=planMasterImport({units:[],components:[{nama:"EXPANSION VALVE",spoHm:1000,brand:"",status:"Aktif"}],categories:[],problems:[{nama:"SCHEDULED OVERHAUL"}]},existing,"upsert");
  assert.equal(plan.errors.length,2);
  assert.equal(plan.components.length,0);
  assert.equal(plan.problems.length,0);
  assert.equal(existing.components[0].nama,"EXPANTION VALVE");
});

test("kategori wajib untuk unit baru di manual/preview tetapi unit lama yang belum lengkap tetap aman",async()=>{
  const {chooseUnitCategory}=await import("./category-integrity.ts");
  const {planMasterImport}=await import("./master-import-plan.ts");
  const row={cn:"QA-1",model:"",eqType:"",kategori:"",section:"TE",status:null,avgOverride:null};
  const existing={units:[],components:[],problems:[],categories:[{nama:"TRUCK",avgHmHari:12,sort:1}]};
  const empty={units:[row],components:[],problems:[],categories:[]};
  assert.equal(chooseUnitCategory("","",existing.categories).ok,false);
  assert.ok(planMasterImport(empty,existing,"upsert").errors.some(e=>e.includes("Kategori wajib")));
  const valid=planMasterImport({...empty,units:[{...row,eqType:"TRUCK HINO"}]},existing,"upsert");
  assert.equal(valid.units[0].after.kategori,"TRUCK");
  assert.ok(valid.categoryNotes.some(n=>n.includes("kategori dari EQ_TYPE")));
  const legacy={...row,status:"Aktif" as const};
  const update=planMasterImport({...empty,units:[{...row,model:"NEW"}]},{...existing,units:[legacy]},"upsert");
  assert.equal(update.units[0].after.kategori,"");
  assert.ok(update.categoryNotes.some(n=>n.includes("kategori lama belum diisi")));
});
test("master HM/day accepts plain decimal without coercion; target requires strict positive integer",async()=>{
  const {parseHmPerDay}=await import("./master-numeric.ts");
  const {parseStrictInteger}=await import("./strict-numbers.ts");
  for(const [raw,expected] of [["8,5",8.5],["8.5",8.5],["0",0],["24",24]] as const)assert.equal(parseHmPerDay(raw),expected);
  for(const raw of ["-1","1e1","1,2.3","1 2","24,1","NaN",""]){assert.ok(Number.isNaN(parseHmPerDay(raw)),raw);}
  for(const raw of ["-50","5.5","5,5","1.000","1e3","0","1000001"])assert.notEqual(parseStrictInteger(raw,{min:1,max:1_000_000}).kind,"valid",raw);
  assert.deepEqual(parseStrictInteger("5000",{min:1,max:1_000_000}),{kind:"valid",value:5000});
});
test("Master audit flags only site-supplied Section TE, exact PS 2000 aliases, spelling and unmapped work; never modifies data",async()=>{
  const {auditMasterData,distinctEquipmentType}=await import("./master-audit.ts");
  const base={cn:"A",model:"M",eqType:" truck ",kategori:"TRUCK",site:"QA",section:"TE",status:"Aktif",avgOverride:null};
  const categories=[{id:1,nama:"TRUCK",avgHmHari:12,sort:1}];
  const components=[{id:1,nama:"EXPANTION VALVE",spoHm:1000,brand:"",status:"Aktif"}];
  const problems=[{id:1,nama:"PS2000",workCategory:null},{id:2,nama:"PS 4 (2000 HM)",workCategory:null},{id:3,nama:"PS 2000 - BACKLOG",workCategory:null}];
  const data={units:[base],components,problems,categories,workCategoryAvailable:true};
  const before=JSON.stringify(data),findings=auditMasterData(data);
  assert.equal(findings.filter(f=>f.label==="Tinjau Section TE").length,1);
  assert.deepEqual(findings.filter(f=>f.label==="Nama PS 2000 beririsan").map(f=>f.identity),["PS2000","PS 4 (2000 HM)"]);
  assert.equal(findings.filter(f=>f.label==="Pekerjaan belum berkategori").length,3);
  assert.equal(findings.find(f=>f.label==="Tinjau ejaan part")?.identity,"EXPANTION VALVE");
  assert.equal(JSON.stringify(data),before);
  assert.equal(distinctEquipmentType(" truck ","TRUCK"),"");
  assert.equal(distinctEquipmentType("TRUCK HINO","TRUCK"),"TRUCK HINO");
  assert.equal(auditMasterData({units:[{...base,section:"HAJU"}],components:[],problems:[{id:1,nama:"PS 2000",workCategory:null}],categories,workCategoryAvailable:false}).length,0);
});
