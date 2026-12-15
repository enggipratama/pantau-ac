import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Users, UserCheck, UserX, Upload, Download, Plus, Search, RefreshCw, ShieldCheck, ChevronLeft, ChevronRight } from "lucide-react";
import * as XLSX from "xlsx";
import { PageHeader } from "@/components/page-header";
import { Alert } from "@/components/alert";
import { showToast } from "@/lib/toast";
import { adminErrorMessage, useAppContext, useIsAdmin, useSiteKode, useSnapshot } from "@/lib/role";
import { getEmployees, findEmployeeByNrp, saveEmployee, deleteEmployee, importEmployees, getMechanicReviewQueue, verifyEventMechanic, getMechanicProductivity } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { KpiCard } from "@/components/ui/kpi-card";
import { Modal, Field } from "@/components/ui";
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

function CompactPagination({page,pages,total,onChange,label}:{page:number;pages:number;total:number;onChange:(page:number)=>void;label:string}){
 if(pages<=1)return null;
 return <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-3 text-xs text-muted sm:px-4"><span>{label}: halaman {page} dari {pages} · {total.toLocaleString("id-ID")} data</span><div className="flex items-center gap-1"><button type="button" aria-label="Halaman sebelumnya" disabled={page<=1} onClick={()=>onChange(page-1)} className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-card text-ink transition-colors hover:bg-soft disabled:pointer-events-none disabled:opacity-40"><ChevronLeft className="size-4"/></button><button type="button" aria-label="Halaman berikutnya" disabled={page>=pages} onClick={()=>onChange(page+1)} className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-card text-ink transition-colors hover:bg-soft disabled:pointer-events-none disabled:opacity-40"><ChevronRight className="size-4"/></button></div></div>;
}

