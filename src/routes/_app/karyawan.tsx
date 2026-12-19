import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Users, UserCheck, UserX, Upload, Download, FileDown, Plus, Search, RefreshCw, ShieldCheck } from "lucide-react";
import * as XLSX from "xlsx";
import { PageHeader } from "@/components/page-header";
import { Alert } from "@/components/alert";
import { showToast } from "@/lib/toast";
import { adminErrorMessage, useAppContext, useIsAdmin, useSiteKode, useSnapshot } from "@/lib/role";
import { getEmployees, findEmployeeByNrp, saveEmployee, deleteEmployee, importEmployees, getMechanicReviewQueue, verifyEventMechanic, getMechanicProductivity } from "@/lib/api";
import { BentoGrid } from "@/components/ui/bento-grid";
import { KpiCard } from "@/components/ui/kpi-card";
import { Modal, Field, Toolbar, SectionCard, FormGrid, ListRow } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { PageControls } from "@/components/ui/page-controls";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/button";
import { RowAction } from "@/components/row-action";
import { DeleteButton } from "@/components/confirm-dialog";
import { formatDate, formatHm } from "@/lib/format";

export const Route = createFileRoute("/_app/karyawan")({ component: EmployeePage });

type Employee={id:number;nrp:string;name:string;jobTitle:string;status:string;siteActive:boolean};
type Review={id:number;event_id:number;raw_name:string;status:string;cn_unit:string;tanggal:string;komponen:string;verified_employee_id:number|null};
type Candidate={id:number;nrp:string;name:string};
type Productivity={employee_id:number;nrp:string;full_name:string;job_title:string;replacement_count:number;unit_count:number;last_activity:string|null};
type Draft={id:number|null;nrp:string;name:string;jobTitle:string;status:"Aktif"|"Nonaktif"};
type ImportRow={nrp:string;name:string;jobTitle:string;status:"Aktif"|"Nonaktif"};
type ImportReview={fileName:string;total:number;rows:ImportRow[];added:number;updated:number;duplicate:number;errors:string[];samples:string[]};

