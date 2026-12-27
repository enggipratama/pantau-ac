import { biodataIssue, changedBiodataFields, mergeBiodata, normalizeBiodata, type EmployeeBiodata } from "./employee-biodata.ts";
import { todayInWita } from "./engine.ts";
import type { EmployeeImportRow } from "./employee-excel.ts";
type Status = "Aktif"|"Nonaktif";
export type EmployeeExisting = { id:number; nrp:string; name:string; jobTitle:string; status:Status; siteActive:boolean|null; biodata?:EmployeeBiodata };
export type EmployeeAfter = Omit<EmployeeExisting,"id"|"siteActive"|"biodata"> & { siteActive:boolean; biodata:EmployeeBiodata };
export type EmployeeChange = { before:EmployeeExisting|null; after:EmployeeAfter };
const key=(v:string)=>v.trim().toUpperCase();
const nameKey=(v:string)=>v.trim().replace(/\s+/g," ").toLocaleLowerCase("id-ID");
export function planEmployeeImport(rows:EmployeeImportRow[],existing:EmployeeExisting[],today=todayInWita()){
  const errors:string[]=[],changes:EmployeeChange[]=[],seen=new Map<string,string>();
  const known=new Map(existing.map(v=>[key(v.nrp),v]));
  let added=0,updated=0,duplicate=0;
  for(const v of rows){
    const identity=key(v.nrp),old=known.get(identity)??null;
    const issue=biodataIssue(v.biodata,today);
    if(issue){errors.push(`NRP ${v.nrp}: ${issue}`);continue;}
    const canonical=JSON.stringify({...v,nrp:identity,name:nameKey(v.name),biodata:normalizeBiodata(v.biodata)});
    if(seen.has(identity)){
      if(seen.get(identity)!==canonical)errors.push(`NRP ${v.nrp}: baris ganda dengan isi berbeda.`);
      else duplicate++;
      continue;
    }
    seen.set(identity,canonical);
    if(old&&nameKey(old.name)!==nameKey(v.name)){
      errors.push(`NRP ${v.nrp}: identitas berbeda dari master. Periksa nama atau NRP.`);continue;
    }
    // Linking an existing person to a new site must not overwrite their
    // global job/status from an unreviewed workbook.
    if(old&&old.siteActive===null&&((v.jobTitle!=null&&v.jobTitle!==old.jobTitle)||(v.status!=null&&v.status!==old.status))){
      errors.push(`NRP ${v.nrp}: data karyawan di site lain berbeda. Tambahkan melalui aplikasi.`);continue;
    }
    // Membership removal/reactivation is an explicit workflow, not a side
    // effect of re-import; exported STATUS_SITE describes the current state.
    if(old&&old.siteActive!==null&&v.siteActive!==null&&v.siteActive!==old.siteActive){
      errors.push(`NRP ${v.nrp}: status site berbeda. Ubah keanggotaan melalui aplikasi.`);continue;
    }
    const after:EmployeeAfter={nrp:old?.nrp??v.nrp,name:old?.name??v.name,
      jobTitle:v.jobTitle??old?.jobTitle??"",status:v.status??old?.status??"Aktif",
      siteActive:old?.siteActive??v.siteActive??true,
      biodata:mergeBiodata(old?.siteActive==null?undefined:old.biodata,v.biodata,true)};
    if(old&&old.siteActive!==null&&after.jobTitle===old.jobTitle&&after.status===old.status&&!changedBiodataFields(old.biodata,after.biodata).length){duplicate++;continue;}
    if(!old||old.siteActive===null)added++;else updated++;
    changes.push({before:old,after});
  }
  return {added,updated,duplicate,errors,changes};
}
