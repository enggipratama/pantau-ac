import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import * as XLSX from "xlsx";
import {PGlite} from "@electric-sql/pglite";
import {ageInYears,biodataIssue,changedBiodataFields,EMPTY_BIODATA,mergeBiodata,permitCountdownLabel,permitDaysRemaining,permitStatus,planMcu,validBiodataDate} from "./employee-biodata.ts";
import {buildEmployeeWorkbook,parseEmployeeWorkbook} from "./employee-excel.ts";
import {planEmployeeImport} from "./employee-import-plan.ts";
import {biodataAvailable,readEmployeeBiodata,saveEmployeeBiodata} from "./employee-biodata-store.ts";
import type {Sql} from "./db.ts";
import {updateEmployeeMembership,canEditSharedIdentity,blockedSharedIdentityIds} from "./employee-membership.ts";

const today="2026-12-27";
const profile={birthDate:"1994-06-17",permitNumber:"0007",permitExpiry:"2027-03-10",workLocation:"Haju"};
const old={id:1,nrp:"00123",name:"QA Karyawan",jobTitle:"Mekanik",status:"Aktif" as const,siteActive:true,biodata:profile};

test("Plan MCU tepat 70 hari kalender, termasuk ganti tahun dan kabisat",()=>{
 assert.equal(planMcu("2027-03-10"),"2026-12-30");
 assert.equal(planMcu("2028-03-10"),"2027-12-31");
 assert.equal(planMcu("2027-01-01"),"2026-10-23");
 assert.equal(planMcu("2027-02-29"),null);
 assert.equal(planMcu(null),null);
 assert.equal((Date.parse("2027-03-10")-Date.parse(planMcu("2027-03-10")!))/86400000,70);
});
test("Sisa permit dihitung per hari kalender, hari ini nol, kedaluwarsa negatif",()=>{
 assert.equal(permitDaysRemaining("2027-03-10",today),73);
 assert.equal(permitDaysRemaining("2027-03-10","2026-12-28"),72);
 assert.equal(permitDaysRemaining("2028-03-01","2028-02-28"),2);
 assert.equal(permitDaysRemaining(today,today),0);
 assert.equal(permitDaysRemaining("2026-12-26",today),-1);
 for(const value of [null,"","2027-02-29"])assert.equal(permitDaysRemaining(value,today),null);
 assert.equal(permitDaysRemaining("2027-01-01",""),null);
 assert.equal(permitCountdownLabel("2027-03-10",today),"Sisa 73 hari");
 assert.equal(permitCountdownLabel(today,today),"Berakhir hari ini");
 assert.equal(permitCountdownLabel("2026-12-26",today),"Lewat 1 hari");
 assert.equal(permitCountdownLabel(null,today),"Exp belum diisi");
});
test("Umur bertambah tepat ulang tahun, tanggal kosong dan masa depan tidak dihitung",()=>{
 assert.equal(ageInYears("1994-12-28",today),31);
 assert.equal(ageInYears("1994-12-27",today),32);
 assert.equal(ageInYears("2000-02-29","2027-02-28"),26);
 assert.equal(ageInYears("2000-02-29","2027-03-01"),27);
 for(const d of [null,"2027-01-01","1994-02-30","0000-01-01"])assert.equal(ageInYears(d,today),null);
 assert.equal(ageInYears(today,today),0);
});
test("Tanggal permit boleh masa depan atau kedaluwarsa; tanggal lahir tidak boleh masa depan",()=>{
 assert.equal(biodataIssue(profile,today),null);
 assert.equal(biodataIssue({...profile,permitExpiry:"2026-01-01"},today),null);
 assert.ok(biodataIssue({...profile,birthDate:"2027-01-01"},today));
 assert.ok(biodataIssue({...profile,permitExpiry:"2026-02-30"},today));
 assert.equal(validBiodataDate("2024-02-29"),true);
 assert.equal(permitStatus("2026-12-26",today),"expired");
 assert.equal(permitStatus(today,today),"today");
 assert.equal(permitStatus("2027-03-07",today),"mcu");
 assert.equal(permitStatus("2027-03-08",today),"upcoming");
 assert.equal(permitStatus(null,today),"missing");
});
test("Impor kosong menjaga biodata, edit eksplisit dapat mengosongkan kolom",()=>{
 assert.deepEqual(mergeBiodata(profile,{birthDate:null},true),profile);
 assert.deepEqual(mergeBiodata(profile,{birthDate:null}),{...profile,birthDate:null});
 assert.deepEqual(mergeBiodata(undefined,{}),EMPTY_BIODATA);
 assert.deepEqual(changedBiodataFields(profile,{...profile,workLocation:"WS HIA"}).map(f=>f.key),["workLocation"]);
});
test("Excel biodata roundtrip: NRP/permit nol depan, tanggal dan hasil otomatis; ekspor viewer tidak memuat biodata",()=>{
 const wb=buildEmployeeWorkbook(XLSX,[old],"maco",{includeBiodata:true,today});
 const read=XLSX.read(XLSX.write(wb,{type:"array",bookType:"xlsx"}),{type:"array"});
 const matrix=XLSX.utils.sheet_to_json<unknown[]>(read.Sheets.DATA_KARYAWAN,{header:1,raw:true});
 assert.deepEqual(matrix[0].slice(6),["TANGGAL_LAHIR","UMUR_TAHUN","NOMOR_PERMIT","EXP_PERMIT","SISA_HARI_PERMIT","PLAN_MCU","LOKASI_KERJA"]);
 assert.deepEqual(matrix[1].slice(6),["1994-06-17",32,"0007","2027-03-10",73,"2026-12-30","Haju"]);
 const extra=buildEmployeeWorkbook(XLSX,[{...old,biodata:{...profile,permitExpiry:today}},{...old,biodata:{...profile,permitExpiry:"2026-12-26"}},{...old,biodata:EMPTY_BIODATA}],"maco",{includeBiodata:true,today});
 const extraRows=XLSX.utils.sheet_to_json<unknown[]>(extra.Sheets.DATA_KARYAWAN,{header:1,raw:true,defval:""});
 assert.deepEqual(extraRows.slice(1).map(r=>r[10]),[0,-1,""]);
 const parsed=parseEmployeeWorkbook(XLSX,read,today);
 assert.deepEqual(parsed.errors,[]);assert.equal(parsed.rows[0].nrp,"00123");assert.deepEqual(parsed.rows[0].biodata,profile);
 assert.equal(planEmployeeImport(parsed.rows,[old],today).duplicate,1);
 const viewer=XLSX.utils.sheet_to_json<unknown[]>(buildEmployeeWorkbook(XLSX,[old],"maco").Sheets.DATA_KARYAWAN,{header:1,raw:true});
 assert.equal(viewer[0].length,6);assert.ok(!JSON.stringify(viewer).includes("0007"));
});
test("Excel menerima tanggal serial, DD/MM/YYYY, menolak tanggal invalid dan mengabaikan kolom hitung",()=>{
 const wb=XLSX.utils.book_new();
 const serial=(Date.parse("2027-03-10")-Date.parse("1899-12-30"))/86400000;
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["NRP","NAMA","TANGGAL_LAHIR","NOMOR_PERMIT","EXP_PERMIT","SISA_HARI_PERMIT","PLAN_MCU","UMUR_TAHUN","LOKASI_KERJA"],["00123","QA Karyawan","17/06/1994","0007",serial,9999,"2099-01-01",999,"Haju"]]),"KARYAWAN");
 const parsed=parseEmployeeWorkbook(XLSX,wb,today);assert.deepEqual(parsed.errors,[]);
 assert.deepEqual(parsed.rows[0].biodata,profile);
 wb.Sheets.KARYAWAN.C2={t:"s",v:"31/02/1994"};assert.ok(parseEmployeeWorkbook(XLSX,wb,today).errors.length);
});
test("Rencana impor biodata hanya ubah site aktif tersebut, idempotent, tolak konflik dan tanggal lahir di depan",()=>{
 const base={nrp:old.nrp,name:old.name,jobTitle:null,status:null,siteActive:null};
 const changed=planEmployeeImport([{...base,biodata:{workLocation:"WS HIA"}}],[old],today);
 assert.equal(changed.updated,1);assert.deepEqual(changed.changes[0].after.biodata,{...profile,workLocation:"WS HIA"});
 assert.equal(planEmployeeImport([{...base,biodata:{workLocation:"WS HIA"}}],[{...old,biodata:changed.changes[0].after.biodata}],today).duplicate,1);
 assert.equal(planEmployeeImport([{...base,biodata:{permitNumber:null}}],[old],today).duplicate,1);
 assert.ok(planEmployeeImport([{...base,biodata:{birthDate:"2027-01-01"}}],[old],today).errors.length);
 assert.ok(planEmployeeImport([{...base,biodata:{workLocation:"A"}},{...base,biodata:{workLocation:"B"}}],[old],today).errors.length);
 const linked=planEmployeeImport([{...base,biodata:{permitNumber:"B-1"}}],[{...old,siteActive:null}],today);
 assert.deepEqual(linked.changes[0].after.biodata,{...EMPTY_BIODATA,permitNumber:"B-1"});
});
test("Biodata store: migration additive, site isolation, no orphan membership, late standby fallback",async()=>{
 const db=new PGlite();
 const sql=async(strings:TemplateStringsArray,...args:unknown[])=>db.query(strings.reduce((s,v,i)=>s+(i?"$"+i:"")+v,""),args).then(v=>v.rows);
 const asSql=sql as unknown as Sql;
 try{
  await db.exec("create table employee_sites(employee_id bigint,site_id int,active boolean not null default true,ended_at timestamptz,primary key(employee_id,site_id)); insert into employee_sites(employee_id,site_id) values(1,1),(1,2),(2,1); create table employees(id bigint primary key,status text); insert into employees values(1,'Aktif'),(2,'Aktif'); create table history(employee_id bigint,site_id int,foreign key(employee_id,site_id) references employee_sites(employee_id,site_id)); insert into history values(1,1);");
  assert.equal(await biodataAvailable(asSql),false);
  await db.exec(readFileSync(new URL("../../migrations/0026_employee_biodata.sql",import.meta.url),"utf8"));
  assert.equal(await biodataAvailable(asSql),true);
  assert.equal((await readEmployeeBiodata(asSql,1)).size,0);
  await saveEmployeeBiodata(asSql,1,1,profile);
  await saveEmployeeBiodata(asSql,2,1,{...EMPTY_BIODATA,permitNumber:"OTHER"});
  assert.deepEqual((await readEmployeeBiodata(asSql,1,1)).get(1),profile);
  assert.equal((await readEmployeeBiodata(asSql,2,1)).get(1)?.birthDate,null);
  await saveEmployeeBiodata(asSql,1,1,{...profile,workLocation:"WS HIA"});
  assert.equal((await readEmployeeBiodata(asSql,2,1)).get(1)?.permitNumber,"OTHER");
  await assert.rejects(()=>saveEmployeeBiodata(asSql,2,2,profile));
  // Membership-only changes are site-scoped and preserve linked activity and biodata.
  assert.equal(await updateEmployeeMembership(asSql,1,1,false),true);
  assert.deepEqual((await db.query("select site_id,active from employee_sites where employee_id=1 order by site_id")).rows,[{site_id:1,active:false},{site_id:2,active:true}]);
  assert.equal((await db.query<{status:string}>("select status from employees where id=1")).rows[0].status,"Aktif");
  assert.equal((await db.query("select * from history")).rows.length,1);
  assert.ok((await db.query<{ended_at:unknown}>("select ended_at from employee_sites where employee_id=1 and site_id=1")).rows[0].ended_at);
  assert.equal((await readEmployeeBiodata(asSql,1,1)).get(1)?.workLocation,"WS HIA");
  assert.equal(await updateEmployeeMembership(asSql,1,1,true),true);
  assert.equal((await db.query<{ended_at:unknown}>("select ended_at from employee_sites where employee_id=1 and site_id=1")).rows[0].ended_at,null);
  assert.equal(await updateEmployeeMembership(asSql,3,1,false),false);
  await db.exec("delete from history where employee_id=1 and site_id=1; delete from employee_sites where employee_id=1 and site_id=1");
  assert.equal((await readEmployeeBiodata(asSql,1,1)).size,0);
  assert.equal((await readEmployeeBiodata(asSql,2,1)).size,1);
 }finally{await db.close();}
});