function EmployeePage(){
 const app=useAppContext();const site=useSiteKode();const admin=useIsAdmin();const snapshot=useSnapshot();const superadmin=snapshot.role==="superadmin";const router=useRouter();
 const [employees,setEmployees]=useState<Employee[]>([]);const [reviews,setReviews]=useState<Review[]>([]);const [candidates,setCandidates]=useState<Candidate[]>([]);const [productivity,setProductivity]=useState<Productivity[]>([]);
 const [loading,setLoading]=useState(true);const [query,setQuery]=useState("");const [statusFilter,setStatusFilter]=useState("all");const [notice,setNotice]=useState("");
 const [employeePage,setEmployeePage]=useState(1);const [productivityPage,setProductivityPage]=useState(1);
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
 const filtered=useMemo(()=>employees.filter(e=>{
  const q=query.trim().toLocaleLowerCase("id-ID");
  const match=!q||(e.nrp+" "+e.name+" "+e.jobTitle).toLocaleLowerCase("id-ID").includes(q);
  const active=e.siteActive&&e.status==="Aktif";
  return match&&(statusFilter==="all"||(statusFilter==="active"&&active)||(statusFilter==="inactive"&&!active));
 }),[employees,query,statusFilter]);
 const employeePageSize=10;
 const employeePages=Math.max(1,Math.ceil(filtered.length/employeePageSize));
 const safeEmployeePage=Math.min(employeePage,employeePages);
 const visibleEmployees=filtered.slice((safeEmployeePage-1)*employeePageSize,safeEmployeePage*employeePageSize);
 const productivityPageSize=8;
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
 return <div className="min-w-0 space-y-3 sm:space-y-4">
  <PageHeader icon={Users} eyebrow="Karyawan / Direktori" title="Master Karyawan"
   description="Kelola identitas karyawan site, status keaktifan, dan verifikasi nama mekanik pada riwayat lama."
   actions={<div className="flex w-full flex-wrap items-center gap-2 sm:w-auto"><span className="inline-flex min-h-9 items-center rounded-lg border border-line bg-card px-3 text-xs text-muted">{app.active?.nama??site}</span>{admin?<Button size="sm" variant="primary" onClick={openNew}><Plus className="size-4"/>Tambah karyawan</Button>:null}</div>}/>
  {notice?<Alert tone="danger" title="Belum berhasil">{notice}</Alert>:null}
  <div className="grid grid-cols-2 items-stretch gap-3 xl:grid-cols-4">
   <KpiCard label="Total karyawan" value={employees.length} hint="Terdaftar pada site" icon={Users} tone="steel"/>
   <KpiCard label="Aktif" value={activeCount} hint="Siap dipilih untuk input" icon={UserCheck} tone="ok"/>
   <KpiCard label="Nonaktif" value={inactiveCount} hint="Tidak tersedia untuk input" icon={UserX} tone="neutral"/>
   <KpiCard label="Perlu verifikasi" value={pending.length} hint="Nama historis belum cocok" icon={ShieldCheck} tone="prepare"/>
  </div>

  <Card className="min-w-0">
   <div className="mb-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
    <div><h2 className="text-[15px] font-semibold sm:text-base">Daftar karyawan</h2><p className="mt-1 text-xs text-muted">Data identitas, jabatan, dan status keanggotaan pada site aktif.</p></div>
    <div className="flex w-full flex-wrap items-center gap-1.5 sm:gap-2 lg:w-auto">
     <Button variant="secondary" size="sm" onClick={exportEmployees}><Download className="size-4"/>Unduh data</Button><Button variant="secondary" size="sm"  onClick={downloadTemplate}><Download className="size-4"/>Template</Button>
     {admin?<><Button variant="secondary" size="sm"  disabled={busy} onClick={()=>fileRef.current?.click()}><Upload className="size-4"/>Impor Excel</Button><input ref={fileRef} type="file" accept=".xlsx,.xls" className="sr-only" onChange={e=>void importFile(e.target.files?.[0])}/></>:null}
     <Button variant="secondary" size="sm"  onClick={()=>void refresh()} disabled={loading}><RefreshCw className="size-4"/>Muat ulang</Button>
    </div>
   </div>
   <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem]">
    <label className="relative block min-w-0"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"/><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nama, NRP, atau jabatan" className="pl-9"/></label>
    <SelectField label="Status karyawan" hideLabel value={statusFilter} onChange={setStatusFilter} options={[{value:"all",label:"Semua status"},{value:"active",label:"Aktif"},{value:"inactive",label:"Nonaktif"}]}/>
   </div>
   <div className="overflow-hidden rounded-2xl border border-line">
    {loading?<div className="p-8 text-center text-sm text-muted">Memuat data karyawan…</div>:filtered.length?<>
     <div className="divide-y divide-line xl:hidden">
      {visibleEmployees.map(e=><div key={e.id} className="flex min-w-0 items-center gap-3 bg-card px-3 py-3 transition-colors hover:bg-soft/30">
       <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-steel/10 text-xs font-bold text-steel">{e.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join("").toUpperCase()}</div>
       <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold leading-snug">{e.name}</p><p className="mt-0.5 truncate text-xs text-muted">{e.nrp} · {e.jobTitle||"Jabatan belum diisi"}</p><div className="mt-1"><span className={"inline-flex rounded-md px-2 py-1 text-[11px] font-semibold "+(e.status==="Aktif"&&e.siteActive?"bg-ok-bg text-ok":"bg-soft text-muted")}>{e.siteActive?e.status:"Tidak aktif di site"}</span></div></div>
       {admin?<div className="flex shrink-0 items-center"><RowAction kind="edit" aria-label={"Ubah "+e.name} onClick={()=>openEdit(e)}/></div>:null}
      </div>)}
     </div>
     <div className="hidden max-h-[28rem] overflow-auto xl:block">
      <table className="w-full min-w-[46rem] text-left text-sm"><thead className="sticky top-0 z-10 bg-soft text-xs text-muted"><tr><th className="h-10 px-4 py-2.5 font-semibold">No</th><th className="h-10 px-4 py-2.5 font-semibold">NRP</th><th className="h-10 px-4 py-2.5 font-semibold">Nama lengkap</th><th className="h-10 px-4 py-2.5 font-semibold">Jabatan</th><th className="h-10 px-4 py-2.5 font-semibold">Status</th>{admin?<th className="h-10 px-4 py-2.5 text-right font-semibold">Aksi</th>:null}</tr></thead><tbody>{visibleEmployees.map((e,i)=><tr key={e.id} className="border-t border-line/70 even:bg-soft/30 hover:bg-soft"><td className="px-4 py-2.5 text-xs tabular-nums text-muted">{(safeEmployeePage-1)*employeePageSize+i+1}</td><td className="px-4 py-2.5 font-mono text-[13px]">{e.nrp}</td><td className="px-4 py-2.5 font-semibold">{e.name}</td><td className="px-4 py-2.5 text-muted">{e.jobTitle||"—"}</td><td className="px-4 py-2.5"><span className={"rounded-md px-2 py-1 text-[11px] font-semibold "+(e.status==="Aktif"&&e.siteActive?"bg-ok-bg text-ok":"bg-soft text-muted")}>{e.siteActive?e.status:"Tidak aktif di site"}</span></td>{admin?<td className="px-4 py-2.5"><div className="flex justify-end gap-1"><RowAction kind="edit" aria-label={"Ubah "+e.name} onClick={()=>openEdit(e)}/></div></td>:null}</tr>)}</tbody></table>
     </div>
     <CompactPagination page={safeEmployeePage} pages={employeePages} total={filtered.length} label="Daftar karyawan" onChange={setEmployeePage}/>
    </>:<div className="p-6 text-center sm:p-8"><Users className="mx-auto size-8 text-muted"/><p className="mt-2 text-sm font-semibold">Tidak ada karyawan ditemukan</p><p className="mt-1 text-xs text-muted">Ubah kata pencarian atau filter status.</p>{admin?<Button className="mt-3" size="sm" onClick={openNew}><Plus className="size-4"/>Tambah karyawan</Button>:null}</div>}
   </div>
   <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted"><span>Menampilkan {filtered.length} dari {employees.length} karyawan · 10 data per halaman</span><span>Excel: NRP, NAMA, JABATAN, STATUS</span></div>
  </Card>

  <div className="grid min-w-0 items-start gap-3 xl:grid-cols-2">
   <Card className="min-w-0">
    <div className="mb-3 flex items-start justify-between gap-2"><div><h2 className="text-[15px] font-semibold sm:text-base">Verifikasi nama mekanik lama</h2><p className="mt-1 text-xs text-muted">Nama historis tidak diubah sebelum diverifikasi.</p></div><span className="rounded-lg bg-amber-bg px-2.5 py-1 text-xs font-semibold text-amber">{pending.length} belum diverifikasi</span></div>
    <div className="max-h-[24rem] space-y-2 overflow-y-auto overscroll-contain pr-1">
     {loading?<p className="p-4 text-sm text-muted">Memuat data…</p>:pending.length?pending.map(row=><div key={row.id} className="rounded-xl border border-line p-3">
      <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-sm font-semibold">{row.raw_name}</p><p className="mt-1 text-xs text-muted">{row.cn_unit} · {row.komponen} · {formatDate(row.tanggal)}</p></div><span className="rounded-md bg-soft px-2 py-1 text-[11px] font-medium text-muted">{row.status}</span></div>
      {admin?<div className="mt-2 flex flex-col gap-2 sm:flex-row"><SelectField label="Pilih karyawan" hideLabel value={chosen[row.id]??""} onChange={v=>setChosen(old=>({...old,[row.id]:v}))} options={[{value:"",label:"Pilih karyawan yang sesuai"},...candidates.map(e=>({value:String(e.id),label:e.name+" · "+e.nrp}))]}/><Button disabled={busy||!chosen[row.id]} onClick={()=>void verify(row)}><ShieldCheck className="size-4"/>Cocok</Button></div>:null}
     </div>):<p className="rounded-xl bg-soft p-4 text-sm text-muted">Semua nama historis sudah diverifikasi, atau belum ada nama mekanik pada riwayat.</p>}
    </div>
   </Card>
   <Card className="min-w-0">
    <div className="mb-3"><h2 className="text-[15px] font-semibold sm:text-base">Ringkasan pekerjaan mekanik</h2><p className="mt-1 text-xs text-muted">Dihitung dari riwayat pergantian yang identitas mekaniknya sudah terverifikasi.</p></div>
    <div className="max-h-[24rem] overflow-auto rounded-xl border border-line"><table className="w-full min-w-[30rem] text-left text-sm"><thead className="sticky top-0 z-10 bg-soft"><tr className="border-b border-line text-xs text-muted"><th className="h-10 px-3 py-2.5 font-semibold">Mekanik</th><th className="h-10 px-3 py-2.5 text-right font-semibold">Pergantian</th><th className="h-10 px-3 py-2.5 text-right font-semibold">Unit</th><th className="h-10 px-3 py-2.5 font-semibold">Aktivitas terakhir</th></tr></thead><tbody>{visibleProductivity.map(p=><tr key={p.employee_id} className="border-b border-line/70 last:border-0"><td className="px-3 py-2.5"><button type="button" className="inline-flex min-h-9 max-w-full items-center text-left font-semibold text-steel underline-offset-2 hover:underline focus-visible:rounded-sm" onClick={()=>setSelectedMechanic(p)} aria-label={"Lihat pekerjaan "+p.full_name}>{p.full_name}</button><span className="text-[11px] text-muted">{p.nrp}{p.job_title?" · "+p.job_title:""}</span></td><td className="px-3 py-2.5 text-right font-semibold tabular-nums">{p.replacement_count.toLocaleString("id-ID")}</td><td className="px-3 py-2.5 text-right tabular-nums">{p.unit_count.toLocaleString("id-ID")}</td><td className="px-3 py-2.5 text-xs text-muted">{formatDate(p.last_activity)}</td></tr>)}</tbody></table></div>
    <CompactPagination page={safeProductivityPage} pages={productivityPages} total={productivity.length} label="Produktivitas" onChange={setProductivityPage}/>
    {!loading&&!productivity.length?<p className="py-5 text-center text-sm text-muted">Belum ada aktivitas yang terhubung ke identitas mekanik terverifikasi.</p>:null}
   </Card>
  </div>

  <Modal open={importReview!==null} size="lg" title="Tinjau impor karyawan" description={importReview?"File: "+importReview.fileName+" · Site tujuan: "+(app.active?.nama??site)+". Belum ada data yang disimpan.":""} onClose={()=>!busy&&setImportReview(null)}>
   {importReview?<div className="space-y-3">
    {importError?<Alert tone="danger" title="Impor belum berhasil">{importError}</Alert>:null}
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
     {[{label:"Total",value:importReview.total},{label:"Data baru",value:importReview.added},{label:"Diperbarui",value:importReview.updated},{label:"Duplikat",value:importReview.duplicate},{label:"Error",value:importReview.errors.length}].map(item=><div key={item.label} className="min-w-0 rounded-xl border border-line bg-soft/30 p-3"><p className="text-xs text-muted">{item.label}</p><p className="mt-1 text-lg font-bold tabular-nums">{item.value.toLocaleString("id-ID")}</p></div>)}
    </div>
    {importReview.samples.length?<div className="rounded-xl border border-line p-3"><p className="text-xs font-semibold">Contoh data yang terbaca</p><ul className="mt-1.5 max-h-24 space-y-1 overflow-y-auto text-xs text-muted">{importReview.samples.map((s,i)=><li key={i} className="break-words">{s}</li>)}</ul></div>:null}
    {importReview.errors.length?<div className="rounded-xl border border-danger/40 bg-danger-bg p-3" role="alert"><p className="text-xs font-bold text-danger">{importReview.errors.length} baris error tidak akan disimpan.</p><ul className="mt-2 max-h-36 list-disc space-y-1 overflow-y-auto pl-4 text-xs text-danger">{importReview.errors.slice(0,15).map((s,i)=><li key={i}>{s}</li>)}</ul>{importReview.errors.length>15?<p className="mt-1 text-xs text-danger">+{importReview.errors.length-15} error lainnya.</p>:null}</div>:null}
    {importReview.duplicate>0?<p className="text-xs text-muted">{importReview.duplicate.toLocaleString("id-ID")} baris duplikat NRP di dalam file dilewati; baris pertama yang dipakai.</p>:null}
    {importReview.rows.length>2000?<p className="text-xs font-medium text-danger" role="alert">Baris valid {importReview.rows.length.toLocaleString("id-ID")} melebihi batas 2.000 baris per impor. Pecah file menjadi beberapa bagian.</p>:null}
    {!importReview.rows.length?<p className="text-xs text-muted">Tidak ada baris valid untuk disimpan. Perbaiki file lalu impor ulang.</p>:null}
    <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
     <Button type="button" variant="secondary" disabled={busy} className="w-full" onClick={()=>setImportReview(null)}>Batal</Button>
     <Button type="button" variant="primary" loading={busy} loadingText="Mengimpor…" disabled={!importReview.rows.length||importReview.rows.length>2000} className="w-full" onClick={()=>void confirmImport()}>Impor {importReview.rows.length.toLocaleString("id-ID")} karyawan</Button>
    </div>
   </div>:null}
  </Modal>
  <Modal open={draft!==null} title={draft?.id==null?"Tambah karyawan":"Ubah karyawan"} description="NRP digunakan sebagai identitas utama pada seluruh riwayat mekanik." onClose={()=>!busy&&setDraft(null)}>
   {notice?<Alert tone="danger" title="Data belum tersimpan" className="mb-3">{notice}</Alert>:null}
   {draft?<form className="space-y-3" onSubmit={e=>void submitEmployee(e)}>
    <Field label="NRP"><Input required maxLength={40} value={draft.nrp} onChange={e=>{setLookupMessage("");setDraft(v=>v?{...v,nrp:e.target.value}:v);}} onBlur={()=>void lookupEmployee()} placeholder="Masukkan NRP"/>{lookupBusy?<p className="mt-1 text-xs text-muted">Memeriksa NRP…</p>:lookupMessage?<p className="mt-1 text-xs text-muted">{lookupMessage}</p>:<p className="mt-1 text-xs text-muted">Setelah NRP diisi, data lama akan dicari otomatis.</p>}</Field>
    <Field label="Nama lengkap"><Input required maxLength={160} value={draft.name} onChange={e=>setDraft(v=>v?{...v,name:e.target.value}:v)} placeholder="Nama sesuai data resmi"/></Field>
    <Field label="Jabatan"><Input maxLength={120} value={draft.jobTitle} onChange={e=>setDraft(v=>v?{...v,jobTitle:e.target.value}:v)} placeholder="Contoh: Mekanik, PJO, Pengawas"/></Field>
    <SelectField label="Status karyawan" value={draft.status} onChange={v=>setDraft(old=>old?{...old,status:v as "Aktif"|"Nonaktif"}:old)} options={[{value:"Aktif",label:"Aktif"},{value:"Nonaktif",label:"Nonaktif"}]}/>
    <p className="rounded-xl border border-line bg-soft/70 p-3 text-xs text-muted">NRP, nama, jabatan, dan status merupakan identitas karyawan bersama. Perubahan nama akan tampil di semua site yang memakai identitas ini pada riwayat yang sudah terhubung. Teks mentah catatan lama tetap disimpan.</p>
    <div className="mt-1 space-y-3 border-t border-line pt-3">
     <div className="grid grid-cols-2 gap-2">
      <Button type="button" variant="secondary" disabled={busy} className="w-full" onClick={()=>setDraft(null)}>Batal</Button>
      <Button type="submit" variant="primary" loading={busy} className="w-full"><UserCheck className="size-4"/>Simpan</Button>
     </div>
     {superadmin&&draft.id!==null?<DeleteButton showLabel fullWidth label="Hapus karyawan" title={"Hapus master karyawan "+draft.name+"?"} description="Penghapusan hanya diizinkan jika karyawan tidak memiliki riwayat mekanik dan tidak terdaftar di site lain. Data historis yang terhubung tidak akan dihapus." onConfirm={()=>void deleteEmployeeRecord(draft.id!)} disabled={busy}/>:null}
    </div>
   </form>:null}
  </Modal>
  <Modal open={selectedMechanic!==null} size="lg" title={selectedMechanic?.full_name??"Ringkasan mekanik"} description={selectedMechanic?selectedMechanic.nrp+" · "+(selectedMechanic.job_title||"Jabatan tidak diisi")+" · Seluruh riwayat pergantian terverifikasi":""} onClose={()=>setSelectedMechanic(null)}>
   {selectedMechanic?<div className="space-y-3">
    <div className="grid grid-cols-3 gap-2"><div className="rounded-xl border border-line bg-soft/60 p-3"><p className="text-xs text-muted">Pergantian</p><p className="mt-1 text-lg font-bold tabular-nums">{selectedMechanicEvents.length.toLocaleString("id-ID")}</p></div><div className="rounded-xl border border-line bg-soft/60 p-3"><p className="text-xs text-muted">Unit</p><p className="mt-1 text-lg font-bold tabular-nums">{new Set(selectedMechanicEvents.map(e=>e.cn)).size.toLocaleString("id-ID")}</p></div><div className="rounded-xl border border-line bg-soft/60 p-3"><p className="text-xs text-muted">Jenis part</p><p className="mt-1 text-lg font-bold tabular-nums">{new Set(selectedMechanicEvents.map(e=>e.komponen).filter(Boolean)).size.toLocaleString("id-ID")}</p></div></div>
    <div className="overflow-hidden rounded-xl border border-line"><div className="border-b border-line bg-soft px-3 py-2"><h3 className="text-sm font-semibold">Riwayat pekerjaan</h3></div><div className="max-h-[min(55dvh,26rem)] divide-y divide-line overflow-y-auto overscroll-contain">{selectedMechanicEvents.map(event=><div key={event.id} className="grid min-w-0 gap-1 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"><div className="min-w-0"><p className="break-words text-sm font-semibold">{event.cn} · {event.komponen||"Part tidak tercatat"}</p><p className="mt-1 break-words text-xs text-muted">{formatDate(event.tanggal)} · {event.hm==null?"HM tidak tercatat":formatHm(event.hm)+" HM"}</p>{event.problem?<p className="mt-1 break-words text-xs">{event.problem}</p>:null}</div><span className="text-[11px] text-muted sm:text-right">Pergantian part</span></div>)}{!selectedMechanicEvents.length?<p className="p-5 text-center text-sm text-muted">Belum ada riwayat pergantian terverifikasi untuk mekanik ini.</p>:null}</div></div>
   </div>:null}
  </Modal>
 </div>;
}
