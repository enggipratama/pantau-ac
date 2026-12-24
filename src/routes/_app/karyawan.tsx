import { WorkspaceTabs } from "@/components/ui/workspace-tabs";
import { MobileDisclosure } from "@/components/mobile-disclosure";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Users, UserCheck, UserX, Upload, Download, FileDown, Plus, Search, RefreshCw, ShieldCheck, ChevronRight } from "lucide-react";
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
import { SectionMultiPicker, matchesSections, sectionOf, sectionOptions } from "@/components/section-filter";
import { EmptyState } from "@/components/empty-state";

export const Route = createFileRoute("/_app/karyawan")({ component: EmployeePage });

type Employee={id:number;nrp:string;name:string;jobTitle:string;status:string;siteActive:boolean};
type Review={id:number;event_id:number;raw_name:string;status:string;cn_unit:string;tanggal:string;komponen:string;verified_employee_id:number|null};
type Candidate={id:number;nrp:string;name:string};
type Productivity={employee_id:number;nrp:string;full_name:string;job_title:string;replacement_count:number;unit_count:number;last_activity:string|null};
type Draft={id:number|null;nrp:string;name:string;jobTitle:string;status:"Aktif"|"Nonaktif"};
type ImportRow={nrp:string;name:string;jobTitle:string;status:"Aktif"|"Nonaktif"};
type ImportReview={fileName:string;total:number;rows:ImportRow[];added:number;updated:number;duplicate:number;errors:string[];samples:string[]};