test("local admin cannot change a shared identity belonging to an unauthorized site",async()=>{
 const db=new PGlite();
 try{
  await db.exec("create table employee_sites(employee_id bigint,site_id int);create table user_sites(user_id text,site_id int,role text);insert into employee_sites values(1,1),(1,2),(2,1),(3,1),(3,3);insert into user_sites values('admin-a',1,'admin'),('admin-ab',1,'admin'),('admin-ab',2,'admin'),('admin-a-view-b',1,'admin'),('admin-a-view-b',2,'viewer');");
  const sql={query:async(text:string,args:unknown[])=>db.query(text,args).then(r=>r.rows)} as unknown as Sql;
  assert.equal(await canEditSharedIdentity(sql,1,1,"admin-a","admin"),false);
  assert.equal(await canEditSharedIdentity(sql,1,1,"admin-a-view-b","admin"),false);
  assert.equal(await canEditSharedIdentity(sql,1,1,"admin-ab","admin"),true);
  assert.equal(await canEditSharedIdentity(sql,1,2,"admin-a","admin"),true);
  assert.equal(await canEditSharedIdentity(sql,1,1,"super","superadmin"),true);
  assert.equal(await canEditSharedIdentity(sql,1,2,"viewer","viewer"),false);
  assert.deepEqual([...await blockedSharedIdentityIds(sql,1,[1,2,3],"admin-a","admin")].sort(),[1,3]);
 }finally{await db.close();}
});
