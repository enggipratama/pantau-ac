import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Users, Upload, Download, Plus, Search, RefreshCw, ShieldCheck } from "lucide-react";
import * as XLSX from "xlsx";
import { PageHeader } from "@/components/page-header";
import { Alert } from "@/components/alert";
import { showToast } from "@/lib/toast";
import { adminErrorMessage, useAppContext, useIsAdmin, useSiteKode } from "@/lib/role";
import { getEmployees, saveEmployee, importEmployees, getMechanicReviewQueue, verifyEventMechanic, getMechanicProductivity } from "@/lib/api";

export const Route = createFileRoute("/_app/karyawan")({ component: EmployeePage });

type Employee={id:number;nrp:string;name:string;jobTitle:string;status:string;siteActive:boolean};
type Review={id:number;event_id:number;raw_name:string;status:string;cn_unit:string;tanggal:string;komponen:string;verified_employee_id:number|null};
type Candidate={id:number;nrp:string;name:string};
type Productivity={employee_id:number;nrp:string;full_name:string;job_title:string;replacement_count:number;unit_count:number;last_activity:string|null};

function EmployeePage(){
 const app=useAppContext();const site=useSiteKode();const admin=useIsAdmin();const router=useRouter();
 const [employees,setEmployees]=useState<Employee[]>([]);const [reviews,setReviews]=useState<Review[]>([]);const [candidates,setCandidates]=useState<Candidate[]>([]);const [productivity,setProductivity]=useState<Productivity[]>([]);
 const [loading,setLoading]=useState(true);const [query,setQuery]=useState("");const [notice,setNotice]=useState("");
 const [nrp,setNrp]=useState("");const [name,setName]=useState("");const [jobTitle,setJobTitle]=useState("");const [busy,setBusy]=useState(false);
 const [chosen,setChosen]=useState<Record<number,string>>({});const fileRef=useRef<HTMLInputElement>(null);
 async function refresh(){
  setLoading(true);setNotice("");
  try{
   const [e,r,p]=await Promise.all([getEmployees({data:{site}}),getMechanicReviewQueue({data:{site}}),getMechanicProductivity({data:{site}})]);
   setEmployees(e.employees);setReviews(r.rows);setCandidates(r.employees);setProductivity(p.rows);
  }catch(err){setNotice(adminErrorMessage(err));}finally{setLoading(false);}
 }
 useEffect(()=>{void refresh();},[site]);
 const filtered=useMemo(()=>employees.filter(e=>(e.nrp+" "+e.name+" "+e.jobTitle).toLocaleLowerCase("id-ID").includes(query.trim().toLocaleLowerCase("id-ID"))),[employees,query]);
 const pending=reviews.filter(r=>r.status!=="verified");
 async function addEmployee(){
  if(busy)return;setBusy(true);setNotice("");
  try{const r=await saveEmployee({data:{site,nrp,name,jobTitle,status:"Aktif"}});if(!r.ok){setNotice(r.message);return;}
   setNrp("");setName("");setJobTitle("");showToast("Karyawan ditambahkan ke master site.");await refresh();await router.invalidate();
  }catch(e){setNotice(adminErrorMessage(e));}finally{setBusy(false);}
 }
 async function importFile(file?:File){
  if(!file)return;setBusy(true);setNotice("");
  try{
   const wb=XLSX.read(await file.arrayBuffer(),{type:"array"});const ws=wb.Sheets[wb.SheetNames[0]];
   const raw=XLSX.utils.sheet_to_json<Record<string,unknown>>(ws,{defval:""});
   const rows=raw.map(row=>{
    const v:Record<string,string>={};for(const [k,val] of Object.entries(row))v[k.toString().trim().toLocaleUpperCase("id-ID")]=String(val??"").trim();
    return {nrp:v.NRP??"",name:v.NAMA??v["NAMA KARYAWAN"]??"",jobTitle:v.JABATAN??"",status:(v.STATUS||"Aktif").toLowerCase()==="nonaktif"?"Nonaktif" as const:"Aktif" as const};
   }).filter(r=>r.nrp&&r.name);
   if(!rows.length)throw new Error("Tidak ada baris valid. Pastikan kolom NRP dan NAMA tersedia.");
   const result=await importEmployees({data:{site,rows}});
   if(!result.ok)throw new Error(result.message);
   showToast(result.count+" karyawan berhasil diimpor.");await refresh();
  }catch(e){setNotice(e instanceof Error?e.message:"File Excel tidak dapat dibaca.");}finally{setBusy(false);if(fileRef.current)fileRef.current.value="";}
 }
 function downloadTemplate(){
  const ws=XLSX.utils.aoa_to_sheet([["NRP","NAMA","JABATAN","STATUS"],["123456","Nama Karyawan","Mekanik","Aktif"]]);
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"KARYAWAN");XLSX.writeFile(wb,"Template_Master_Karyawan.xlsx");
 }
 async function verify(row:Review){
  const employeeId=Number(chosen[row.id]);if(!employeeId)return;
  setBusy(true);setNotice("");
  try{const result=await verifyEventMechanic({data:{site,reviewId:row.id,employeeId}});if(!result.ok){setNotice(result.message);return;}
   showToast("Nama mekanik berhasil diverifikasi.");await refresh();await router.invalidate();
  }catch(e){setNotice(adminErrorMessage(e));}finally{setBusy(false);}
 }
 return <div className="min-w-0 space-y-4">
  <PageHeader icon={Users} eyebrow="People / Employee directory" title="Master Karyawan"
   description="Kelola identitas karyawan berdasarkan NRP dan verifikasi nama mekanik pada riwayat lama."
   actions={<span className="rounded-lg border border-line bg-card px-3 py-2 text-xs text-muted">{app.active?.nama??site}</span>}/>
  {notice?<Alert tone="danger" title="Belum berhasil">{notice}</Alert>:null}
  <div className="grid gap-3 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
   <section className="min-w-0 rounded-2xl border border-line bg-card p-4 shadow-sm">
    <div className="mb-3 flex items-center justify-between gap-2"><div><h2 className="text-sm font-bold">Tambah karyawan</h2><p className="mt-1 text-xs text-muted">NRP menjadi identitas utama, bukan nama.</p></div><span className="rounded-lg bg-soft px-2.5 py-1 text-xs font-semibold">{employees.length} karyawan</span></div>
    {admin?<div className="grid gap-2 sm:grid-cols-2">
     <label className="space-y-1 text-xs text-muted">NRP<input value={nrp} onChange={e=>setNrp(e.target.value)} placeholder="Masukkan NRP" className="h-10 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink outline-none focus:border-steel"/></label>
     <label className="space-y-1 text-xs text-muted">Nama lengkap<input value={name} onChange={e=>setName(e.target.value)} placeholder="Nama sesuai data karyawan" className="h-10 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink outline-none focus:border-steel"/></label>
     <label className="space-y-1 text-xs text-muted sm:col-span-2">Jabatan<input value={jobTitle} onChange={e=>setJobTitle(e.target.value)} placeholder="Contoh: Mekanik" className="h-10 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink outline-none focus:border-steel"/></label>
     <button type="button" disabled={busy||!nrp.trim()||!name.trim()} onClick={()=>void addEmployee()} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-steel px-4 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-2"><Plus className="size-4"/>Simpan karyawan</button>
    </div>:<p className="rounded-xl bg-soft p-3 text-sm text-muted">Akun ini hanya dapat melihat data karyawan. Admin site dapat menambah dan mengimpor data.</p>}
    <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
     <button type="button" onClick={downloadTemplate} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 text-xs font-semibold"><Download className="size-4"/>Template Excel</button>
     {admin?<><button type="button" disabled={busy} onClick={()=>fileRef.current?.click()} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 text-xs font-semibold disabled:opacity-50"><Upload className="size-4"/>Import Excel</button><input ref={fileRef} type="file" accept=".xlsx,.xls" className="sr-only" onChange={e=>void importFile(e.target.files?.[0])}/></>:null}
     <span className="self-center text-[11px] text-muted">Kolom: NRP, NAMA, JABATAN, STATUS</span>
    </div>
   </section>
   <section className="min-w-0 rounded-2xl border border-line bg-card p-4 shadow-sm">
    <div className="flex items-center justify-between gap-2"><div><h2 className="text-sm font-bold">Verifikasi nama mekanik lama</h2><p className="mt-1 text-xs text-muted">Nama historis tidak diubah sebelum diverifikasi.</p></div><span className="rounded-lg bg-amber-bg px-2.5 py-1 text-xs font-semibold text-amber">{pending.length} belum diverifikasi</span></div>
    <div className="mt-3 max-h-[28rem] space-y-2 overflow-y-auto">
     {loading?<p className="p-4 text-sm text-muted">Memuat data…</p>:pending.length?pending.map(row=><div key={row.id} className="rounded-xl border border-line p-3">
      <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-sm font-semibold">{row.raw_name}</p><p className="mt-1 text-xs text-muted">{row.cn_unit} · {row.komponen} · {row.tanggal}</p></div><span className="rounded-md bg-soft px-2 py-1 text-[10px] text-muted">{row.status}</span></div>
      {admin?<div className="mt-2 flex gap-2"><select value={chosen[row.id]??""} onChange={e=>setChosen(v=>({...v,[row.id]:e.target.value}))} className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-card px-2 text-xs"><option value="">Pilih karyawan yang sesuai</option>{candidates.map(e=><option key={e.id} value={e.id}>{e.name} · {e.nrp}</option>)}</select><button type="button" disabled={busy||!chosen[row.id]} onClick={()=>void verify(row)} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-steel px-3 text-xs font-semibold text-white disabled:opacity-50"><ShieldCheck className="size-4"/>Cocok</button></div>:null}
     </div>):<p className="rounded-xl bg-soft p-4 text-sm text-muted">Semua nama historis sudah diverifikasi, atau belum ada nama mekanik pada riwayat.</p>}
    </div>
   </section>
  </div>
  <section className="min-w-0 rounded-2xl border border-line bg-card p-4 shadow-sm">
   <div className="mb-3"><h2 className="text-sm font-bold">Ringkasan pekerjaan mekanik</h2><p className="mt-1 text-xs text-muted">Dihitung dari riwayat pergantian yang identitas mekaniknya sudah diverifikasi. Satu event dihitung satu kali per mekanik.</p></div>
   <div className="overflow-x-auto"><table className="w-full min-w-[34rem] text-left text-sm"><thead><tr className="border-b border-line text-xs text-muted"><th className="px-3 py-2">Mekanik</th><th className="px-3 py-2 text-right">Pergantian</th><th className="px-3 py-2 text-right">Unit</th><th className="px-3 py-2">Aktivitas terakhir</th></tr></thead><tbody>{productivity.map(p=><tr key={p.employee_id} className="border-b border-line/70 last:border-0"><td className="px-3 py-3"><span className="block font-medium">{p.full_name}</span><span className="text-[11px] text-muted">{p.nrp}{p.job_title?" · "+p.job_title:""}</span></td><td className="px-3 py-3 text-right font-semibold tabular-nums">{p.replacement_count}</td><td className="px-3 py-3 text-right tabular-nums">{p.unit_count}</td><td className="px-3 py-3 text-xs text-muted">{p.last_activity??"—"}</td></tr>)}</tbody></table></div>
   {!loading&&!productivity.length?<p className="py-5 text-center text-sm text-muted">Belum ada aktivitas yang terhubung ke identitas mekanik terverifikasi.</p>:null}
  </section>
  <section className="min-w-0 rounded-2xl border border-line bg-card p-4 shadow-sm">
   <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-bold">Daftar karyawan site</h2><p className="mt-1 text-xs text-muted">Karyawan aktif dan nonaktif yang terdaftar pada site ini.</p></div><button type="button" onClick={()=>void refresh()} className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-xs font-semibold"><RefreshCw className="size-3.5"/>Muat ulang</button></div>
   <label className="relative mb-3 block"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nama, NRP, jabatan" className="h-10 w-full rounded-xl border border-line bg-soft/40 pl-9 pr-3 text-sm outline-none focus:border-steel"/></label>
   <div className="overflow-x-auto"><table className="w-full min-w-[34rem] text-left text-sm"><thead><tr className="border-b border-line text-xs text-muted"><th className="px-3 py-2">NRP</th><th className="px-3 py-2">Nama</th><th className="px-3 py-2">Jabatan</th><th className="px-3 py-2">Status</th></tr></thead><tbody>{filtered.map(e=><tr key={e.id} className="border-b border-line/70 last:border-0"><td className="px-3 py-3 font-mono text-xs">{e.nrp}</td><td className="px-3 py-3 font-medium">{e.name}</td><td className="px-3 py-3 text-muted">{e.jobTitle||"—"}</td><td className="px-3 py-3"><span className={"rounded-md px-2 py-1 text-[11px] font-semibold "+(e.status==="Aktif"?"bg-ok-bg text-ok":"bg-soft text-muted")}>{e.status}</span></td></tr>)}</tbody></table></div>
   {!loading&&!filtered.length?<p className="py-6 text-center text-sm text-muted">Belum ada karyawan yang cocok.</p>:null}
  </section>
 </div>;
}