/** Jabatan tampil konsisten: "MEKANIK" dari data lama dibaca "Mekanik". */
const jobLabel=(value:string|null|undefined)=>{const v=(value??"").trim();return v.toLocaleUpperCase("id-ID")==="MEKANIK"?"Mekanik":v;};
function EmployeePage(){
 const app=useAppContext();const site=useSiteKode();const admin=useIsAdmin();const snapshot=useSnapshot();const superadmin=snapshot.role==="superadmin";const router=useRouter();
 const [employees,setEmployees]=useState<Employee[]>([]);const [reviews,setReviews]=useState<Review[]>([]);const [candidates,setCandidates]=useState<Candidate[]>([]);const [productivity,setProductivity]=useState<Productivity[]>([]);
 const [loading,setLoading]=useState(true);const [query,setQuery]=useState("");const [statusFilter,setStatusFilter]=useState("all");const [selectedSections,setSelectedSections]=useState<string[]>([]);const [notice,setNotice]=useState("");
 const [employeePage,setEmployeePage]=useState(1);const [productivityPage,setProductivityPage]=useState(1);const [employeePerPage,setEmployeePerPage]=useState(10);const [productivityPerPage,setProductivityPerPage]=useState(10);
 const [draft,setDraft]=useState<Draft|null>(null);const [detail,setDetail]=useState<Employee|null>(null);const [selectedMechanic,setSelectedMechanic]=useState<Productivity|null>(null);const [busy,setBusy]=useState(false);const [lookupBusy,setLookupBusy]=useState(false);const [lookupMessage,setLookupMessage]=useState("");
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
 const mechanicSections=useMemo(()=>{const unitSection=new Map(snapshot.units.map(u=>[u.cn,sectionOf(u)]));const map=new Map<string,Set<string>>();for(const event of snapshot.events){const section=unitSection.get(event.cn)??"Tanpa lokasi";for(const name of (event.mechanicNameDisplay??event.mechanicName??"").split(",")){const key=name.trim().replace(/\s+/g," ").toLocaleLowerCase("id-ID");if(!key)continue;const set=map.get(key)??new Set<string>();set.add(section);map.set(key,set);}}return map;},[snapshot.events,snapshot.units]);
 const inSections=(name:string)=>selectedSections.length===0||[...(mechanicSections.get(name.trim().replace(/\s+/g," ").toLocaleLowerCase("id-ID"))??[])].some(section=>matchesSections(section,selectedSections));
 const filtered=useMemo(()=>employees.filter(e=>{
  const q=query.trim().toLocaleLowerCase("id-ID");
  const match=!q||(e.nrp+" "+e.name+" "+e.jobTitle).toLocaleLowerCase("id-ID").includes(q);
  const active=e.siteActive&&e.status==="Aktif";
  return match&&inSections(e.name)&&(statusFilter==="all"||(statusFilter==="active"&&active)||(statusFilter==="inactive"&&!active));
 }),[employees,query,statusFilter,selectedSections,mechanicSections]);
 const employeePageSize=employeePerPage;
 const employeePages=Math.max(1,Math.ceil(filtered.length/employeePageSize));
 const safeEmployeePage=Math.min(employeePage,employeePages);
 const visibleEmployees=filtered.slice((safeEmployeePage-1)*employeePageSize,safeEmployeePage*employeePageSize);
 const productivityPageSize=productivityPerPage;
 const productivityPages=Math.max(1,Math.ceil(productivity.filter(row=>inSections(row.full_name)).length/productivityPageSize));
 const safeProductivityPage=Math.min(productivityPage,productivityPages);
 const scopedProductivity=productivity.filter(row=>inSections(row.full_name));
 const visibleProductivity=scopedProductivity.slice((safeProductivityPage-1)*productivityPageSize,safeProductivityPage*productivityPageSize);
 const selectedMechanicEvents=useMemo(()=>{if(!selectedMechanic)return [];const target=selectedMechanic.full_name.trim().toLocaleLowerCase("id-ID");return snapshot.events.filter(event=>event.jenis==="GANTI KOMPONEN"&&(event.mechanicNameDisplay??event.mechanicName??"").split(",").some(name=>name.trim().replace(/\s+/g," ").toLocaleLowerCase("id-ID")===target)).sort((a,b)=>b.tanggal.localeCompare(a.tanggal)||b.id-a.id);},[selectedMechanic,snapshot.events]);
 useEffect(()=>{setEmployeePage(1);setProductivityPage(1);},[query,statusFilter,selectedSections]);
 const unitSectionMap=new Map(snapshot.units.map(u=>[u.cn,sectionOf(u)]));
 const pending=reviews.filter(r=>r.status!=="verified"&&matchesSections(unitSectionMap.get(r.cn_unit)??"Tanpa lokasi",selectedSections));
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
 return <div className="min-w-0 space-y-2">
  <PageHeader icon={Users} title="Karyawan"
   description="Profil, riwayat kerja, dan verifikasi mekanik."
   actions={<div className="flex w-full min-w-0 items-stretch justify-end gap-1.5 sm:w-auto"><span title={app.active?.nama??site} className="inline-flex min-h-9 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg border border-steel/45 bg-soft px-2.5 text-xs font-semibold text-steel sm:max-w-44 sm:flex-none md:min-h-8"><span className="shrink-0 text-muted">Site</span><span className="truncate">{app.active?.nama??site}</span></span>{admin?<Button variant="primary" className="min-w-0 flex-1 whitespace-nowrap px-3 sm:flex-none" aria-label="Tambah karyawan" title="Tambah karyawan" onClick={openNew}><Plus className="size-4 shrink-0"/>Tambah karyawan</Button>:null}</div>}/>
  {notice?<Alert tone="danger" title="Belum berhasil">{notice}</Alert>:null}
  <BentoGrid className="items-stretch gap-2 md:grid-cols-4 [&>*]:h-full">
   <KpiCard label="Total karyawan" value={loading?"…":employees.length} unit="orang" hint="Di site ini" icon={Users} tone="steel"/>
   <KpiCard label="Aktif di site ini" value={loading?"…":activeCount} unit="orang" hint="Bisa dipilih sebagai mekanik" icon={UserCheck} tone="ok"/>
   <KpiCard label="Tidak aktif di site ini" value={loading?"…":inactiveCount} unit="orang" hint="Tidak bisa dipilih" icon={UserX} tone="neutral"/>
   <KpiCard label="Nama belum terverifikasi" value={loading?"…":pending.length} unit="orang" hint="Nama di catatan lama" icon={ShieldCheck} tone="prepare"/>
  </BentoGrid>

  {selectedSections.length > 0 && <div className="work-actions">
    <span className="text-sm text-muted">Bagian · {selectedSections.join(", ")}</span>
    <Button variant="secondary" onClick={()=>setSelectedSections([])}>Semua bagian</Button>
  </div>}
  <WorkspaceTabs label="Tim site" views={[{id:"team",label:"Karyawan",content:<>  <SectionCard title="Daftar karyawan" description="Identitas, jabatan, status." className="flex h-full min-w-0 flex-col [&>div]:flex [&>div]:min-h-0 [&>div]:flex-1 [&>div]:flex-col">
   <MobileDisclosure title="Excel dan muat ulang">
   <div className={`mb-2 grid min-w-0 items-stretch gap-1.5 [&_button]:h-full [&_button]:w-full [&_button]:justify-center [&_button]:whitespace-normal [&_button]:leading-tight [&_button]:px-1.5 [&_button]:text-[13px] ${admin?"grid-cols-2 sm:grid-cols-4":"grid-cols-3"}`}>
     <Button variant="secondary" size="sm" aria-label="Unduh Excel karyawan" title="Unduh Excel karyawan" onClick={exportEmployees}><Download className="size-4 shrink-0"/>Unduh Excel</Button><Button variant="secondary" size="sm" aria-label="Template Excel karyawan" title="Template Excel karyawan" onClick={downloadTemplate}><FileDown className="size-4 shrink-0"/>Template Excel</Button>
     {admin?<><Button variant="secondary" size="sm" aria-label="Impor Excel karyawan" title="Impor Excel karyawan" disabled={busy} onClick={()=>fileRef.current?.click()}><Upload className="size-4 shrink-0"/>Impor Excel</Button><input ref={fileRef} type="file" accept=".xlsx,.xls" className="sr-only" onChange={e=>void importFile(e.target.files?.[0])}/></>:null}
     <Button variant="secondary" size="sm" aria-label="Muat ulang data karyawan" title="Muat ulang" onClick={()=>void refresh()} disabled={loading}><RefreshCw className="size-4 shrink-0"/>Muat ulang</Button>
   </div>
   </MobileDisclosure>
   <Toolbar className="mb-2 max-md:mt-2"
    search={<label className="relative block min-w-0"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"/><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nama / NRP" className="pl-9"/></label>}
    filters={<><div className="min-w-0 [&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0"><SectionMultiPicker value={selectedSections} options={sectionOptions(snapshot.units)} onChange={setSelectedSections}/></div><div className="min-w-0 [&_button]:!justify-between [&_button]:text-left"><SelectField label="Status karyawan" hideLabel value={statusFilter} onChange={setStatusFilter} options={[{value:"all",label:"Semua status"},{value:"active",label:"Aktif"},{value:"inactive",label:"Nonaktif"}]}/></div></>}
   />
   <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
    {loading?<EmptyState compact loading message="Memuat data karyawan…"/>:filtered.length?<div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
     <div className="space-y-1.5 bg-soft/50 p-2 md:hidden" aria-label="Daftar karyawan mobile">
      {visibleEmployees.map(e=><ListRow key={e.id}
       title={<span className="block truncate" title={e.name}>{e.name}</span>}
       meta={<span className="block truncate" title={e.nrp+" · "+(jobLabel(e.jobTitle)||"Jabatan belum diisi")}><span className="font-mono font-bold text-steel">{e.nrp}</span> · {jobLabel(e.jobTitle)||"Jabatan belum diisi"}</span>}
       badge={<span className="flex items-center gap-1">{e.status==="Aktif"&&e.siteActive?null:<Badge tone="danger" className="shrink-0 whitespace-nowrap" title={e.siteActive?`Status karyawan: ${e.status}`:"Tidak aktif di site ini"} aria-label={e.siteActive?`Status karyawan: ${e.status}`:"Tidak aktif di site ini"}>{e.siteActive?e.status:"Tidak aktif"}</Badge>}<ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true"/></span>}
       onOpen={()=>setDetail(e)} openLabel={"Lihat detail karyawan "+e.name}
      />)}
     </div>
     <div className="hidden min-w-0 overflow-x-auto md:block" role="region" aria-label="Tabel karyawan" tabIndex={0}>
      <table className="w-full min-w-[34rem] table-fixed text-left text-[13px]"><colgroup><col className="hidden w-12 xl:table-column"/><col className="w-36"/><col/><col className="hidden 2xl:table-column"/><col className="w-28"/><col className="w-10"/></colgroup><thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted"><tr><th scope="col" className="hidden h-10 w-12 whitespace-nowrap px-3 py-2 font-semibold xl:table-cell">No</th><th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">NRP</th><th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">Nama</th><th scope="col" className="hidden h-10 whitespace-nowrap px-3 py-2 font-semibold 2xl:table-cell">Jabatan</th><th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">Status</th><th scope="col" className="h-10 w-10 whitespace-nowrap px-2 py-2"><span className="sr-only">Detail</span></th></tr></thead><tbody>{visibleEmployees.map((e,i)=><tr key={e.id} onClick={()=>setDetail(e)} className="cursor-pointer border-t border-line/70 even:bg-soft/50 hover:bg-soft"><td className="hidden px-3 py-2 tabular-nums text-muted xl:table-cell">{(safeEmployeePage-1)*employeePageSize+i+1}</td><td className="truncate px-3 py-2 font-mono font-bold text-steel" title={e.nrp}>{e.nrp}</td><td className="min-w-0 px-3 py-2 font-semibold"><button type="button" aria-haspopup="dialog" aria-label={"Lihat detail karyawan "+e.name} title={e.name} onClick={ev=>{ev.stopPropagation();setDetail(e);}} className="block min-h-8 w-full min-w-0 truncate text-left underline-offset-2 hover:text-steel hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-steel">{e.name}</button></td><td className="hidden truncate px-3 py-2 text-muted 2xl:table-cell" title={jobLabel(e.jobTitle)||undefined}>{jobLabel(e.jobTitle)||"—"}</td><td className="px-3 py-2">{e.status==="Aktif"&&e.siteActive?<span className="text-muted">Aktif</span>:<Badge tone="danger" className="whitespace-nowrap" title={e.siteActive?`Status karyawan: ${e.status}`:"Tidak aktif di site ini"} aria-label={e.siteActive?`Status karyawan: ${e.status}`:"Tidak aktif di site ini"}>{e.siteActive?e.status:"Tidak aktif"}</Badge>}</td><td className="px-2 py-2 text-muted"><ChevronRight className="size-4" aria-hidden="true"/></td></tr>)}</tbody></table>
     </div>
     <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 sm:px-4"><p className="min-w-0 text-xs tabular-nums text-muted" aria-live="polite">{filtered.length?(safeEmployeePage-1)*employeePageSize+1:0}–{Math.min(safeEmployeePage*employeePageSize,filtered.length)} dari {filtered.length.toLocaleString("id-ID")} karyawan</p><PageControls page={safeEmployeePage} pageCount={employeePages} perPage={employeePerPage} sizes={[10,20,50]} noun="Baris" onPage={setEmployeePage} onPerPage={n=>{setEmployeePerPage(n);setEmployeePage(1);}}/></div>
    </div>:employees.length===0?<EmptyState compact icon={Users} title="Belum ada karyawan di site ini" message={admin?"Tambah karyawan pertama lewat tombol Tambah karyawan di atas, atau Impor Excel.":"Admin site belum menambahkan karyawan."}/>:<EmptyState compact icon={Search} message="0 karyawan sesuai filter." action={{label:"Atur ulang filter",onClick:()=>{setQuery("");setStatusFilter("all");setSelectedSections([]);}}}/>}
   </div>
  </SectionCard>
</>},{id:"verify",label:"Verifikasi",content:<>   <SectionCard title="Verifikasi mekanik" description="Nama lama belum dicocokkan."
    actions={<span className="inline-flex min-h-9 shrink-0 items-center justify-center justify-self-end whitespace-nowrap rounded-lg bg-amber-bg px-2.5 text-xs font-semibold tabular-nums text-amber">{loading?"Memuat…":`${pending.length.toLocaleString("id-ID")} nama menunggu`}</span>}>
    <div className="divide-y divide-line/70 pr-1 md:max-h-[18rem] md:overflow-y-auto md:overscroll-contain lg:max-h-[13rem]">
     {loading?<EmptyState compact loading message="Memuat verifikasi mekanik…"/>:pending.length?pending.slice(0,10).map(row=><div key={row.id} className="px-1 py-2.5">
      <div className="flex min-w-0 items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-semibold" title={row.raw_name}>{row.raw_name}</p><p className="mt-1 line-clamp-2 text-xs text-muted" title={`${row.cn_unit} · ${row.komponen} · ${formatDate(row.tanggal)}`}>{row.cn_unit} · {row.komponen} · {formatDate(row.tanggal)}</p></div><Badge tone="warning" className="shrink-0 whitespace-nowrap">{row.status}</Badge></div>
      {admin?<div className="mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2 [&>*]:min-w-0"><SelectField label="Pilih karyawan" hideLabel value={chosen[row.id]??""} onChange={v=>setChosen(old=>({...old,[row.id]:v}))} options={[{value:"",label:"Pilih karyawan"},...candidates.map(e=>({value:String(e.id),label:e.name+" · "+e.nrp}))]}/><Button className="shrink-0 justify-center" aria-label={`Verifikasi ${row.raw_name}`} disabled={busy||!chosen[row.id]} onClick={()=>void verify(row)}><ShieldCheck className="size-4 shrink-0"/>Cocok</Button></div>:null}
     </div>):<EmptyState compact message="0 nama menunggu verifikasi."/>}
     {pending.length>10?<p className="px-1 pt-2 text-xs text-muted">Menampilkan 10 dari {pending.length} nama. Verifikasi dulu, sisanya muncul setelahnya.</p>:null}
    </div>
   </SectionCard>
</>},{id:"jobs",label:"Pekerjaan",content:<>   <SectionCard title="Pekerjaan mekanik" description="Riwayat ganti terverifikasi." className="flex flex-1 flex-col [&>div]:flex [&>div]:min-h-0 [&>div]:flex-1 [&>div]:flex-col">
    {loading?<EmptyState compact loading message="Memuat pekerjaan mekanik…"/>:!scopedProductivity.length?<EmptyState compact message={selectedSections.length?"0 mekanik sesuai filter.":"0 mekanik terverifikasi."}/>:<div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
    <div className="min-w-0 overflow-x-auto" role="region" aria-label="Tabel pekerjaan mekanik" tabIndex={0}><table className="w-full min-w-[20rem] table-fixed text-left text-[13px] sm:min-w-[24rem]"><colgroup><col/><col className="w-20"/><col className="hidden w-20 min-[420px]:table-column"/><col className="hidden w-28 2xl:table-column"/><col className="w-10"/></colgroup><thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted"><tr><th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">Mekanik</th><th scope="col" className="h-10 whitespace-nowrap px-3 py-2 text-right font-semibold" title="Part diganti">Diganti</th><th scope="col" className="hidden h-10 whitespace-nowrap px-3 py-2 text-right font-semibold min-[420px]:table-cell" title="Unit ditangani">Unit</th><th scope="col" className="hidden h-10 whitespace-nowrap px-3 py-2 font-semibold 2xl:table-cell" title="Terakhir bekerja">Terakhir</th><th scope="col" className="h-10 w-10 whitespace-nowrap px-2 py-2"><span className="sr-only">Detail</span></th></tr></thead><tbody>{visibleProductivity.map(p=><tr key={p.employee_id} onClick={()=>setSelectedMechanic(p)} className="cursor-pointer border-t border-line/70 even:bg-soft/50 hover:bg-soft"><td className="min-w-0 px-3 py-2"><button type="button" title={p.full_name} className="block min-h-8 w-full min-w-0 truncate text-left font-semibold leading-8 text-ink underline-offset-2 hover:text-steel hover:underline focus-visible:rounded-sm" onClick={ev=>{ev.stopPropagation();setSelectedMechanic(p);}} aria-label={"Lihat pekerjaan "+p.full_name}>{p.full_name}</button><span className="block truncate text-[11px] text-muted" title={`${p.nrp}${jobLabel(p.job_title)?" · "+jobLabel(p.job_title):""}`}><span className="font-mono font-bold text-steel">{p.nrp}</span>{jobLabel(p.job_title)?" · "+jobLabel(p.job_title):""}</span></td><td className="whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums text-steel">{p.replacement_count.toLocaleString("id-ID")}</td><td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums min-[420px]:table-cell">{p.unit_count.toLocaleString("id-ID")}</td><td className="hidden whitespace-nowrap px-3 py-2 text-muted 2xl:table-cell">{formatDate(p.last_activity)}</td><td className="px-2 py-2 text-muted"><ChevronRight className="size-4" aria-hidden="true"/></td></tr>)}</tbody></table></div>
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 sm:px-4"><p className="min-w-0 text-xs tabular-nums text-muted" aria-live="polite">{scopedProductivity.length?(safeProductivityPage-1)*productivityPageSize+1:0}–{Math.min(safeProductivityPage*productivityPageSize,scopedProductivity.length)} dari {scopedProductivity.length.toLocaleString("id-ID")} mekanik</p><PageControls page={safeProductivityPage} pageCount={productivityPages} perPage={productivityPerPage} sizes={[10,20,50]} noun="Baris" onPage={setProductivityPage} onPerPage={n=>{setProductivityPage(n);setProductivityPage(1);}}/></div>
    </div>}
   </SectionCard>
</>}]}/>

  <Modal open={importReview!==null} size="lg" title="Tinjau impor karyawan" description={importReview?"File: "+importReview.fileName+" · Site tujuan: "+(app.active?.nama??site)+". Belum ada data yang disimpan.":""} onClose={()=>!busy&&setImportReview(null)}>
   {importReview?<div className="space-y-2">
    {importError?<Alert tone="danger" title="Impor belum berhasil">{importError}</Alert>:null}
    <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3 lg:grid-cols-5">
     {[{label:"Total baris",value:importReview.total,tone:"text-ink"},{label:"Karyawan baru",value:importReview.added,tone:"text-ok"},{label:"Data diperbarui",value:importReview.updated,tone:"text-steel"},{label:"NRP ganda",value:importReview.duplicate,tone:importReview.duplicate?"text-amber":"text-muted"},{label:"Baris bermasalah",value:importReview.errors.length,tone:importReview.errors.length?"text-danger":"text-muted"}].map((item,index)=><div key={item.label} className={`flex min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 ${index===4?"col-span-2 flex-row items-center justify-between gap-2 min-[420px]:col-span-1 min-[420px]:flex-col min-[420px]:items-stretch":"flex-col"}`}><p className="text-xs leading-tight text-muted">{item.label}</p><p className={`text-lg font-bold tabular-nums ${item.tone} ${index===4?"min-[420px]:mt-auto min-[420px]:pt-1":"mt-auto pt-1"}`}>{item.value.toLocaleString("id-ID")}</p></div>)}
    </div>
    {importReview.samples.length?<div className="rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><p className="text-xs font-semibold">Contoh data</p><ul className="mt-1.5 max-h-24 space-y-1 overflow-y-auto text-xs text-muted">{importReview.samples.map((s,i)=><li key={i} className="break-words" title={s}>{s}</li>)}</ul></div>:null}
    {importReview.errors.length?<div className="rounded-xl border border-danger/40 bg-danger-bg p-2.5" role="alert"><p className="text-xs font-bold text-danger">{importReview.errors.length} baris error tidak akan disimpan.</p><ul className="mt-2 max-h-36 list-disc space-y-1 overflow-y-auto pl-4 text-xs text-danger">{importReview.errors.slice(0,15).map((s,i)=><li key={i}>{s}</li>)}</ul>{importReview.errors.length>15?<p className="mt-1 text-xs text-danger">+{importReview.errors.length-15} error lainnya.</p>:null}</div>:null}
    {importReview.duplicate>0?<p className="text-xs text-muted">{importReview.duplicate.toLocaleString("id-ID")} baris duplikat NRP di dalam file dilewati; baris pertama yang dipakai.</p>:null}
    {importReview.rows.length>2000?<p className="text-xs font-medium text-danger" role="alert">Baris valid {importReview.rows.length.toLocaleString("id-ID")} melebihi batas 2.000 baris per impor. Pecah file menjadi beberapa bagian.</p>:null}
    {!importReview.rows.length?<p className="text-xs text-muted">Tidak ada baris valid untuk disimpan. Perbaiki file lalu impor ulang.</p>:null}
    <DialogFooter>
     <Button type="button" variant="secondary" disabled={busy} className="w-full" onClick={()=>setImportReview(null)}>Batal</Button>
     <Button type="button" variant="primary" aria-label={`Impor ${importReview.rows.length} karyawan`} loading={busy} loadingText="Mengimpor…" disabled={!importReview.rows.length||importReview.rows.length>2000} className="w-full" onClick={()=>void confirmImport()}><Upload className="size-4 shrink-0"/>Impor {importReview.rows.length.toLocaleString("id-ID")}</Button>
    </DialogFooter>
   </div>:null}
  </Modal>
  <Modal open={detail!==null} title={detail?"Detail karyawan · "+detail.name:"Detail karyawan"} description={detail?detail.nrp+" · "+(jobLabel(detail.jobTitle)||"Jabatan belum diisi"):undefined} onClose={()=>setDetail(null)}>
   {detail?<div className="space-y-2">
    <dl className="grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3">
     {([["Nama",detail.name],["NRP",detail.nrp],["Jabatan",jobLabel(detail.jobTitle)||"Belum diisi"],["Status karyawan",detail.status],["Status site",detail.siteActive?"Aktif di site":"Tidak aktif di site"],["Site",app.active?.nama??site]] as [string,string][]).map(([label,value])=><div key={label} className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="truncate text-[11px] text-muted">{label}</dt><dd className="mt-0.5 break-words font-semibold leading-snug" title={value}>{value}</dd></div>)}
    </dl>
    {productivity.filter(row=>row.employee_id===detail.id).map(row=><button key={row.employee_id} className="work-btn w-full" onClick={()=>{setDetail(null);setSelectedMechanic(row)}}>Lihat aktivitas · {row.replacement_count} part di {row.unit_count} unit</button>)}
    <DialogFooter className={admin?undefined:"hidden"}>
     {admin?<RowAction kind="edit" aria-haspopup="dialog" aria-label={"Ubah "+detail.name} onClick={()=>{const e=detail;setDetail(null);openEdit(e);}}/>:null}
    </DialogFooter>
   </div>:null}
  </Modal>
  <Modal open={draft!==null} title={draft?.id==null?"Tambah karyawan":"Ubah karyawan"} description="NRP: identitas utama riwayat mekanik." onClose={()=>!busy&&setDraft(null)}>
   {notice?<Alert tone="danger" title="Data belum tersimpan" className="mb-3">{notice}</Alert>:null}
   {draft?<form className="space-y-2" onSubmit={e=>void submitEmployee(e)}>
    <FormGrid>
    <Field label="NRP"><Input required maxLength={40} value={draft.nrp} onChange={e=>{setLookupMessage("");setDraft(v=>v?{...v,nrp:e.target.value}:v);}} onBlur={()=>void lookupEmployee()} placeholder="Masukkan NRP"/>{lookupBusy?<p className="mt-1 text-xs text-muted">Memeriksa NRP…</p>:lookupMessage?<p className="mt-1 text-xs text-muted">{lookupMessage}</p>:<p className="mt-1 text-xs text-muted">Setelah NRP diisi, data lama akan dicari otomatis.</p>}</Field>
    <Field label="Nama lengkap"><Input required maxLength={160} value={draft.name} onChange={e=>setDraft(v=>v?{...v,name:e.target.value}:v)} placeholder="Nama sesuai data resmi"/></Field>
    <Field label="Jabatan"><Input maxLength={120} value={draft.jobTitle} onChange={e=>setDraft(v=>v?{...v,jobTitle:e.target.value}:v)} placeholder="Mekanik, PJO, Pengawas"/></Field>
    <SelectField label="Status karyawan" value={draft.status} onChange={v=>setDraft(old=>old?{...old,status:v as "Aktif"|"Nonaktif"}:old)} options={[{value:"Aktif",label:"Aktif"},{value:"Nonaktif",label:"Nonaktif"}]}/>
    </FormGrid>
    <p className="rounded-xl border border-line bg-soft/50 p-2.5 text-xs leading-relaxed text-muted">Identitas bersama semua site. Ganti nama tampil di riwayat terhubung; teks lama tetap tersimpan.</p>
    <div className="mt-1 space-y-2">
     <DialogFooter>
      {superadmin&&draft.id!==null?<DeleteButton showLabel label="Hapus" title={"Hapus master karyawan "+draft.name+"?"} description="Penghapusan hanya diizinkan jika karyawan tidak memiliki riwayat mekanik dan tidak terdaftar di site lain. Data historis yang terhubung tidak akan dihapus." onConfirm={()=>void deleteEmployeeRecord(draft.id!)} disabled={busy}/>:null}
      <Button type="button" variant="secondary" disabled={busy} className="w-full" onClick={()=>setDraft(null)}>Batal</Button>
      <Button type="submit" variant="primary" loading={busy} className="w-full"><UserCheck className="size-4"/>Simpan karyawan</Button>
     </DialogFooter>
    </div>
   </form>:null}
  </Modal>
  <Modal open={selectedMechanic!==null} size="lg" title={selectedMechanic?.full_name??"Ringkasan mekanik"} description={selectedMechanic?selectedMechanic.nrp+" · "+(jobLabel(selectedMechanic.job_title)||"Jabatan kosong")+" · Riwayat terverifikasi":""} onClose={()=>setSelectedMechanic(null)}>
   {selectedMechanic?<div className="space-y-2">
    <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-line [&>div]:border-line [&>div]:bg-soft/50 [&>div:not(:last-child)]:border-r"><div className="min-w-0 px-2.5 py-2.5"><p className="text-[11px] leading-tight text-muted">Part diganti</p><p className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums text-steel">{selectedMechanicEvents.length.toLocaleString("id-ID")}</p></div><div className="min-w-0 px-2.5 py-2.5"><p className="text-[11px] leading-tight text-muted">Unit ditangani</p><p className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums text-steel">{new Set(selectedMechanicEvents.map(e=>e.cn)).size.toLocaleString("id-ID")}</p></div><div className="min-w-0 px-2.5 py-2.5"><p className="text-[11px] leading-tight text-muted">Jenis part</p><p className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums text-steel">{new Set(selectedMechanicEvents.map(e=>e.komponen).filter(Boolean)).size.toLocaleString("id-ID")}</p></div></div>
    <div className="overflow-hidden rounded-xl"><div className="border-b border-line bg-soft px-3 py-2"><h3 className="text-sm font-semibold">Riwayat pekerjaan</h3></div><div className="max-h-[min(55dvh,26rem)] divide-y divide-line overflow-y-auto overscroll-contain">{selectedMechanicEvents.map(event=><div key={event.id} className="grid min-w-0 gap-1 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"><div className="min-w-0"><p className="line-clamp-2 text-sm font-semibold" title={`${event.cn} · ${event.komponen||"Part tidak tercatat"}`}>{event.cn} · {event.komponen||"Part kosong"}</p><p className="mt-1 truncate text-xs text-muted">{formatDate(event.tanggal)} · {event.hm==null?"HM kosong":formatHm(event.hm)+" HM"}</p>{event.problem?<p className="mt-1 line-clamp-2 text-xs" title={event.problem}>{event.problem}</p>:null}</div><span className="whitespace-nowrap text-[11px] font-semibold text-steel sm:text-right">Ganti part</span></div>)}{!selectedMechanicEvents.length?<EmptyState compact message="0 riwayat terverifikasi."/>:null}</div></div>
   </div>:null}
  </Modal>
 </div>;
}
