import { isRealIsoDate, type CategoryRec, type ComponentRec, type EventRec, type ProblemRec, type UnitRec } from "./engine.ts";

/** Only actual master/history data counts. A backlog or PICA is never required
 * to complete setup; users should not create artificial operational records. */
export type SetupStepId = "kategori"|"komponen"|"problem"|"unit"|"karyawan"|"hm"|"catat";
export type SetupStep = {id:SetupStepId; label:string; note:string; done:boolean};
export function siteSetupProgress(input:{
  categories:CategoryRec[]; components:ComponentRec[]; problems:ProblemRec[];
  units:UnitRec[]; events:EventRec[]; activeEmployees:number|null; today:string;
}):SetupStep[] {
  const validAvg=(n:number|null|undefined)=>typeof n==="number"&&Number.isFinite(n)&&n>0&&n<=24;
  const catNames=new Set(input.categories.filter(c=>c.nama.trim()&&validAvg(c.avgHmHari)).map(c=>c.nama));
  const partNames=new Set(input.components.filter(p=>p.status==="Aktif"&&p.nama.trim()&&Number.isFinite(p.spoHm)&&p.spoHm>0).map(p=>p.nama));
  const jobs=new Set(input.problems.filter(p=>p.nama.trim()&&(p.workCategory||p.workCategoryCode)).map(p=>p.nama));
  const allCategories=new Set(input.categories.map(c=>c.nama));
  const units=new Set(input.units.filter(u=>u.status==="Aktif"&&u.cn.trim()&&u.section.trim()&&allCategories.has(u.kategori)&&(validAvg(u.avgOverride)||catNames.has(u.kategori))).map(u=>u.cn));
  const history=input.events.filter(e=>units.has(e.cn)&&Number.isSafeInteger(e.hm)&&e.hm!>=0&&isRealIsoDate(e.tanggal)&&e.tanggal<=input.today);
  const hasReplacement=history.some(e=>e.jenis==="GANTI KOMPONEN"&&partNames.has(e.komponen??"")&&jobs.has(e.problem??""));
  return [
    {id:"kategori",label:"Kategori unit",note:"Isi acuan jam kerja per hari (HM/hari).",done:catNames.size>0},
    {id:"komponen",label:"Part",note:"Isi target umur part dalam HM (SPO).",done:partNames.size>0},
    {id:"problem",label:"Jenis pekerjaan",note:"Hubungkan pekerjaan dengan kategori PS, breakdown, atau lainnya.",done:jobs.size>0},
    {id:"unit",label:"Unit",note:"Isi kode unit (CN), Section dan kategori.",done:units.size>0},
    {id:"karyawan",label:"Karyawan",note:"Daftarkan mekanik aktif di site ini.",done:(input.activeEmployees??0)>0},
    {id:"hm",label:"HM awal",note:"Catat angka jam kerja mesin yang benar-benar terbaca.",done:history.length>0},
    {id:"catat",label:"Catat penggantian",note:"Catat part yang benar-benar sudah diganti.",done:hasReplacement},
  ];
}
