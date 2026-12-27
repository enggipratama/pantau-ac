import type { WorkBook } from "xlsx";
import { ageInYears, biodataIssue, normalizeBiodata, permitDaysRemaining, planMcu, validBiodataDate, type EmployeeBiodata } from "./employee-biodata.ts";
import { todayInWita } from "./engine.ts";
export type EmployeeImportRow = { nrp:string; name:string; jobTitle:string|null; status:"Aktif"|"Nonaktif"|null; siteActive:boolean|null; biodata?:Partial<EmployeeBiodata> };
type EmployeeView = { nrp:string; name:string; jobTitle:string; status:string; siteActive:boolean; biodata?:EmployeeBiodata };
const norm=(v:unknown)=>String(v??"").trim().toUpperCase().replace(/\s+/g,"_");
const plain=(v:unknown)=>String(v??"").trim().replace(/\s+/g," ");
const STATUS=(v:unknown)=>{const s=plain(v).toLowerCase();return !s?null:s==="aktif"?"Aktif" as const:s==="nonaktif"?"Nonaktif" as const:undefined;};
const SITE_STATUS=(v:unknown)=>{const s=plain(v).toLowerCase();return !s?null:s==="aktif"?true:s==="tidak aktif"||s==="nonaktif"?false:undefined;};
const headersAlias:Record<string,string>={NAMA_KARYAWAN:"NAMA",TANGGAL_LAHIR:"TANGGAL_LAHIR",TGL_LAHIR:"TANGGAL_LAHIR",NO_PERMIT:"NOMOR_PERMIT",EXPIRED_PERMIT:"EXP_PERMIT",EXPIRY_PERMIT:"EXP_PERMIT",TANGGAL_EXP_PERMIT:"EXP_PERMIT"};

function sheetDate(XLSX:typeof import("xlsx"),v:unknown,date1904:boolean):string|null|undefined{
  if(v==null||plain(v)==="")return null;
  let iso:string;
  const pad=(n:number)=>String(n).padStart(2,"0");
  if(typeof v==="number"){
    if(!Number.isInteger(v)||(!date1904&&v===60))return undefined;
    const d=XLSX.SSF.parse_date_code(v,{date1904});
    if(!d)return undefined;
    iso=String(d.y).padStart(4,"0")+"-"+pad(d.m)+"-"+pad(d.d);
  }else{
    const s=plain(v);const local=/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
    iso=local?local[3]+"-"+pad(Number(local[2]))+"-"+pad(Number(local[1])):s;
  }
  return validBiodataDate(iso)?iso:undefined;
}
export const EMPLOYEE_BIODATA_HEADERS=["TANGGAL_LAHIR","NOMOR_PERMIT","EXP_PERMIT","LOKASI_KERJA"] as const;

