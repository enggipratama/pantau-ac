import type { WorkBook } from "xlsx";
export type EmployeeImportRow = { nrp:string; name:string; jobTitle:string|null; status:"Aktif"|"Nonaktif"|null; siteActive:boolean|null };
type EmployeeView = { nrp:string; name:string; jobTitle:string; status:string; siteActive:boolean };
const norm=(v:unknown)=>String(v??"").trim().toUpperCase().replace(/\s+/g,"_");
const plain=(v:unknown)=>String(v??"").trim().replace(/\s+/g," ");
const STATUS=(v:unknown)=>{const s=plain(v).toLowerCase();return !s?null:s==="aktif"?"Aktif" as const:s==="nonaktif"?"Nonaktif" as const:undefined;};
const SITE_STATUS=(v:unknown)=>{const s=plain(v).toLowerCase();return !s?null:s==="aktif"?true:s==="tidak aktif"||s==="nonaktif"?false:undefined;};

export function parseEmployeeWorkbook(XLSX:typeof import("xlsx"),book:WorkBook) {
  const rows:EmployeeImportRow[]=[],errors:string[]=[];
  const metaName=book.SheetNames.find(s=>norm(s)==="META");
  const meta=metaName?XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[metaName],{header:1,defval:"",raw:true}):[];
  const sourceSite=plain(meta.find(r=>norm(r[0])==="SITE")?.[1]).toLowerCase()||null;
  if(sourceSite&&!/^[a-z0-9][a-z0-9-]{1,19}$/.test(sourceSite))errors.push("Kode site pada META tidak valid.");
  const kind=norm(meta.find(r=>norm(r[0])==="JENIS_FILE")?.[1]);
  if(kind&&kind!=="KARYAWAN")errors.push("File bukan data karyawan.");
  const sheet=book.SheetNames.find(s=>["KARYAWAN","DATA_KARYAWAN"].includes(norm(s)))??book.SheetNames[0];
  if(!sheet)return {rows,errors:["File Excel tidak memiliki sheet."],sourceSite};
  const matrix=XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[sheet],{header:1,defval:"",raw:false});
  const headers=(matrix[0]??[]).map(v=>{const h=norm(v);return h==="NAMA_KARYAWAN"?"NAMA":h;});
  if(!headers.includes("NRP")||!headers.includes("NAMA"))return {rows,errors:["Kolom NRP dan NAMA wajib ada."],sourceSite};
  const recognized=headers.filter(h=>["NRP","NAMA","JABATAN","STATUS","STATUS_SITE"].includes(h));
  if(new Set(recognized).size!==recognized.length)return {rows,errors:["Kolom karyawan ganda."],sourceSite};
  const get=(row:unknown[],name:string)=>row[headers.indexOf(name)];
  for(let i=1;i<matrix.length;i++){
    const r=matrix[i]??[];if(r.every(v=>!plain(v)))continue;
    const nrp=plain(get(r,"NRP")),name=plain(get(r,"NAMA")),jobTitle=plain(get(r,"JABATAN"))||null;
    const status=STATUS(get(r,"STATUS")),siteActive=SITE_STATUS(get(r,"STATUS_SITE"));
    if(!nrp||!name||nrp.length>40||name.length>160||(jobTitle?.length??0)>120||status===undefined||siteActive===undefined){
      errors.push(`Baris ${i+1}: NRP/nama wajib dan status harus valid.`);continue;
    }
    if(nrp==="123456"&&name.toLowerCase()==="nama karyawan"){errors.push(`Baris ${i+1}: hapus contoh template.`);continue;}
    rows.push({nrp,name,jobTitle,status,siteActive});
    if(rows.length>2000)return {rows:[],errors:["Maksimal 2.000 baris per file."],sourceSite};
  }
  if(!rows.length&&!errors.length)errors.push("Tidak ada data karyawan.");
  return {rows,errors,sourceSite};
}

export function buildEmployeeWorkbook(XLSX:typeof import("xlsx"),rows:EmployeeView[],site:string) {
  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.aoa_to_sheet([["NO","NRP","NAMA","JABATAN","STATUS","STATUS_SITE"],
    ...rows.map((e,i)=>[i+1,e.nrp,e.name,e.jobTitle,e.status,e.siteActive?"Aktif":"Tidak aktif"])]);
  ws["!cols"]=[{wch:6},{wch:18},{wch:32},{wch:24},{wch:14},{wch:18}];
  if(ws["!ref"])ws["!autofilter"]={ref:ws["!ref"]};
  XLSX.utils.book_append_sheet(wb,ws,"DATA_KARYAWAN");
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["SITE",site],["JENIS_FILE","KARYAWAN"]]),"META");
  return wb;
}