function EmployeePage(){
 const app=useAppContext();const site=useSiteKode();const admin=useIsAdmin();const snapshot=useSnapshot();const superadmin=snapshot.role==="superadmin";const router=useRouter();
 const [employees,setEmployees]=useState<Employee[]>([]);const [reviews,setReviews]=useState<Review[]>([]);const [candidates,setCandidates]=useState<Candidate[]>([]);const [productivity,setProductivity]=useState<Productivity[]>([]);
 const [loading,setLoading]=useState(true);const [query,setQuery]=useState("");const [statusFilter,setStatusFilter]=useState("all");const [notice,setNotice]=useState("");
 const [employeePage,setEmployeePage]=useState(1);const [productivityPage,setProductivityPage]=useState(1);const [employeePerPage,setEmployeePerPage]=useState(10);const [productivityPerPage,setProductivityPerPage]=useState(10);
 const [draft,setDraft]=useState<Draft|null>(null);const [selectedMechanic,setSelectedMechanic]=useState<Productivity|null>(null);const [busy,setBusy]=useState(false);const [lookupBusy,setLookupBusy]=useState(false);const [lookupMessage,setLookupMessage]=useState("");
 const [chosen,setChosen]=useState<Record<number,string>>({});const fileRef=useRef<HTMLInputElement>(null);
 const [importReview,setImportReview]=useState<ImportReview|null>(null);const [importError,setImportError]=useState("");
 async function refresh(){
  setLoading(true);setNotice("");
  try{
   const [e,r,p]=await Promise.all([getEmployees({data:{site}}),getMechanicReviewQueue({data:{site}}),getMechanicProductivity({data:{site}})]);
   setEmployees(e.employees);setReviews(r.rows);setCandidates(r.employees);setProductivity(p.rows);
  }catch(err){setNotice(adminErrorMessage(err));}finally{setLoading(false);}
 }
 useEffect(()=>{void refresh();},[site]);
 const activeCount=employees.filter(e=>e.siteActive&&e.status==="Aktif").length;
 const inactiveCount=employees.length-activeCount;
 const jabatanSummary=useMemo(()=>{
  const groups=new Map<string,{label:string;total:number;active:number;inactive:number}>();
  for(const employee of employees){
   const label=employee.jobTitle.trim().replace(/\s+/g," ")||"Jabatan belum diisi";
   const key=label.toLocaleLowerCase("id-ID");
   const group=groups.get(key)??{label,total:0,active:0,inactive:0};
   group.total++;
   if(employee.siteActive&&employee.status==="Aktif")group.active++;else group.inactive++;
   groups.set(key,group);
  }
  return [...groups.values()].sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,"id"));
 },[employees]);
 const maxJabatan=Math.max(1,...jabatanSummary.map(group=>group.total));
 const activePercent=employees.length?activeCount/employees.length*100:0;
 const filtered=useMemo(()=>employees.filter(e=>{
  const q=query.trim().toLocaleLowerCase("id-ID");
  const match=!q||(e.nrp+" "+e.name+" "+e.jobTitle).toLocaleLowerCase("id-ID").includes(q);
  const active=e.siteActive&&e.status==="Aktif";
  return match&&(statusFilter==="all"||(statusFilter==="active"&&active)||(statusFilter==="inactive"&&!active));
 }),[employees,query,statusFilter]);
 const employeePageSize=employeePerPage;
 const employeePages=Math.max(1,Math.ceil(filtered.length/employeePageSize));
 const safeEmployeePage=Math.min(employeePage,employeePages);
 const visibleEmployees=filtered.slice((safeEmployeePage-1)*employeePageSize,safeEmployeePage*employeePageSize);
 const productivityPageSize=productivityPerPage;
 const productivityPages=Math.max(1,Math.ceil(productivity.length/productivityPageSize));
 const safeProductivityPage=Math.min(productivityPage,productivityPages);
 const visibleProductivity=productivity.slice((safeProductivityPage-1)*productivityPageSize,safeProductivityPage*productivityPageSize);
 const selectedMechanicEvents=useMemo(()=>{if(!selectedMechanic)return [];const target=selectedMechanic.full_name.trim().toLocaleLowerCase("id-ID");return snapshot.events.filter(event=>event.jenis==="GANTI KOMPONEN"&&(event.mechanicNameDisplay??event.mechanicName??"").split(",").some(name=>name.trim().replace(/\s+/g," ").toLocaleLowerCase("id-ID")===target)).sort((a,b)=>b.tanggal.localeCompare(a.tanggal)||b.id-a.id);},[selectedMechanic,snapshot.events]);
 useEffect(()=>{setEmployeePage(1);},[query,statusFilter]);
 const pending=reviews.filter(r=>r.status!=="verified");
 function openNew(){setLookupMessage("");setDraft({id:null,nrp:"",name:"",jobTitle:"",status:"Aktif"});}
 async function lookupEmployee(){
  const nrp=draft?.nrp.trim();if(!draft||draft.id!==null||!nrp||lookupBusy)return;
  setLookupBusy(true);setLookupMessage("");
  try{
   const result=await findEmployeeByNrp({data:{site,nrp}});
   if(result.found){
    setDraft(current=>current&&current.id===null&&current.nrp.trim().toUpperCase()===nrp.toUpperCase()
      ?{...current,nrp:result.employee.nrp,name:result.employee.name,jobTitle:result.employee.jobTitle,status:result.employee.status==="Nonaktif"?"Nonaktif":"Aktif"}:current);
    setLookupMessage(result.employee.siteActive
      ?"NRP ditemukan pada site ini. Data karyawan lama sudah diisikan."
      :"NRP ditemukan. Keanggotaan site sebelumnya tidak aktif dan akan diaktifkan kembali saat disimpan.");
   }else setLookupMessage("NRP belum terdaftar pada site ini. Silakan lengkapi data karyawan baru.");
  }catch(e){setLookupMessage(adminErrorMessage(e));}finally{setLookupBusy(false);}
 }
 function openEdit(e:Employee){setDraft({id:e.id,nrp:e.nrp,name:e.name,jobTitle:e.jobTitle,status:e.status==="Nonaktif"?"Nonaktif":"Aktif"});}
 async function submitEmployee(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!draft||busy)return;setBusy(true);setNotice("");
  try{
   const r=await saveEmployee({data:{site,id:draft.id,nrp:draft.nrp,name:draft.name,jobTitle:draft.jobTitle,status:draft.status}});
   if(!r.ok){setNotice(r.message);return;}
   setDraft(null);showToast(draft.id==null?"Karyawan berhasil ditambahkan.":"Data karyawan berhasil diperbarui.");
   await refresh();await router.invalidate();
  }catch(e){setNotice(adminErrorMessage(e));}finally{setBusy(false);}
 }
 async function deleteEmployeeRecord(employeeId:number){
  if(busy)return;setBusy(true);setNotice("");
  try{
   const r=await deleteEmployee({data:{site,id:employeeId}});
   if(!r.ok){setNotice(r.message);return;}
   setDraft(null);showToast("Master karyawan berhasil dihapus.");await refresh();await router.invalidate();
  }catch(e){setNotice(adminErrorMessage(e));}finally{setBusy(false);}
 }
 async function importFile(file?:File){
  if(!file)return;setNotice("");setImportError("");
  if(file.size>20_000_000){setNotice("File Excel terlalu besar (maksimal 20 MB).");if(fileRef.current)fileRef.current.value="";return;}
  setBusy(true);
  try{
   const wb=XLSX.read(await file.arrayBuffer(),{type:"array"});const ws=wb.Sheets[wb.SheetNames[0]];
   const raw=XLSX.utils.sheet_to_json<Record<string,unknown>>(ws,{defval:""});
   const headers=new Set(raw.flatMap(row=>Object.keys(row).map(k=>k.trim().toLocaleUpperCase("id-ID"))));
   if(!headers.has("NRP")||(!headers.has("NAMA")&&!headers.has("NAMA KARYAWAN")))
    throw new Error("Kolom NRP dan NAMA tidak ditemukan. Gunakan template Master Karyawan.");
   const existing=new Map(employees.map(e=>[e.nrp.trim().toUpperCase(),e]));
   const seen=new Set<string>();const rows:ImportRow[]=[];const errors:string[]=[];const samples:string[]=[];
   let total=0,added=0,updated=0,duplicate=0;
   raw.forEach((row,index)=>{
    const v:Record<string,string>={};for(const [k,val] of Object.entries(row))v[k.toString().trim().toLocaleUpperCase("id-ID")]=String(val??"").trim();
    const nrp=v.NRP??"",name=(v.NAMA??v["NAMA KARYAWAN"]??"").replace(/\s+/g," "),jobTitle=v.JABATAN??"",statusRaw=(v.STATUS??"").trim();
    if(!nrp&&!name&&!jobTitle&&!statusRaw)return; // baris kosong di akhir file
    total++;const line="Baris "+(index+2);
    if(nrp==="123456"&&name.toLocaleLowerCase("id-ID")==="nama karyawan"){errors.push(line+": baris contoh template, hapus sebelum impor.");return;}
    if(!nrp){errors.push(line+": NRP kosong.");return;}
    if(!name){errors.push(line+": nama kosong untuk NRP "+nrp+".");return;}
    if(nrp.length>40||name.length>160||jobTitle.length>120){errors.push(line+": NRP/nama/jabatan terlalu panjang untuk NRP "+nrp+".");return;}
    const status=statusRaw===""?"Aktif":statusRaw.toLocaleLowerCase("id-ID")==="aktif"?"Aktif":statusRaw.toLocaleLowerCase("id-ID")==="nonaktif"?"Nonaktif":null;
    if(!status){errors.push(line+': status "'+statusRaw+'" tidak dikenal untuk NRP '+nrp+". Isi Aktif atau Nonaktif.");return;}
    const key=nrp.toUpperCase();
    if(seen.has(key)){duplicate++;return;}
    seen.add(key);
    const found=existing.get(key);
    if(found&&found.name.trim().replace(/\s+/g," ").toLocaleLowerCase("id-ID")!==name.toLocaleLowerCase("id-ID")){
     errors.push(line+": NRP "+nrp+" sudah ada dengan nama berbeda ("+found.name+"). Periksa datanya.");return;
    }
    rows.push({nrp,name,jobTitle,status});
    if(found)updated++;else added++;
    if(samples.length<8)samples.push(nrp+" · "+name+(jobTitle?" · "+jobTitle:"")+" · "+status+(found?" (diperbarui)":" (baru)"));
   });
   if(!total)throw new Error("Tidak ada baris data. Pastikan kolom NRP dan NAMA terisi.");
   setImportReview({fileName:file.name,total,rows,added,updated,duplicate,errors,samples});
  }catch(e){setNotice(e instanceof Error?e.message:"File Excel tidak dapat dibaca.");}finally{setBusy(false);if(fileRef.current)fileRef.current.value="";}
 }
 async function confirmImport(){
  if(!importReview||busy||!importReview.rows.length||importReview.rows.length>2000)return;
  setBusy(true);setNotice("");setImportError("");
  try{
   const result=await importEmployees({data:{site,rows:importReview.rows}});
   if(!result.ok)throw new Error(result.message);
   const skipped=importReview.duplicate+importReview.errors.length;
   showToast(result.count+" karyawan berhasil diimpor."+(skipped?" "+skipped+" baris dilewati (duplikat/error).":""));
   setImportReview(null);await refresh();await router.invalidate();
  }catch(e){setImportError(e instanceof Error?e.message:"Impor gagal. Periksa file lalu coba lagi.");}finally{setBusy(false);}
 }
 function exportEmployees(){
  const rows=filtered.map((e,index)=>({NO:index+1,NRP:e.nrp,NAMA:e.name,JABATAN:e.jobTitle,STATUS:e.status,STATUS_SITE:e.siteActive?"Aktif":"Tidak aktif"}));
  const ws=XLSX.utils.json_to_sheet(rows);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"DATA_KARYAWAN");XLSX.writeFile(wb,"Data_Karyawan_"+site+".xlsx");
 }
 function downloadTemplate(){
  const ws=XLSX.utils.aoa_to_sheet([["NRP","NAMA","JABATAN","STATUS"],["123456","Nama Karyawan","Mekanik","Aktif"]]);
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"KARYAWAN");XLSX.writeFile(wb,"Template_Master_Karyawan.xlsx");
 }
 async function verify(row:Review){
  const employeeId=Number(chosen[row.id]);if(!employeeId||busy)return;
  setBusy(true);setNotice("");
  try{const result=await verifyEventMechanic({data:{site,reviewId:row.id,employeeId}});if(!result.ok){setNotice(result.message);return;}
   showToast("Nama mekanik berhasil diverifikasi.");await refresh();await router.invalidate();
  }catch(e){setNotice(adminErrorMessage(e));}finally{setBusy(false);}
 }
 return <div className="min-w-0 space-y-3">
  <PageHeader icon={Users} eyebrow="Karyawan / Direktori" title="Master Karyawan"
   description="Identitas, status, dan verifikasi mekanik."
   actions={admin?<Button variant="primary" className="min-h-11 min-w-0 whitespace-nowrap px-3 lg:min-h-10" aria-label="Tambah karyawan" title="Tambah karyawan" onClick={openNew}><Plus className="size-4 shrink-0"/>Tambah karyawan</Button>:null}/>
  {notice?<Alert tone="danger" title="Belum berhasil">{notice}</Alert>:null}
  <BentoGrid className="auto-rows-fr gap-2.5 md:grid-cols-4" aria-busy={loading}>
   <KpiCard label="Total karyawan" value={loading?"…":employees.length} unit="karyawan" hint={loading?"Memuat data karyawan…":"Seluruh karyawan di site ini"} icon={Users} tone="steel"/>
   <KpiCard label="Karyawan aktif" value={loading?"…":activeCount} unit="karyawan" hint={loading?"Memuat data karyawan…":"Aktif dan siap dipilih"} icon={UserCheck} tone="ok"/>
   <KpiCard label="Karyawan nonaktif" value={loading?"…":inactiveCount} unit="karyawan" hint={loading?"Memuat data karyawan…":"Tidak aktif di site ini"} icon={UserX} tone="neutral"/>
   <KpiCard label="Perlu verifikasi" value={loading?"…":pending.length} unit="nama" hint={loading?"Memuat data karyawan…":"Nama lama belum terverifikasi"} icon={ShieldCheck} tone="prepare"/>
  </BentoGrid>
  <RingkasanKaryawan className="lg:hidden" loading={loading} total={employees.length} activeCount={activeCount} inactiveCount={inactiveCount} activePercent={activePercent} jabatanSummary={jabatanSummary} maxJabatan={maxJabatan}/>

  <div className="grid min-w-0 items-stretch gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
  <SectionCard title="Daftar karyawan" description="Identitas, jabatan, dan status site." className="flex min-w-0 flex-col [&>div:last-child]:flex [&>div:last-child]:min-h-0 [&>div:last-child]:min-w-0 [&>div:last-child]:flex-1 [&>div:last-child]:flex-col">
   <Toolbar className="sticky top-16 z-20 mb-3 bg-card pb-2 md:flex-row lg:top-[65px] md:items-stretch [&>div:first-child]:md:w-auto [&>div:first-child]:md:flex-1 [&>div:last-child]:md:w-48 [&>div:last-child]:md:shrink-0 [&>div:last-child]:md:grid-cols-1 md:[&>div:last-child>*:only-child]:col-span-1"
    search={<label className="block min-w-0"><span className="mb-1 block text-[13px] font-medium text-ink">Cari karyawan</span><span className="relative block min-w-0"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"/><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nama, NRP, atau jabatan" className="pl-9"/></span></label>}
    filters={<div className="min-w-0"><SelectField label="Status karyawan" value={statusFilter} onChange={setStatusFilter} options={[{value:"all",label:"Semua status"},{value:"active",label:"Aktif"},{value:"inactive",label:"Nonaktif"}]}/></div>}
   />
   <div className="mb-3 grid min-w-0 grid-cols-2 gap-2 min-[640px]:flex min-[640px]:flex-wrap min-[640px]:justify-end [&_button]:min-h-11 [&_button]:w-full [&_button]:min-w-0 [&_button]:whitespace-nowrap [&_button]:px-2.5 lg:[&_button]:min-h-10 min-[640px]:[&_button]:w-auto min-[640px]:[&_button]:min-w-36 [&>button:last-of-type:nth-of-type(odd)]:col-span-2 min-[640px]:[&>button:last-of-type:nth-of-type(odd)]:col-span-1">
     <Button variant="secondary" size="sm" aria-label="Unduh data karyawan" title="Unduh data karyawan" onClick={exportEmployees}><Download className="size-4 shrink-0"/>Unduh Excel</Button><Button variant="secondary" size="sm" aria-label="Unduh template karyawan" title="Unduh template karyawan" onClick={downloadTemplate}><FileDown className="size-4 shrink-0"/>Unduh template</Button>
     {admin?<><Button variant="secondary" size="sm" aria-label="Impor Excel karyawan" title="Impor Excel karyawan" disabled={busy} onClick={()=>fileRef.current?.click()}><Upload className="size-4 shrink-0"/>Impor Excel</Button><input ref={fileRef} type="file" accept=".xlsx,.xls" className="sr-only" onChange={e=>void importFile(e.target.files?.[0])}/></>:null}
     <Button variant="secondary" size="sm" aria-label="Muat ulang data karyawan" title="Muat ulang data karyawan" onClick={()=>void refresh()} disabled={loading}><RefreshCw className="size-4 shrink-0"/>{loading?"Memuat…":"Muat ulang"}</Button>
   </div>
   <div className="flex min-w-0 flex-1 flex-col">
    {loading?<div role="status" aria-label="Memuat data karyawan" className="space-y-2 rounded-2xl border border-line p-4"><p className="text-sm font-medium text-muted">Memuat data karyawan…</p>{[0,1,2,3].map(i=><div key={i} className="h-10 animate-pulse rounded-lg bg-soft" aria-hidden="true"/>)}</div>:filtered.length?<>
     <div className="grid min-w-0 gap-2 md:hidden" aria-label="Daftar karyawan">
      {visibleEmployees.map(e=><ListRow key={e.id} className="h-auto"
       title={<span className="flex min-w-0 items-center gap-2.5"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-steel/10 text-xs font-bold text-steel">{e.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join("").toUpperCase()}</span><span className="min-w-0 break-words leading-snug" title={e.name}>{e.name}</span></span>}
       meta={<><span className="font-mono">{e.nrp}</span> · {e.jobTitle||"Jabatan belum diisi"}</>}
       badge={<Badge tone={e.status==="Aktif"&&e.siteActive?"ok":"danger"} className="shrink-0 whitespace-nowrap" title={e.siteActive?e.status:"Tidak aktif di site"}>{e.siteActive?e.status:"Tidak aktif"}</Badge>}
       actions={admin?<RowAction kind="edit" aria-label={"Ubah "+e.name} onClick={()=>openEdit(e)}/>:undefined}
      />)}
     </div>
     <div className="hidden max-h-[24rem] min-w-0 flex-1 overflow-auto border-y border-line md:block lg:max-h-none" role="region" aria-label="Tabel karyawan" tabIndex={0}>
      <table className="w-full min-w-[26rem] table-fixed text-left text-[13px] xl:min-w-[30rem]"><colgroup><col className="hidden w-12 xl:table-column"/><col className="w-28"/><col/><col className="hidden 2xl:table-column"/><col className="w-28"/>{admin?<col className="w-24"/>:null}</colgroup><thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted"><tr><th scope="col" className="hidden h-10 w-12 px-3 py-2 font-semibold xl:table-cell">No</th><th scope="col" className="h-10 px-3 py-2 font-semibold">NRP</th><th scope="col" className="h-10 px-3 py-2 font-semibold">Nama</th><th scope="col" className="hidden h-10 px-3 py-2 font-semibold 2xl:table-cell">Jabatan</th><th scope="col" className="h-10 px-3 py-2 font-semibold">Status</th>{admin?<th scope="col" className="sticky right-0 z-40 shadow-[-12px_0_12px_-12px_rgb(0_0_0/0.25)] h-10 border-l border-line bg-soft px-3 py-2 text-right font-semibold">Aksi</th>:null}</tr></thead><tbody>{visibleEmployees.map((e,i)=><tr key={e.id} className="border-t border-line/70 even:bg-soft/30 hover:bg-soft"><td className="hidden px-3 py-2 tabular-nums text-muted xl:table-cell">{(safeEmployeePage-1)*employeePageSize+i+1}</td><td className="break-words px-3 py-2 font-mono" title={e.nrp}>{e.nrp}</td><td className="break-words px-3 py-2 font-semibold" title={e.name}>{e.name}</td><td className="hidden break-words px-3 py-2 text-muted 2xl:table-cell" title={e.jobTitle||undefined}>{e.jobTitle||"Belum diisi"}</td><td className="px-3 py-2"><Badge tone={e.status==="Aktif"&&e.siteActive?"ok":"danger"} className="whitespace-nowrap" title={e.siteActive?e.status:"Tidak aktif di site"}>{e.siteActive?e.status:"Tidak aktif"}</Badge></td>{admin?<td className="sticky right-0 z-10 shadow-[-12px_0_12px_-12px_rgb(0_0_0/0.25)] border-l border-line bg-card px-3 py-2"><div className="flex justify-end"><RowAction kind="edit" className="min-w-20" aria-label={"Ubah "+e.name} onClick={()=>openEdit(e)}/></div></td>:null}</tr>)}</tbody></table>
     </div>
     <div className="mt-2 flex min-w-0 flex-col gap-2 border-t border-line py-2.5 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs tabular-nums text-muted" aria-live="polite">{filtered.length?(safeEmployeePage-1)*employeePageSize+1:0}–{Math.min(safeEmployeePage*employeePageSize,filtered.length)} dari {filtered.length.toLocaleString("id-ID")} karyawan</p><PageControls page={safeEmployeePage} pageCount={employeePages} perPage={employeePerPage} sizes={[10,20,50]} noun="Karyawan" onPage={setEmployeePage} onPerPage={n=>{setEmployeePerPage(n);setEmployeePage(1);}}/></div>
    </>:<div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-line p-5 text-center"><Users className="mx-auto size-8 text-muted"/><p className="mt-2 text-sm font-semibold">Tidak ada karyawan ditemukan</p><p className="mt-1 text-xs text-muted">Ubah kata cari atau filter.</p>{admin?<Button className="mt-3" size="sm" aria-label="Tambah karyawan" onClick={openNew}><Plus className="size-4 shrink-0"/>Tambah karyawan</Button>:null}</div>}
   </div>
   <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted"><span className="min-w-0 tabular-nums">{loading?"Memuat data karyawan…":`${filtered.length} dari ${employees.length} karyawan · ${employeePerPage} per halaman`}</span><span className="shrink-0 whitespace-nowrap">Excel: NRP, NAMA, JABATAN, STATUS</span></div>
   <RingkasanKaryawan testId="ringkasan-karyawan" className="mt-3 hidden lg:flex" loading={loading} total={employees.length} activeCount={activeCount} inactiveCount={inactiveCount} activePercent={activePercent} jabatanSummary={jabatanSummary} maxJabatan={maxJabatan}/>
  </SectionCard>

  <div className="flex min-w-0 flex-col gap-3">
   <SectionCard title="Verifikasi mekanik" description="Nama lama belum diubah."
    actions={<span className="inline-flex min-h-11 shrink-0 items-center justify-center justify-self-end whitespace-nowrap rounded-lg bg-amber-bg px-2.5 text-xs font-semibold tabular-nums text-amber lg:min-h-10">{loading?"Memuat…":`${pending.length} menunggu`}</span>}>
    <dl className="mb-2 grid grid-cols-3 divide-x divide-line border-y border-line text-xs [&>div]:min-w-0 [&>div]:px-3 [&>div]:py-2 [&>div:first-child]:pl-0">
     <div><dt className="break-words text-[11px] font-medium text-muted">Menunggu</dt><dd className="mt-0.5 text-sm font-bold tabular-nums text-amber">{loading?"…":pending.length.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">nama</span></dd></div>
     <div><dt className="break-words text-[11px] font-medium text-muted">Terverifikasi</dt><dd className="mt-0.5 text-sm font-bold tabular-nums text-ok">{loading?"…":reviews.filter(r=>r.status==="verified").length.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">nama</span></dd></div>
     <div><dt className="break-words text-[11px] font-medium text-muted">Kandidat karyawan</dt><dd className="mt-0.5 text-sm font-bold tabular-nums text-ink">{loading?"…":candidates.length.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">orang</span></dd></div>
    </dl>
    <div className="space-y-2 pr-1 md:max-h-[18rem] md:overflow-y-auto md:overscroll-contain lg:max-h-[13rem]">
     {loading?<div role="status" className="space-y-2 p-2"><p className="text-sm font-medium text-muted">Memuat data verifikasi…</p><div className="h-12 animate-pulse rounded-lg bg-soft" aria-hidden="true"/><div className="h-12 animate-pulse rounded-lg bg-soft" aria-hidden="true"/></div>:pending.length?pending.slice(0,10).map(row=><div key={row.id} className="border-b border-line px-1 py-2.5 last:border-b-0">
      <div className="flex min-w-0 items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold leading-snug" title={row.raw_name}>{row.raw_name}</p><p className="mt-1 break-words text-xs leading-snug text-muted" title={`${row.cn_unit} · ${row.komponen} · ${formatDate(row.tanggal)}`}>{row.cn_unit} · {row.komponen} · {formatDate(row.tanggal)}</p></div><Badge tone="warning" className="shrink-0 whitespace-nowrap">{row.status==="pending"?"Menunggu verifikasi":row.status}</Badge></div>
      {admin?<div className="mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-stretch gap-2 [&>*]:min-w-0"><SelectField label="Pilih karyawan" value={chosen[row.id]??""} onChange={v=>setChosen(old=>({...old,[row.id]:v}))} options={[{value:"",label:"Pilih karyawan"},...candidates.map(e=>({value:String(e.id),label:e.name+" · "+e.nrp}))]}/><Button className="min-h-11 shrink-0 self-end justify-center lg:min-h-10" aria-label={`Verifikasi ${row.raw_name}`} disabled={busy||!chosen[row.id]} onClick={()=>void verify(row)}><ShieldCheck className="size-4 shrink-0"/>Verifikasi</Button></div>:null}
     </div>):<div className="rounded-xl bg-soft px-3 py-3"><p className="text-sm font-semibold text-ink">Semua nama lama sudah terverifikasi.</p><p className="mt-1 text-xs leading-relaxed text-muted">Nama mekanik di catatan baru langsung terhubung ke karyawan. Antrean baru muncul bila ada nama lama yang belum dikenal.</p></div>}
     {pending.length>10?<p className="px-1 pt-2 text-xs text-muted">Menampilkan 10 dari {pending.length} nama. Verifikasi dulu, sisanya muncul setelahnya.</p>:null}
    </div>
   </SectionCard>
   <SectionCard title="Pekerjaan mekanik" description="Dari riwayat terverifikasi." className="flex flex-1 flex-col [&>div:last-child]:flex [&>div:last-child]:flex-1 [&>div:last-child]:flex-col">
    {loading?<div role="status" className="space-y-2"><p className="text-sm font-medium text-muted">Memuat pekerjaan mekanik…</p><div className="h-10 animate-pulse rounded-lg bg-soft" aria-hidden="true"/><div className="h-10 animate-pulse rounded-lg bg-soft" aria-hidden="true"/></div>:!productivity.length?<p className="grid min-h-24 flex-1 place-items-center rounded-xl bg-soft px-3 py-4 text-center text-sm text-muted">Belum ada aktivitas terverifikasi.</p>:<div className="flex min-h-0 flex-1 flex-col">
    <div className="max-h-[18rem] min-w-0 flex-1 scroll-pt-10 overflow-auto border-y border-line pb-2 lg:max-h-none" role="region" aria-label="Tabel pekerjaan mekanik" tabIndex={0}><table className="w-full table-fixed text-left text-[13px]"><colgroup><col/><col className="w-20"/><col className="hidden w-20 min-[420px]:table-column"/><col className="hidden w-32 2xl:table-column"/></colgroup><thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted"><tr><th scope="col" className="h-10 px-3 py-2 font-semibold">Mekanik</th><th scope="col" className="h-10 px-3 py-2 text-right font-semibold">Ganti part</th><th scope="col" className="hidden h-10 px-3 py-2 text-right font-semibold min-[420px]:table-cell">Unit</th><th scope="col" className="hidden h-10 px-3 py-2 font-semibold 2xl:table-cell">Terakhir</th></tr></thead><tbody>{visibleProductivity.map(p=><tr key={p.employee_id} className="border-t border-line/70 even:bg-soft/30 hover:bg-soft"><td className="min-w-0 px-3 py-2"><button type="button" title={p.full_name} className="flex min-h-11 w-full min-w-0 items-center break-words text-left font-semibold leading-snug text-steel underline-offset-2 hover:underline focus-visible:rounded-sm lg:min-h-10" onClick={()=>setSelectedMechanic(p)} aria-label={"Lihat pekerjaan "+p.full_name}>{p.full_name}</button><span className="block break-words text-[11px] leading-snug text-muted" title={`${p.nrp}${p.job_title?" · "+p.job_title:""}`}>{p.nrp}{p.job_title?" · "+p.job_title:""}</span></td><td className="px-3 py-2 text-right font-bold tabular-nums text-steel">{p.replacement_count.toLocaleString("id-ID")}</td><td className="hidden px-3 py-2 text-right tabular-nums min-[420px]:table-cell">{p.unit_count.toLocaleString("id-ID")}</td><td className="hidden whitespace-nowrap px-3 py-2 text-xs text-muted 2xl:table-cell">{formatDate(p.last_activity)}</td></tr>)}</tbody></table></div>
    <div className="mt-2 flex min-w-0 flex-col gap-2 border-t border-line py-2.5 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs tabular-nums text-muted" aria-live="polite">{productivity.length?(safeProductivityPage-1)*productivityPageSize+1:0}–{Math.min(safeProductivityPage*productivityPageSize,productivity.length)} dari {productivity.length.toLocaleString("id-ID")} mekanik</p><PageControls page={safeProductivityPage} pageCount={productivityPages} perPage={productivityPerPage} sizes={[10,20,50]} noun="Mekanik" onPage={setProductivityPage} onPerPage={n=>{setProductivityPerPage(n);setProductivityPage(1);}}/></div>
    </div>}
   </SectionCard>
  </div>
  </div>

  <Modal open={importReview!==null} size="lg" title="Tinjau impor karyawan" description={importReview?"File: "+importReview.fileName+" · Site tujuan: "+(app.active?.nama??site)+". Belum ada data yang disimpan.":""} onClose={()=>!busy&&setImportReview(null)}>
   {importReview?<div className="space-y-3">
    {importError?<Alert tone="danger" title="Impor belum berhasil">{importError}</Alert>:null}
    <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3 lg:grid-cols-5">
     {[{label:"Total",value:importReview.total,tone:"text-ink"},{label:"Baru",value:importReview.added,tone:"text-ok"},{label:"Diperbarui",value:importReview.updated,tone:"text-steel"},{label:"Duplikat",value:importReview.duplicate,tone:importReview.duplicate?"text-amber":"text-muted"},{label:"Error",value:importReview.errors.length,tone:importReview.errors.length?"text-danger":"text-muted"}].map((item,index)=><div key={item.label} className={`flex min-w-0 rounded-xl border border-line bg-soft/30 px-3 py-2.5 ${index===4?"col-span-2 flex-row items-center justify-between gap-3 min-[420px]:col-span-1 min-[420px]:flex-col min-[420px]:items-stretch":"flex-col"}`}><p className="text-xs leading-tight text-muted">{item.label}</p><p className={`text-lg font-bold tabular-nums ${item.tone} ${index===4?"min-[420px]:mt-auto min-[420px]:pt-1":"mt-auto pt-1"}`}>{item.value.toLocaleString("id-ID")}</p></div>)}
    </div>
    {importReview.samples.length?<div className="rounded-xl border border-line p-3"><p className="text-xs font-semibold">Contoh data</p><ul className="mt-1.5 max-h-24 space-y-1 overflow-y-auto text-xs text-muted">{importReview.samples.map((s,i)=><li key={i} className="break-words" title={s}>{s}</li>)}</ul></div>:null}
    {importReview.errors.length?<div className="rounded-xl border border-danger/40 bg-danger-bg p-3" role="alert"><p className="text-xs font-bold text-danger">{importReview.errors.length} baris error tidak akan disimpan.</p><ul className="mt-2 max-h-36 list-disc space-y-1 overflow-y-auto pl-4 text-xs text-danger">{importReview.errors.slice(0,15).map((s,i)=><li key={i}>{s}</li>)}</ul>{importReview.errors.length>15?<p className="mt-1 text-xs text-danger">+{importReview.errors.length-15} error lainnya.</p>:null}</div>:null}
    {importReview.duplicate>0?<p className="text-xs text-muted">{importReview.duplicate.toLocaleString("id-ID")} baris duplikat NRP di dalam file dilewati; baris pertama yang dipakai.</p>:null}
    {importReview.rows.length>2000?<p className="text-xs font-medium text-danger" role="alert">Baris valid {importReview.rows.length.toLocaleString("id-ID")} melebihi batas 2.000 baris per impor. Pecah file menjadi beberapa bagian.</p>:null}
    {!importReview.rows.length?<p className="text-xs text-muted">Tidak ada baris valid untuk disimpan. Perbaiki file lalu impor ulang.</p>:null}
    <DialogFooter>
     <Button type="button" variant="secondary" disabled={busy} className="w-full" onClick={()=>setImportReview(null)}>Batal</Button>
     <Button type="button" variant="primary" aria-label={`Impor ${importReview.rows.length} karyawan`} loading={busy} loadingText="Mengimpor…" disabled={!importReview.rows.length||importReview.rows.length>2000} className="w-full" onClick={()=>void confirmImport()}><Upload className="size-4 shrink-0"/>Impor {importReview.rows.length.toLocaleString("id-ID")}</Button>
    </DialogFooter>
   </div>:null}
  </Modal>
  <Modal open={draft!==null} title={draft?.id==null?"Tambah karyawan":"Ubah karyawan"} description="NRP: identitas utama riwayat mekanik." onClose={()=>!busy&&setDraft(null)}>
   {notice?<Alert tone="danger" title="Data belum tersimpan" className="mb-3">{notice}</Alert>:null}
   {draft?<form className="space-y-3" onSubmit={e=>void submitEmployee(e)}>
    <FormGrid>
    <Field label="NRP"><Input required maxLength={40} value={draft.nrp} onChange={e=>{setLookupMessage("");setDraft(v=>v?{...v,nrp:e.target.value}:v);}} onBlur={()=>void lookupEmployee()} placeholder="Masukkan NRP"/>{lookupBusy?<p className="mt-1 text-xs text-muted">Memeriksa NRP…</p>:lookupMessage?<p className="mt-1 text-xs text-muted">{lookupMessage}</p>:<p className="mt-1 text-xs text-muted">Setelah NRP diisi, data lama akan dicari otomatis.</p>}</Field>
    <Field label="Nama lengkap"><Input required maxLength={160} value={draft.name} onChange={e=>setDraft(v=>v?{...v,name:e.target.value}:v)} placeholder="Nama sesuai data resmi"/></Field>
    <Field label="Jabatan"><Input maxLength={120} value={draft.jobTitle} onChange={e=>setDraft(v=>v?{...v,jobTitle:e.target.value}:v)} placeholder="Mekanik, PJO, Pengawas"/></Field>
    <SelectField label="Status karyawan" value={draft.status} onChange={v=>setDraft(old=>old?{...old,status:v as "Aktif"|"Nonaktif"}:old)} options={[{value:"Aktif",label:"Aktif"},{value:"Nonaktif",label:"Nonaktif"}]}/>
    </FormGrid>
    <p className="rounded-xl border border-line bg-soft/70 p-3 text-xs leading-relaxed text-muted">Identitas bersama semua site. Ganti nama tampil di riwayat terhubung; teks lama tetap tersimpan.</p>
    <div className="mt-1 space-y-3">
     <DialogFooter>
      <Button type="button" variant="secondary" disabled={busy} className="w-full" onClick={()=>setDraft(null)}>Batal</Button>
      <Button type="submit" variant="primary" loading={busy} className="w-full"><UserCheck className="size-4"/>Simpan</Button>
     </DialogFooter>
     {superadmin&&draft.id!==null?<DeleteButton showLabel label="Hapus" title={"Hapus master karyawan "+draft.name+"?"} description="Penghapusan hanya diizinkan jika karyawan tidak memiliki riwayat mekanik dan tidak terdaftar di site lain. Data historis yang terhubung tidak akan dihapus." onConfirm={()=>void deleteEmployeeRecord(draft.id!)} disabled={busy}/>:null}
    </div>
   </form>:null}
  </Modal>
  <Modal open={selectedMechanic!==null} size="lg" title={selectedMechanic?.full_name??"Ringkasan mekanik"} description={selectedMechanic?selectedMechanic.nrp+" · "+(selectedMechanic.job_title||"Jabatan kosong")+" · Riwayat terverifikasi":""} onClose={()=>setSelectedMechanic(null)}>
   {selectedMechanic?<div className="space-y-3">
    <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-line [&>div]:border-line [&>div]:bg-soft/60 [&>div:not(:last-child)]:border-r"><div className="min-w-0 px-2.5 py-2.5"><p className="text-[11px] leading-tight text-muted">Ganti part</p><p className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums text-steel">{selectedMechanicEvents.length.toLocaleString("id-ID")}</p></div><div className="min-w-0 px-2.5 py-2.5"><p className="text-[11px] leading-tight text-muted">Unit</p><p className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums text-steel">{new Set(selectedMechanicEvents.map(e=>e.cn)).size.toLocaleString("id-ID")}</p></div><div className="min-w-0 px-2.5 py-2.5"><p className="text-[11px] leading-tight text-muted">Jenis part</p><p className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums text-steel">{new Set(selectedMechanicEvents.map(e=>e.komponen).filter(Boolean)).size.toLocaleString("id-ID")}</p></div></div>
    <div className="overflow-hidden rounded-xl border border-line"><div className="border-b border-line px-3 py-2"><h3 className="text-sm font-semibold">Riwayat pekerjaan</h3></div><div className="max-h-[min(55dvh,26rem)] divide-y divide-line overflow-y-auto overscroll-contain">{selectedMechanicEvents.map(event=><div key={event.id} className="grid min-w-0 gap-1 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"><div className="min-w-0"><p className="break-words text-sm font-semibold leading-snug" title={`${event.cn} · ${event.komponen||"Part tidak tercatat"}`}>{event.cn} · {event.komponen||"Part kosong"}</p><p className="mt-1 break-words text-xs text-muted">{formatDate(event.tanggal)} · {event.hm==null?"HM kosong":formatHm(event.hm)+" HM"}</p>{event.problem?<p className="mt-1 break-words text-xs" title={event.problem}>{event.problem}</p>:null}</div><span className="whitespace-nowrap text-[11px] font-semibold text-steel sm:text-right">Ganti part</span></div>)}{!selectedMechanicEvents.length?<p className="p-5 text-center text-sm text-muted">Belum ada riwayat terverifikasi.</p>:null}</div></div>
   </div>:null}
  </Modal>
 </div>;
}

function RingkasanKaryawan({loading,total,activeCount,inactiveCount,activePercent,jabatanSummary,maxJabatan,className,testId}:{loading:boolean;total:number;activeCount:number;inactiveCount:number;activePercent:number;jabatanSummary:{label:string;total:number;active:number;inactive:number}[];maxJabatan:number;className?:string;testId?:string}){
 return <div data-testid={testId} className={`flex min-h-0 shrink-0 flex-col rounded-2xl border border-line bg-soft/30 p-3 sm:p-3.5 ${className??""}`}>
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
     <div className="min-w-0">
      <h3 className="text-sm font-semibold text-ink">Ringkasan karyawan</h3>
      <p className="mt-0.5 text-xs leading-relaxed text-muted">Komposisi jabatan dan status di site ini.</p>
     </div>
     <p className="shrink-0 text-right"><span className="block text-xl font-bold leading-none tabular-nums text-ink">{loading?"…":total.toLocaleString("id-ID")}</span><span className="mt-1 block text-[11px] font-medium text-muted">karyawan</span></p>
    </div>
    <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-line/50" role="img" aria-label={`Aktif ${activeCount} karyawan, nonaktif ${inactiveCount} karyawan`}>
     <div className="h-full bg-ok" style={{width:`${activePercent}%`}}/>
     <div className="h-full bg-danger/60" style={{width:`${total?100-activePercent:0}%`}}/>
    </div>
    <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
     <p className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-card px-2.5 py-2"><span className="flex min-w-0 items-center gap-1.5 font-medium text-ink"><span className="size-2 shrink-0 rounded-full bg-ok" aria-hidden="true"/>Aktif</span><span className="shrink-0 font-bold tabular-nums text-ink">{loading?"…":`${activeCount.toLocaleString("id-ID")} (${activePercent.toLocaleString("id-ID",{maximumFractionDigits:1})}%)`}</span></p>
     <p className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-card px-2.5 py-2"><span className="flex min-w-0 items-center gap-1.5 font-medium text-ink"><span className="size-2 shrink-0 rounded-full bg-danger/60" aria-hidden="true"/>Nonaktif</span><span className="shrink-0 font-bold tabular-nums text-ink">{loading?"…":`${inactiveCount.toLocaleString("id-ID")} (${(total?100-activePercent:0).toLocaleString("id-ID",{maximumFractionDigits:1})}%)`}</span></p>
    </div>
    {loading?<div role="status" className="mt-2 grid min-h-24 place-items-center rounded-xl border border-dashed border-line bg-card/70 px-3 py-4 text-center"><p className="text-sm font-medium text-muted">Memuat ringkasan karyawan…</p></div>:jabatanSummary.length?<ul className="mt-2 grid min-h-0 grid-cols-2 gap-2" aria-label="Jumlah karyawan per jabatan">
     {jabatanSummary.map(group=><li key={group.label} className="flex min-w-0 flex-col justify-center rounded-xl border border-line bg-card px-3 py-2.5">
      <div className="flex min-w-0 items-start justify-between gap-3">
       <p className="min-w-0 break-words text-[13px] font-semibold leading-snug text-ink" title={group.label}>{group.label}</p>
       <p className="shrink-0 text-base font-bold leading-none tabular-nums text-steel">{group.total.toLocaleString("id-ID")}</p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-soft" aria-hidden="true"><div className="h-full rounded-full bg-steel" style={{width:`${group.total/maxJabatan*100}%`}}/></div>
      <p className="mt-1.5 text-[11px] tabular-nums text-muted">{group.active.toLocaleString("id-ID")} aktif · {group.inactive.toLocaleString("id-ID")} nonaktif</p>
     </li>)}
    </ul>:<div className="mt-2 grid min-h-24 place-items-center rounded-xl border border-dashed border-line bg-card/70 px-3 py-4 text-center">
     <div><p className="text-sm font-semibold text-ink">Belum ada data jabatan</p><p className="mt-1 text-xs leading-relaxed text-muted">Ringkasan jabatan muncul setelah karyawan ditambahkan.</p></div>
    </div>}
   </div>;
}