export function parseEmployeeWorkbook(XLSX:typeof import("xlsx"),book:WorkBook,today=todayInWita()) {
  const rows:EmployeeImportRow[]=[],errors:string[]=[];
  const metaName=book.SheetNames.find(s=>norm(s)==="META");
  const meta=metaName?XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[metaName],{header:1,defval:"",raw:true}):[];
  const sourceSite=plain(meta.find(r=>norm(r[0])==="SITE")?.[1]).toLowerCase()||null;
  if(sourceSite&&!/^[a-z0-9][a-z0-9-]{1,19}$/.test(sourceSite))errors.push("Kode site pada META tidak valid.");
  const kind=norm(meta.find(r=>norm(r[0])==="JENIS_FILE")?.[1]);
  if(kind&&kind!=="KARYAWAN")errors.push("File bukan data karyawan.");
  const sheet=book.SheetNames.find(s=>["KARYAWAN","DATA_KARYAWAN"].includes(norm(s)))??book.SheetNames[0];
  if(!sheet)return {rows,errors:["File Excel tidak memiliki sheet."],sourceSite};
  const matrix=XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[sheet],{header:1,defval:"",raw:false,blankrows:true});
  const rawMatrix=XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[sheet],{header:1,defval:"",raw:true,blankrows:true});
  const headers=(matrix[0]??[]).map(v=>{const h=norm(v);return headersAlias[h]??h;});
  if(!headers.includes("NRP")||!headers.includes("NAMA"))return {rows,errors:["Kolom NRP dan NAMA wajib ada."],sourceSite};
  const recognized=headers.filter(h=>["NRP","NAMA","JABATAN","STATUS","STATUS_SITE",...EMPLOYEE_BIODATA_HEADERS].includes(h));
  if(new Set(recognized).size!==recognized.length)return {rows,errors:["Kolom karyawan ganda."],sourceSite};
  const hasBiodata=EMPLOYEE_BIODATA_HEADERS.some(h=>headers.includes(h));
  const get=(row:unknown[],name:string)=>row[headers.indexOf(name)];
  const date1904=Boolean(book.Workbook?.WBProps?.date1904);
  for(let i=1;i<matrix.length;i++){
    const r=matrix[i]??[];if(r.every(v=>!plain(v)))continue;
    const nrp=plain(get(r,"NRP")),name=plain(get(r,"NAMA")),jobTitle=plain(get(r,"JABATAN"))||null;
    const status=STATUS(get(r,"STATUS")),siteActive=SITE_STATUS(get(r,"STATUS_SITE"));
    if(!nrp||!name||nrp.length>40||name.length>160||(jobTitle?.length??0)>120||status===undefined||siteActive===undefined){
      errors.push(`Baris ${i+1}: NRP/nama wajib dan status harus valid.`);continue;
    }
    if(nrp==="123456"&&name.toLowerCase()==="nama karyawan"){errors.push(`Baris ${i+1}: hapus contoh template.`);continue;}
    let biodata:EmployeeBiodata|undefined;
    if(hasBiodata){
      const raw=rawMatrix[i]??[];
      const birthDate=sheetDate(XLSX,get(raw,"TANGGAL_LAHIR"),date1904),permitExpiry=sheetDate(XLSX,get(raw,"EXP_PERMIT"),date1904);
      if(birthDate===undefined||permitExpiry===undefined){errors.push(`Baris ${i+1}: tanggal lahir atau exp permit tidak valid. Gunakan YYYY-MM-DD atau DD/MM/YYYY.`);continue;}
      biodata=normalizeBiodata({birthDate,permitExpiry,permitNumber:plain(get(r,"NOMOR_PERMIT")),workLocation:plain(get(r,"LOKASI_KERJA"))});
      const issue=biodataIssue(biodata,today);
      if(issue){errors.push(`Baris ${i+1}: ${issue}`);continue;}
    }
    rows.push({nrp,name,jobTitle,status,siteActive,...(biodata?{biodata}:{})});
    if(rows.length>2000)return {rows:[],errors:["Maksimal 2.000 baris per file."],sourceSite};
  }
  if(!rows.length&&!errors.length)errors.push("Tidak ada data karyawan.");
  return {rows,errors,sourceSite};
}

export function buildEmployeeWorkbook(XLSX:typeof import("xlsx"),rows:EmployeeView[],site:string,options?:{includeBiodata:boolean;today:string}) {
  const wb=XLSX.utils.book_new();
  const include=options?.includeBiodata===true,today=options?.today??todayInWita();
  const ws=XLSX.utils.aoa_to_sheet([["NO","NRP","NAMA","JABATAN","STATUS","STATUS_SITE",...(include?["TANGGAL_LAHIR","UMUR_TAHUN","NOMOR_PERMIT","EXP_PERMIT","SISA_HARI_PERMIT","PLAN_MCU","LOKASI_KERJA"]:[])],
    ...rows.map((e,i)=>{
      const b=normalizeBiodata(e.biodata);
      return [i+1,e.nrp,e.name,e.jobTitle,e.status,e.siteActive?"Aktif":"Tidak aktif",
        ...(include?[b.birthDate??"",ageInYears(b.birthDate,today)??"",b.permitNumber??"",b.permitExpiry??"",permitDaysRemaining(b.permitExpiry,today)??"",planMcu(b.permitExpiry)??"",b.workLocation??""]:[])];
    })]);
  ws["!cols"]=[{wch:6},{wch:18},{wch:32},{wch:24},{wch:14},{wch:18},...(include?[{wch:18},{wch:14},{wch:24},{wch:17},{wch:20},{wch:17},{wch:32}]:[])];
  if(ws["!ref"])ws["!autofilter"]={ref:ws["!ref"]};
  XLSX.utils.book_append_sheet(wb,ws,"DATA_KARYAWAN");
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["SITE",site],["JENIS_FILE","KARYAWAN"]]),"META");
  return wb;
}
