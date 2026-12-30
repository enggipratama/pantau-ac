import test from "node:test";
import assert from "node:assert/strict";
import { siteSetupProgress } from "../src/lib/site-onboarding.ts";
const empty={categories:[],components:[],problems:[],units:[],events:[],activeEmployees:0,today:"2026-12-28"};
const complete={
 ...empty,
 categories:[{id:1,nama:"DUMP TRUCK",avgHmHari:10,sort:1}],
 components:[{id:1,nama:"Air Filter",spoHm:1000,brand:"",status:"Aktif"}],
 problems:[{id:1,nama:"PS 250",workCategoryCode:"ps250"}],
 units:[{cn:"TEST-01",status:"Aktif",section:"HAJU",kategori:"DUMP TRUCK",model:"",eqType:"",site:"TEST",avgOverride:null}],
 activeEmployees:1,
 events:[{id:1,jenis:"GANTI KOMPONEN",cn:"TEST-01",tanggal:"2026-12-28",hm:500,komponen:"Air Filter",problem:"PS 250"}],
};
test("new empty site shows seven setup steps in real work order",()=>{
 assert.deepEqual(siteSetupProgress(empty).map(s=>s.id),["kategori","komponen","problem","unit","karyawan","hm","catat"]);
 assert.equal(siteSetupProgress(empty).filter(s=>s.done).length,0);
});
test("real replacement with valid HM completes setup; backlog and PICA are not fabricated",()=>{
 assert.ok(siteSetupProgress(complete).every(s=>s.done));
 assert.equal(siteSetupProgress({...complete,activeEmployees:0}).find(s=>s.id==="karyawan").done,false);
});
test("invalid and other-unit events cannot finish initial setup",()=>{
 for (const event of [
  {...complete.events[0],cn:"OTHER"},
  {...complete.events[0],hm:null},
  {...complete.events[0],tanggal:"2027-01-01"},
 ])assert.ok(siteSetupProgress({...complete,events:[event]}).filter(s=>!s.done).some(s=>s.id==="hm"));
 assert.equal(siteSetupProgress({...complete,units:[{...complete.units[0],kategori:"UNKNOWN"}]}).find(s=>s.id==="unit").done,false);
});
