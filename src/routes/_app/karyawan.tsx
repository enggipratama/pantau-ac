import { popupFactWide } from "@/lib/popup-facts";
import { syncAfterMutation } from "@/lib/mutation-sync";
import { scopedMechanicEvents } from "@/lib/mechanic-scope";
import { Popover, ActionPopoverContent, ActionPopoverItem, PopoverTrigger } from "@/components/ui/popover";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Users, UserCheck, UserX, Upload, Download, FileDown, Plus, Search, RefreshCw, ShieldCheck, ChevronRight } from "lucide-react";
import * as XLSX from "xlsx";
import { buildEmployeeWorkbook, EMPLOYEE_BIODATA_HEADERS, parseEmployeeWorkbook, type EmployeeImportRow } from "@/lib/employee-excel";
import { DatePicker } from "@/components/date-picker";
import { ageInYears, EMPTY_BIODATA, normalizeBiodata, planMcu, permitCountdownLabel, permitStatus, PERMIT_STATUS_LABEL, type EmployeeBiodata, type PermitStatus } from "@/lib/employee-biodata";
import { PageHeader } from "@/components/page-header";
import { Alert } from "@/components/alert";
import { adminErrorMessage, useAppContext, useIsAdmin, useSiteKode, useSnapshot } from "@/lib/role";
import { getEmployees, findEmployeeByNrp, saveEmployee, deleteEmployee, importEmployees, previewImportEmployees, getMechanicReviewQueue, verifyEventMechanic, getMechanicProductivity } from "@/lib/api";
import { BentoGrid } from "@/components/ui/bento-grid";
import { KpiCard } from "@/components/ui/kpi-card";
import { Modal, Field, Toolbar, SectionCard, FormGrid, ListRow, Picker } from "@/components/ui";
import { Badge, BadgeGroup } from "@/components/ui/badge";
import { PERMIT_BADGE_TONE } from "@/lib/badge-semantics";
import { PageControls } from "@/components/ui/page-controls";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/button";
import { RowAction } from "@/components/row-action";
import { DeleteButton } from "@/components/confirm-dialog";
import { todayInWita } from "@/lib/engine";
import { formatDate, formatHm } from "@/lib/format";
import { SectionMultiPicker, matchesSections, sectionOf, sectionOptions } from "@/components/section-filter";
import { EmptyState } from "@/components/empty-state";

export const Route = createFileRoute("/_app/karyawan")({ component: EmployeePage });

type Employee={id:number;nrp:string;name:string;jobTitle:string;status:string;siteActive:boolean;biodata?:EmployeeBiodata};
type Review={id:number;event_id:number;raw_name:string;status:string;cn_unit:string;tanggal:string;komponen:string;verified_employee_id:number|null};
type Candidate={id:number;nrp:string;name:string};
type Productivity={employee_id:number;nrp:string;full_name:string;job_title:string;replacement_count:number;unit_count:number;last_activity:string|null;event_ids:number[]};
type Draft={id:number|null;nrp:string;name:string;jobTitle:string;status:"Aktif"|"Nonaktif";siteActive:boolean;biodata:EmployeeBiodata};
type ImportReview={fileName:string;total:number;rows:EmployeeImportRow[];added:number;updated:number;duplicate:number;errors:string[];samples:string[];reviewToken:string;sourceSite:string|null;targetSite:string};

/** Jabatan tampil konsisten: "MEKANIK" dari data lama dibaca "Mekanik". */
const jobLabel=(value:string|null|undefined)=>{const v=(value??"").trim();return v.toLocaleUpperCase("id-ID")==="MEKANIK"?"Mekanik":v;};
function PermitCountdown({expiry,today}:{expiry?:string|null;today:string}){
 const state=permitStatus(expiry,today);
 return <Badge tone={PERMIT_BADGE_TONE[state]} className="tabular-nums" title={PERMIT_STATUS_LABEL[state]}>{permitCountdownLabel(expiry,today)}</Badge>;
}
function PermitLine({b,today}:{b?:EmployeeBiodata;today:string}){
 const state=permitStatus(b?.permitExpiry,today),plan=planMcu(b?.permitExpiry);
 const summary=b?.permitExpiry?`Permit: ${permitCountdownLabel(b.permitExpiry,today)} · Exp ${formatDate(b.permitExpiry)} · MCU ${formatDate(plan)}`:PERMIT_STATUS_LABEL[state];
 const label=[summary,b?.workLocation].filter(Boolean).join(" · ");
 return <span title={label} data-slot="permit-summary" className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] leading-snug text-muted"><Badge tone={PERMIT_BADGE_TONE[state]} title={PERMIT_STATUS_LABEL[state]}>{b?.permitExpiry?permitCountdownLabel(b.permitExpiry,today):PERMIT_STATUS_LABEL[state]}</Badge>{!b?.permitNumber&&b?.permitExpiry?<span className="font-medium text-amber">No. permit kosong</span>:null}{b?.permitExpiry?<><span className="whitespace-nowrap">Exp | {formatDate(b.permitExpiry)}</span><span className="whitespace-nowrap">MCU | {formatDate(plan)}</span></>:null}{b?.workLocation?<span className="block max-w-full truncate" title={b.workLocation}>{b.workLocation}</span>:null}</span>;
}
function EmployeePage(){
 const app=useAppContext();const site=useSiteKode();const admin=useIsAdmin();const snapshot=useSnapshot();const superadmin=snapshot.role==="superadmin";const router=useRouter();
 const [employees,setEmployees]=useState<Employee[]>([]);const [reviews,setReviews]=useState<Review[]>([]);const [candidates,setCandidates]=useState<Candidate[]>([]);const [productivity,setProductivity]=useState<Productivity[]>([]);
 const [biodataReady,setBiodataReady]=useState(false);const [permitFilter,setPermitFilter]=useState<"all"|PermitStatus>("all");
 const scope=site+":"+admin;const scopeRef=useRef(scope);scopeRef.current=scope;const refreshRef=useRef(0);
 const [today,setToday]=useState(snapshot.today);
 // Keep countdowns current even when the page stays open across midnight WITA.
 useEffect(()=>{
  const sync=()=>setToday(todayInWita());
  sync();const timer=window.setInterval(sync,60000);
  window.addEventListener("focus",sync);
  return()=>{window.clearInterval(timer);window.removeEventListener("focus",sync);};
 },[snapshot.today]);
 const [loading,setLoading]=useState(true);const [query,setQuery]=useState("");const [statusFilter,setStatusFilter]=useState("all");const [selectedSections,setSelectedSections]=useState<string[]>([]);const [notice,setNotice]=useState("");
 const [employeePage,setEmployeePage]=useState(1);const [productivityPage,setProductivityPage]=useState(1);const [employeePerPage,setEmployeePerPage]=useState(10);const [productivityPerPage,setProductivityPerPage]=useState(10);
 const [draft,setDraft]=useState<Draft|null>(null);const [draftOriginal,setDraftOriginal]=useState<Draft|null>(null);const [detail,setDetail]=useState<Employee|null>(null);const [selectedMechanic,setSelectedMechanic]=useState<Productivity|null>(null);const [busy,setBusy]=useState(false);const [lookupBusy,setLookupBusy]=useState(false);const [lookupMessage,setLookupMessage]=useState("");
 const [chosen,setChosen]=useState<Record<number,string>>({});const fileRef=useRef<HTMLInputElement>(null);
 const [importReview,setImportReview]=useState<ImportReview|null>(null);const [importError,setImportError]=useState("");
 async function refresh(){
  const request=++refreshRef.current;const scopeAtStart=scope;
  setLoading(true);setNotice("");
  try{
   const [e,r,p]=await Promise.all([getEmployees({data:{site}}),getMechanicReviewQueue({data:{site}}),getMechanicProductivity({data:{site}})]);
   if(scopeRef.current!==scopeAtStart||refreshRef.current!==request)return false;
   if([e.siteCode,r.siteCode,p.siteCode].some(code=>code!==site))throw new Error("Site karyawan tidak sesuai.");
   setEmployees(e.employees);setBiodataReady(e.biodataAvailable);setReviews(r.rows);setCandidates(r.employees);setProductivity(p.rows);return true;
  }catch{if(scopeRef.current===scopeAtStart&&refreshRef.current===request)setNotice("Data karyawan belum diperbarui. Muat ulang halaman.");return false;}finally{if(scopeRef.current===scopeAtStart&&refreshRef.current===request)setLoading(false);}
 }
 useEffect(()=>{setEmployees([]);setBiodataReady(false);setReviews([]);setCandidates([]);setProductivity([]);setDetail(null);setDraft(null);setImportReview(null);setPermitFilter("all");void refresh();},[site,admin]);
 const unitSectionMap=useMemo(()=>new Map(snapshot.units.map(u=>[u.cn,sectionOf(u)])),[snapshot.units]);
 const eventsById=useMemo(()=>new Map(snapshot.events.map(e=>[e.id,e])),[snapshot.events]);
 const verifiedEvents=useMemo(()=>new Map(productivity.map(row=>[row.employee_id,scopedMechanicEvents(row.event_ids,eventsById,unitSectionMap,selectedSections)])),[productivity,eventsById,unitSectionMap,selectedSections]);
 const sectionEmployees=employees.filter(e=>selectedSections.length===0||(verifiedEvents.get(e.id)?.length??0)>0);
 const activeCount=sectionEmployees.filter(e=>e.siteActive&&e.status==="Aktif").length;
 const inactiveCount=sectionEmployees.length-activeCount;
 const filtered=useMemo(()=>employees.filter(e=>{
  const q=query.trim().toLocaleLowerCase("id-ID");
  const match=!q||(e.nrp+" "+e.name+" "+e.jobTitle+(admin&&biodataReady?" "+(e.biodata?.workLocation??"")+" "+(e.biodata?.permitNumber??""):"")).toLocaleLowerCase("id-ID").includes(q);
  const active=e.siteActive&&e.status==="Aktif";
  const matchesPermit=!admin||!biodataReady||permitFilter==="all"||permitStatus(e.biodata?.permitExpiry,today)===permitFilter;
  return match&&matchesPermit&&(selectedSections.length===0||(verifiedEvents.get(e.id)?.length??0)>0)&&(statusFilter==="all"||(statusFilter==="active"&&active)||(statusFilter==="inactive"&&!active));
 }),[employees,query,statusFilter,selectedSections,verifiedEvents,admin,biodataReady,permitFilter,today]);
 const employeePageSize=employeePerPage;
 const employeePages=Math.max(1,Math.ceil(filtered.length/employeePageSize));
 const safeEmployeePage=Math.min(employeePage,employeePages);
 const visibleEmployees=filtered.slice((safeEmployeePage-1)*employeePageSize,safeEmployeePage*employeePageSize);
 const productivityPageSize=productivityPerPage;
 const scopedProductivity=productivity.flatMap(row=>{
  const jobs=verifiedEvents.get(row.employee_id)??[];
  return jobs.length?[{...row,replacement_count:jobs.length,unit_count:new Set(jobs.map(e=>e.cn)).size,last_activity:jobs[0].tanggal}]:[];
 }).sort((a,b)=>b.replacement_count-a.replacement_count||a.full_name.localeCompare(b.full_name,"id"));
 const productivityPages=Math.max(1,Math.ceil(scopedProductivity.length/productivityPageSize));
 const safeProductivityPage=Math.min(productivityPage,productivityPages);
 const visibleProductivity=scopedProductivity.slice((safeProductivityPage-1)*productivityPageSize,safeProductivityPage*productivityPageSize);
 const selectedMechanicEvents=selectedMechanic?verifiedEvents.get(selectedMechanic.employee_id)??[]:[];
 useEffect(()=>{setEmployeePage(1);setProductivityPage(1);},[query,statusFilter,selectedSections,permitFilter]);
 const pending=reviews.filter(r=>r.status!=="verified"&&matchesSections(unitSectionMap.get(r.cn_unit)??"Section belum diisi",selectedSections));
 function openNew(){setLookupMessage("");const next:Draft={id:null,nrp:"",name:"",jobTitle:"",status:"Aktif",siteActive:true,biodata:{...EMPTY_BIODATA}};setDraftOriginal(next);setDraft(next);}
 async function lookupEmployee(){
  const nrp=draft?.nrp.trim();if(!draft||draft.id!==null||!nrp||lookupBusy)return;
  setLookupBusy(true);setLookupMessage("");
  try{
   const result=await findEmployeeByNrp({data:{site,nrp}});
   if(scopeRef.current!==scope||result.siteCode!==site)return;
   if(result.found){
    setDraft(current=>current&&current.id===null&&current.nrp.trim().toUpperCase()===nrp.toUpperCase()
      ?{...current,nrp:result.employee.nrp,name:result.employee.name,jobTitle:result.employee.jobTitle,status:result.employee.status==="Nonaktif"?"Nonaktif":"Aktif",biodata:normalizeBiodata(result.employee.biodata)}:current);
    setLookupMessage(result.employee.siteActive
      ?"NRP ditemukan pada site ini. Data karyawan lama sudah diisikan."
      :"NRP ditemukan. Keanggotaan site sebelumnya tidak aktif dan akan diaktifkan kembali saat disimpan.");
   }else setLookupMessage("NRP belum terdaftar pada site ini. Silakan lengkapi data karyawan baru.");
  }catch(e){setLookupMessage(adminErrorMessage(e));}finally{setLookupBusy(false);}
 }
 function openEdit(e:Employee){const next:Draft={id:e.id,nrp:e.nrp,name:e.name,jobTitle:e.jobTitle,status:e.status==="Nonaktif"?"Nonaktif":"Aktif",siteActive:e.siteActive,biodata:normalizeBiodata(e.biodata)};setDraftOriginal(next);setDraft(next);}
 async function submitEmployee(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!draft||busy||lookupBusy)return;setBusy(true);setNotice("");
  try{
   const r=await saveEmployee({data:{site,id:draft.id,nrp:draft.nrp,name:draft.name,jobTitle:draft.jobTitle,status:draft.status,updateGlobal:draft.id==null||!draftOriginal||draft.nrp!==draftOriginal.nrp||draft.name!==draftOriginal.name||draft.jobTitle!==draftOriginal.jobTitle||draft.status!==draftOriginal.status,...(draft.id!==null&&draftOriginal&&draft.siteActive!==draftOriginal.siteActive?{siteActive:draft.siteActive}:{}),...(admin&&biodataReady?{biodata:draft.biodata}:{})}});
   if(!r.ok){setNotice(r.message);return;}
   setDraft(null);await syncAfterMutation(router,r.linkedExistingIdentity?"Karyawan ditambahkan ke site. Identitas global tetap.":draft.id==null?"Karyawan berhasil ditambahkan.":"Data karyawan berhasil diperbarui.",refresh);
  }catch(e){setNotice(adminErrorMessage(e));}finally{setBusy(false);}
 }
 async function deleteEmployeeRecord(employeeId:number){
  if(busy)return;setBusy(true);setNotice("");
  try{
   const r=await deleteEmployee({data:{site,id:employeeId}});
   if(!r.ok){setNotice(r.message);return;}
   setDraft(null);await syncAfterMutation(router,"Master karyawan berhasil dihapus.",refresh);
  }catch(e){setNotice(adminErrorMessage(e));}finally{setBusy(false);}
 }
 async function importFile(file?:File){
  if(!file)return;setNotice("");setImportError("");setBusy(true);
  try{
   if(file.size>20_000_000)throw new Error("File Excel terlalu besar (maksimal 20 MB).");
   const parsed=parseEmployeeWorkbook(XLSX,XLSX.read(await file.arrayBuffer(),{type:"array"}),today);
   const errors=[...parsed.errors];if(parsed.sourceSite&&parsed.sourceSite!==site)errors.push(`File berasal dari site ${parsed.sourceSite}, bukan ${site}.`);
   if(errors.length){setImportReview({fileName:file.name,total:parsed.rows.length,rows:parsed.rows,added:0,updated:0,duplicate:0,errors,samples:[],reviewToken:"",sourceSite:parsed.sourceSite,targetSite:site});return;}
   const review=await previewImportEmployees({data:{site,sourceSite:parsed.sourceSite,rows:parsed.rows}});
   setImportReview({fileName:file.name,total:parsed.rows.length,rows:parsed.rows,added:review.added,updated:review.updated,duplicate:review.duplicate,errors:review.errors,samples:review.changes,reviewToken:review.reviewToken,sourceSite:parsed.sourceSite,targetSite:site});
  }catch(e){setNotice(e instanceof Error?e.message:"File Excel tidak dapat dibaca.");}
  finally{setBusy(false);if(fileRef.current)fileRef.current.value="";}
 }
 async function confirmImport(){
  if(!importReview||busy||importReview.errors.length||!importReview.reviewToken||!(importReview.added+importReview.updated)||importReview.targetSite!==site)return;
  setBusy(true);setNotice("");setImportError("");
  try{
   const result=await importEmployees({data:{site,sourceSite:importReview.sourceSite,rows:importReview.rows,reviewToken:importReview.reviewToken}});
   if(!result.ok)throw new Error(result.message);
   setImportReview(null);await syncAfterMutation(router,`${result.added} karyawan baru · ${result.updated} diubah · ${result.skipped} dilewati.`,refresh);
  }catch(e){setImportError(e instanceof Error?e.message:"Impor gagal. Periksa file lalu coba lagi.");}finally{setBusy(false);}
 }
 function exportEmployees(rows:Employee[]){
  const wb=buildEmployeeWorkbook(XLSX,rows,site,{includeBiodata:admin&&biodataReady,today});XLSX.writeFile(wb,"Data_Karyawan_"+site+".xlsx");
 }
 function downloadTemplate(){
  const ws=XLSX.utils.aoa_to_sheet([["NRP","NAMA","JABATAN","STATUS",...(admin&&biodataReady?EMPLOYEE_BIODATA_HEADERS:[])]]);
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"KARYAWAN");
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["NRP dan nama wajib."],["Kolom kosong mempertahankan data lama."],["Status kerja berlaku global. Status site tidak diubah lewat impor."],...(admin&&biodataReady?[["Tanggal lahir dan Exp permit: YYYY-MM-DD atau DD/MM/YYYY. Umur, sisa hari permit, dan Plan MCU dihitung otomatis."],["Biodata berlaku untuk site tujuan. Kolom kosong tidak menghapus data lama."]]:[]),["123456","Nama Karyawan","Mekanik","Aktif"]]),"PETUNJUK");
  XLSX.writeFile(wb,"Template_Master_Karyawan.xlsx");
 }
 async function verify(row:Review){
  const employeeId=Number(chosen[row.id]);if(!employeeId||busy)return;
  setBusy(true);setNotice("");
  try{const result=await verifyEventMechanic({data:{site,reviewId:row.id,employeeId}});if(!result.ok){setNotice(result.message);return;}
   await syncAfterMutation(router,"Nama mekanik berhasil diverifikasi.",refresh);
  }catch(e){setNotice(adminErrorMessage(e));}finally{setBusy(false);}
 }
 return <div className="min-w-0 space-y-2">
  <PageHeader icon={Users} title="Karyawan"
   description={`Karyawan ${app.active?.nama??site} · Identitas global, keanggotaan per site.`}
   actions={<div className="flex w-full min-w-0 items-stretch justify-end gap-1.5 sm:w-auto"><span title={app.active?.nama??site} className="hidden min-w-0 items-center gap-1 rounded-lg bg-soft px-2 text-xs font-semibold text-muted sm:inline-flex"><span className="shrink-0 text-muted">Site</span><span className="truncate">{app.active?.nama??site}</span></span>{admin?<Button variant="primary" className="min-w-0 flex-1 whitespace-nowrap px-3 sm:flex-none" aria-label="Tambah karyawan" title="Tambah karyawan" onClick={openNew}><Plus className="size-4 shrink-0"/>Tambah karyawan</Button>:null}</div>}/>
  {notice?<Alert tone="danger" title="Belum berhasil">{notice}</Alert>:null}
  {(loading || employees.length>0 || pending.length>0) && <BentoGrid>
   <KpiCard label={selectedSections.length?"Karyawan | Section":"Karyawan"} value={loading?"…":sectionEmployees.length} unit="orang" icon={Users} tone="steel"/>
   <KpiCard label={selectedSections.length?"Aktif | Section":"Aktif di site"} value={loading?"…":activeCount} unit="orang" icon={UserCheck} tone="ok"/>
   <KpiCard label={selectedSections.length?"Tidak aktif | Section":"Tidak aktif di site"} value={loading?"…":inactiveCount} unit="orang" icon={UserX} tone="neutral"/>
   <KpiCard label="Nama belum cocok" value={loading?"…":pending.length} unit="catatan" icon={ShieldCheck} tone="prepare"/>
  </BentoGrid>}

  <BentoGrid layout="workspace">
  <div className="flex min-w-0 flex-col gap-2 lg:col-span-7">
  <SectionCard title="Daftar karyawan">
   {(loading||employees.length>0) && <Toolbar className="mb-2"
    search={<label className="relative block min-w-0"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"/><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder={admin&&biodataReady?"Cari nama, NRP, lokasi, permit":"Cari nama / NRP"} className="pl-9"/></label>}
    filters={<><div className="min-w-0 [&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0"><SectionMultiPicker value={selectedSections} options={sectionOptions(snapshot.units)} onChange={setSelectedSections}/></div><div className="min-w-0 [&_button]:!justify-between [&_button]:text-left"><SelectField label="Status aktif di site" hideLabel value={statusFilter} onChange={setStatusFilter} options={[{value:"all",label:"Semua status"},{value:"active",label:"Aktif"},{value:"inactive",label:"Nonaktif"}]}/></div>{admin&&biodataReady?<div className="min-w-0 [&_button]:!justify-between [&_button]:text-left"><SelectField label="Status permit" hideLabel value={permitFilter} onChange={v=>setPermitFilter(v as "all"|PermitStatus)} options={[{value:"all",label:"Semua permit"},...Object.entries(PERMIT_STATUS_LABEL).map(([value,label])=>({value,label}))]}/></div>:null}</>}
   />}
   <div className="flex min-w-0 flex-wrap items-center gap-1.5 mb-2">
    <Popover><PopoverTrigger asChild><Button variant="secondary" size="sm" aria-label="Excel karyawan"><Download className="size-4 shrink-0"/>Excel</Button></PopoverTrigger><ActionPopoverContent align="start">
      <ActionPopoverItem icon={<Download />} aria-label="Unduh hasil filter karyawan" disabled={!filtered.length} onClick={()=>exportEmployees(filtered)}>Unduh hasil filter · {filtered.length.toLocaleString("id-ID")}</ActionPopoverItem><ActionPopoverItem icon={<Download />} aria-label="Unduh semua karyawan" disabled={!employees.length} onClick={()=>exportEmployees(employees)}>Unduh semua karyawan</ActionPopoverItem><ActionPopoverItem icon={<FileDown />} aria-label="Template Excel karyawan" onClick={downloadTemplate}>Template Excel</ActionPopoverItem>
     {admin?<><ActionPopoverItem icon={<Upload />} aria-label="Impor Excel karyawan" disabled={busy} onClick={()=>fileRef.current?.click()}>Impor Excel</ActionPopoverItem></>:null}
    </ActionPopoverContent></Popover>
    {admin?<input ref={fileRef} type="file" accept=".xlsx,.xls" className="sr-only" aria-label="Pilih file Excel karyawan" tabIndex={-1} onChange={e=>void importFile(e.target.files?.[0])}/>:null}
    <Button variant="secondary" size="sm" aria-label="Muat ulang data karyawan" title="Muat ulang" onClick={()=>void refresh()} disabled={loading}><RefreshCw className="size-4 shrink-0"/>Muat ulang</Button>
   </div>

   <div className="min-h-0 min-w-0 overflow-hidden">
    {loading?<EmptyState compact loading message="Memuat data karyawan…"/>:filtered.length?<div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
     <div className="mobile-record-list bg-soft/50 p-2 md:hidden" aria-label="Daftar karyawan mobile">
      {visibleEmployees.map(e=><ListRow key={e.id} className={admin&&biodataReady?"employee-preview-row":undefined}
       title={<span className="block break-words" title={e.name}>{e.name}</span>}
       meta={<span className="block break-words" title={e.nrp+" · "+(jobLabel(e.jobTitle)||"Jabatan belum diisi")}><span className="font-mono font-bold text-steel">{e.nrp}</span> · {jobLabel(e.jobTitle)||"Jabatan belum diisi"}</span>}
       metaDetail={admin&&biodataReady?<PermitLine b={e.biodata} today={today}/>:null}
       badge={<span className="record-status-with-icon"><BadgeGroup align="end">{e.status==="Aktif"&&e.siteActive?<Badge tone="ok" title="Status kerja dan keanggotaan aktif; bukan status permit">Aktif</Badge>:<Badge tone="history" className="shrink-0 whitespace-nowrap" title={e.siteActive?`Status kerja global: ${e.status}`:"Keanggotaan tidak aktif di site ini"} aria-label={e.siteActive?`Status kerja global: ${e.status}`:"Keanggotaan tidak aktif di site ini"}>{e.siteActive?"Nonaktif":"Nonaktif site"}</Badge>}</BadgeGroup><ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true"/></span>}
       onOpen={()=>setDetail(e)} openLabel={"Lihat detail karyawan "+e.name}
      />)}
     </div>
     <div className="hidden min-w-0 overflow-x-auto md:block" role="region" aria-label="Tabel karyawan" tabIndex={0}>
      <table className="readable-data-table w-full min-w-[34rem] table-auto text-left text-[13px]"><colgroup><col className="hidden w-12 xl:table-column"/><col className="w-36"/><col/><col className="hidden 2xl:table-column"/><col className="w-28"/><col className="w-10"/></colgroup><thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted"><tr><th scope="col" className="hidden h-10 w-12 whitespace-nowrap px-3 py-2 font-semibold xl:table-cell">No</th><th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">NRP</th><th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">Nama</th><th scope="col" className="hidden h-10 whitespace-nowrap px-3 py-2 font-semibold 2xl:table-cell">Jabatan</th><th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">Status</th><th scope="col" className="h-10 w-10 whitespace-nowrap px-2 py-2"><span className="sr-only">Detail</span></th></tr></thead><tbody>{visibleEmployees.map((e,i)=><tr key={e.id} onClick={()=>setDetail(e)} className="cursor-pointer border-t border-line/70 even:bg-soft/50 hover:bg-soft"><td className="hidden px-3 py-2 tabular-nums text-muted xl:table-cell">{(safeEmployeePage-1)*employeePageSize+i+1}</td><td className="truncate px-3 py-2 font-mono font-bold text-steel" title={e.nrp}>{e.nrp}</td><td className="min-w-0 px-3 py-2 font-semibold"><button type="button" aria-haspopup="dialog" aria-label={"Lihat detail karyawan "+e.name} title={e.name} onClick={ev=>{ev.stopPropagation();setDetail(e);}} className="block min-h-8 w-full min-w-0 truncate text-left underline-offset-2 hover:text-steel hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-steel">{e.name}</button><span className="block truncate text-[11px] font-normal text-muted 2xl:hidden" title={jobLabel(e.jobTitle)||"Jabatan belum diisi"}>{jobLabel(e.jobTitle)||"Jabatan belum diisi"}</span>{admin&&biodataReady?<div className="min-w-0"><PermitLine b={e.biodata} today={today}/></div>:null}</td><td className="hidden truncate px-3 py-2 text-muted 2xl:table-cell" title={jobLabel(e.jobTitle)||undefined}>{jobLabel(e.jobTitle)||"—"}</td><td className="px-3 py-2">{e.status==="Aktif"&&e.siteActive?<Badge tone="ok">Aktif</Badge>:<Badge tone="history" className="whitespace-nowrap" title={e.siteActive?`Status kerja global: ${e.status}`:"Keanggotaan tidak aktif di site ini"} aria-label={e.siteActive?`Status kerja global: ${e.status}`:"Keanggotaan tidak aktif di site ini"}>{e.siteActive?"Nonaktif":"Nonaktif site"}</Badge>}</td><td className="px-2 py-2 text-muted"><ChevronRight className="size-4" aria-hidden="true"/></td></tr>)}</tbody></table>
     </div>
     <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 sm:px-4"><p className="min-w-0 text-xs tabular-nums text-muted" aria-live="polite">{filtered.length?(safeEmployeePage-1)*employeePageSize+1:0}–{Math.min(safeEmployeePage*employeePageSize,filtered.length)} dari {filtered.length.toLocaleString("id-ID")} karyawan</p><PageControls page={safeEmployeePage} pageCount={employeePages} perPage={employeePerPage} sizes={[10,20,50]} noun="Baris" onPage={setEmployeePage} onPerPage={n=>{setEmployeePerPage(n);setEmployeePage(1);}}/></div>
    </div>:employees.length===0?<EmptyState compact icon={Users} title="Belum ada karyawan di site ini" message={admin?"Tambah karyawan atau impor Excel.":"Admin site belum menambahkan karyawan."}/>:<EmptyState compact icon={Search} message="0 karyawan sesuai filter." action={{label:"Atur ulang filter",onClick:()=>{setQuery("");setStatusFilter("all");setSelectedSections([]);setPermitFilter("all");}}}/>}
   </div>
  </SectionCard>
  </div>

  {(loading||employees.length>0||pending.length>0||scopedProductivity.length>0) && <div className="flex min-w-0 flex-col gap-2 lg:col-span-5"><SectionCard title="Verifikasi mekanik" description={pending.length?"Cocokkan mekanik di catatan lama.":undefined} className="h-auto"
    actions={<Badge tone={loading?"progress":pending.length?"prepare":"ok"} className="tabular-nums">{loading?"Memuat…":`${pending.length.toLocaleString("id-ID")} nama menunggu`}</Badge>}>
    <div data-slot="mechanic-review-list" className="relative min-w-0 divide-y divide-line/70 pr-1 md:max-h-[18rem] md:overflow-y-auto md:overscroll-contain lg:max-h-[13rem]">
     {loading?<EmptyState compact loading message="Memuat verifikasi mekanik…"/>:pending.length?pending.slice(0,10).map(row=><div key={row.id} className="px-1 py-2.5">
      <div className="flex min-w-0 items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-semibold" title={row.raw_name}>{row.raw_name}</p><p className="mt-1 line-clamp-2 text-xs text-muted" title={`${row.cn_unit} · ${row.komponen} · ${formatDate(row.tanggal)}`}>{row.cn_unit} · {row.komponen} · {formatDate(row.tanggal)}</p></div><Badge tone="warning" className="shrink-0 whitespace-nowrap">{row.status}</Badge></div>
      {admin?<div className="mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2 [&>*]:min-w-0 [&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0"><Picker label="Pilih karyawan" value={chosen[row.id]??""} onChange={v=>setChosen(old=>({...old,[row.id]:v}))} options={candidates.map(e=>({value:String(e.id),label:e.name,hint:e.nrp}))} placeholder="Pilih karyawan"/><Button className="shrink-0 justify-center" aria-label={`Verifikasi ${row.raw_name}`} disabled={busy||!chosen[row.id]} onClick={()=>void verify(row)}><ShieldCheck className="size-4 shrink-0"/>Cocok</Button></div>:null}
     </div>):<p className="py-1 text-xs text-muted">Tidak ada verifikasi tertunda.</p>}
     {pending.length>10?<p className="px-1 pt-2 text-xs text-muted">Menampilkan 10 dari {pending.length} nama. Verifikasi dulu, sisanya muncul setelahnya.</p>:null}
    </div>
   </SectionCard>
  <SectionCard title="Pekerjaan mekanik" description="Catatan pekerjaan terverifikasi sesuai Section." className="h-auto">
    {loading?<EmptyState compact loading message="Memuat pekerjaan mekanik…"/>:!scopedProductivity.length?<EmptyState compact message={selectedSections.length?"0 mekanik sesuai filter.":"0 mekanik terverifikasi."}/>:<div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
    <div className="min-w-0 overflow-x-auto" role="region" aria-label="Tabel pekerjaan mekanik" tabIndex={0}><table className="readable-data-table w-full min-w-[22rem] table-auto text-left text-[13px] sm:min-w-[24rem]"><colgroup><col/><col className="w-20"/><col className="hidden w-20 min-[420px]:table-column"/><col className="hidden w-28 2xl:table-column"/><col className="w-10"/></colgroup><thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted"><tr><th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">Mekanik</th><th scope="col" className="h-10 whitespace-nowrap px-3 py-2 text-right font-semibold" title="Jumlah catatan pekerjaan terverifikasi">Catatan</th><th scope="col" className="hidden h-10 whitespace-nowrap px-3 py-2 text-right font-semibold min-[420px]:table-cell" title="Jumlah kode unit unik dalam catatan terverifikasi">Unit</th><th scope="col" className="hidden h-10 whitespace-nowrap px-3 py-2 font-semibold 2xl:table-cell" title="Tanggal catatan pekerjaan terverifikasi terakhir">Catatan terakhir</th><th scope="col" className="h-10 w-10 whitespace-nowrap px-2 py-2"><span className="sr-only">Detail</span></th></tr></thead><tbody>{visibleProductivity.map(p=><tr key={p.employee_id} onClick={()=>setSelectedMechanic(p)} className="cursor-pointer border-t border-line/70 even:bg-soft/50 hover:bg-soft"><td className="min-w-0 px-3 py-2"><button type="button" title={p.full_name} className="block min-h-8 w-full min-w-0 truncate text-left font-semibold leading-8 text-ink underline-offset-2 hover:text-steel hover:underline focus-visible:rounded-sm" onClick={ev=>{ev.stopPropagation();setSelectedMechanic(p);}} aria-label={"Lihat pekerjaan "+p.full_name}>{p.full_name}</button><span className="block truncate text-[11px] text-muted" title={`${p.nrp}${jobLabel(p.job_title)?" · "+jobLabel(p.job_title):""}`}><span className="font-mono font-bold text-steel">{p.nrp}</span>{jobLabel(p.job_title)?" · "+jobLabel(p.job_title):""}</span><span className="block text-[11px] text-muted 2xl:hidden">Terakhir | {formatDate(p.last_activity)}</span><span className="block text-[11px] text-muted min-[420px]:hidden">{p.unit_count.toLocaleString("id-ID")} unit</span></td><td className="whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums text-steel">{p.replacement_count.toLocaleString("id-ID")}</td><td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums min-[420px]:table-cell">{p.unit_count.toLocaleString("id-ID")}</td><td className="hidden whitespace-nowrap px-3 py-2 text-muted 2xl:table-cell">{formatDate(p.last_activity)}</td><td className="px-2 py-2 text-muted"><ChevronRight className="size-4" aria-hidden="true"/></td></tr>)}</tbody></table></div>
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 sm:px-4"><p className="min-w-0 text-xs tabular-nums text-muted" aria-live="polite">{scopedProductivity.length?(safeProductivityPage-1)*productivityPageSize+1:0}–{Math.min(safeProductivityPage*productivityPageSize,scopedProductivity.length)} dari {scopedProductivity.length.toLocaleString("id-ID")} mekanik</p><PageControls page={safeProductivityPage} pageCount={productivityPages} perPage={productivityPerPage} sizes={[10,20,50]} noun="Baris" onPage={setProductivityPage} onPerPage={n=>{setProductivityPage(n);setProductivityPage(1);}}/></div>
    </div>}
   </SectionCard></div>}
  </BentoGrid>

  <Modal open={importReview!==null} size="lg" title="Tinjau impor karyawan" description={importReview?"File: "+importReview.fileName+" · Site tujuan: "+(app.active?.nama??site)+". Belum ada data yang disimpan.":""} onClose={()=>!busy&&setImportReview(null)}>
   {importReview?<div className="space-y-2">
    {importError?<Alert tone="danger" title="Impor belum berhasil">{importError}</Alert>:null}
    <div className="fixed-five-grid">
     {[{label:"Total baris",value:importReview.total,tone:"text-ink"},{label:"Karyawan baru",value:importReview.added,tone:"text-ok"},{label:"Data diperbarui",value:importReview.updated,tone:"text-steel"},{label:"Dilewati",value:importReview.duplicate,tone:importReview.duplicate?"text-amber":"text-muted"},{label:"Baris bermasalah",value:importReview.errors.length,tone:importReview.errors.length?"text-danger":"text-muted"}].map(item=><div key={item.label} className="flex min-w-0 flex-col rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><p className="text-xs leading-tight text-muted">{item.label}</p><p className={`mt-auto pt-1 text-lg font-bold tabular-nums ${item.tone}`}>{item.value.toLocaleString("id-ID")}</p></div>)}
    </div>
    {importReview.samples.length?<div className="rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><p className="text-xs font-semibold">Rincian perubahan</p><ul className="mt-1.5 max-h-24 space-y-1 overflow-y-auto text-xs text-muted">{importReview.samples.map((s,i)=><li key={i} className="break-words" title={s}>{s}</li>)}</ul></div>:null}
    {importReview.errors.length?<div className="rounded-xl border border-danger/40 bg-danger-bg p-2.5" role="alert"><p className="text-xs font-bold text-danger">{importReview.errors.length} masalah ditemukan. Tidak ada data yang disimpan.</p><ul className="mt-2 max-h-36 list-disc space-y-1 overflow-y-auto pl-4 text-xs text-danger">{importReview.errors.slice(0,15).map((s,i)=><li key={i}>{s}</li>)}</ul>{importReview.errors.length>15?<p className="mt-1 text-xs text-danger">+{importReview.errors.length-15} error lainnya.</p>:null}</div>:null}
    {importReview.duplicate>0?<p className="text-xs text-muted">{importReview.duplicate.toLocaleString("id-ID")} baris identik atau tanpa perubahan dilewati.</p>:null}
    {importReview.rows.length>2000?<p className="text-xs font-medium text-danger" role="alert">Baris valid {importReview.rows.length.toLocaleString("id-ID")} melebihi batas 2.000 baris per impor. Pecah file menjadi beberapa bagian.</p>:null}
    {!importReview.rows.length?<p className="text-xs text-muted">Tidak ada baris valid untuk disimpan. Perbaiki file lalu impor ulang.</p>:null}
    <DialogFooter>
     <Button type="button" variant="secondary" disabled={busy} className="w-full" onClick={()=>setImportReview(null)}>Batal</Button>
     <Button type="button" variant="primary" aria-label={`Impor ${importReview.added+importReview.updated} karyawan`} loading={busy} loadingText="Mengimpor…" disabled={importReview.errors.length>0||!(importReview.added+importReview.updated)||importReview.rows.length>2000} className="w-full" onClick={()=>void confirmImport()}><Upload className="size-4 shrink-0"/>Impor {(importReview.added+importReview.updated).toLocaleString("id-ID")} karyawan</Button>
    </DialogFooter>
   </div>:null}
  </Modal>
  <Modal open={detail!==null} title={detail?"Detail karyawan · "+detail.name:"Detail karyawan"} description={detail?detail.nrp+" · "+(jobLabel(detail.jobTitle)||"Jabatan belum diisi"):undefined} onClose={()=>setDetail(null)}>
   {detail?<div className="space-y-2">
    <dl className="summary-facts-grid gap-1.5 text-sm">
     {([["Nama",detail.name],["NRP",detail.nrp],["Jabatan",jobLabel(detail.jobTitle)||"Belum diisi"],["Status kerja | Global",detail.status],["Keanggotaan | Site",detail.siteActive?"Aktif":"Nonaktif"],["Site",app.active?.nama??site]] as [string,string][]).map(([label,value])=><div key={label} data-popup-wide={popupFactWide(label, value) || undefined} className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="truncate text-[11px] text-muted">{label}</dt><dd className="detail-value mt-0.5 break-words font-semibold leading-snug" title={value} tabIndex={value.length>60?0:undefined}>{value}</dd></div>)}
    </dl>
    {admin&&biodataReady?<div className="space-y-1.5">
      <h3 className="text-sm font-semibold">Biodata | Site ini</h3>
      <dl className="summary-facts-grid gap-1.5 text-sm">
       {([
         ["Tanggal lahir",detail.biodata?.birthDate?formatDate(detail.biodata.birthDate):"Belum diisi"],
         ["Umur",ageInYears(detail.biodata?.birthDate,today)==null?"Belum diisi":ageInYears(detail.biodata?.birthDate,today)+" tahun"],
         ["Lokasi kerja",detail.biodata?.workLocation||"Belum diisi"],
         ["Nomor permit",detail.biodata?.permitNumber||"Belum diisi"],
         ["Exp permit",detail.biodata?.permitExpiry?formatDate(detail.biodata.permitExpiry):"Belum diisi"],
         ["Plan MCU",planMcu(detail.biodata?.permitExpiry)?formatDate(planMcu(detail.biodata?.permitExpiry)):"Belum diisi"],
       ] as [string,string][]).map(([label,value])=><div key={label} data-popup-wide={popupFactWide(label, value) || undefined} className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="text-[11px] text-muted">{label}</dt><dd className="detail-value mt-0.5 break-words font-semibold leading-snug" title={value} tabIndex={value.length>60?0:undefined}>{value}</dd>{label==="Exp permit"&&detail.biodata?.permitExpiry?<PermitCountdown expiry={detail.biodata.permitExpiry} today={today}/>:null}</div>)}
      </dl>
      <p className="text-xs text-muted">Plan MCU = 70 hari sebelum Exp permit. Ini rencana, bukan status MCU aktual.</p>
    </div>:admin?<p className="text-xs text-muted">Biodata belum tersedia pada database ini.</p>:null}
    <p className="text-xs text-muted">NRP, nama, jabatan, dan status kerja berlaku untuk semua site. Keanggotaan dan biodata hanya berlaku pada site ini. Status Aktif tidak membuktikan permit masih berlaku.</p>
    <DialogFooter className={admin?undefined:"hidden"}>
     {admin?<RowAction kind="edit" aria-haspopup="dialog" aria-label={"Ubah "+detail.name} onClick={()=>{const e=detail;setDetail(null);openEdit(e);}}/>:null}
    </DialogFooter>
   </div>:null}
  </Modal>
  <Modal open={draft!==null} title={draft?.id==null?"Tambah karyawan":"Ubah karyawan"} description={`Identitas NRP dipakai bersama · Site: ${app.active?.nama??site}`} dirty={JSON.stringify(draft)!==JSON.stringify(draftOriginal)} onClose={()=>!busy&&setDraft(null)}>
   {notice?<Alert tone="danger" title="Data belum tersimpan" className="mb-3">{notice}</Alert>:null}
   {draft?<form className="space-y-2" onSubmit={e=>void submitEmployee(e)}>
    <FormGrid>
    <Field label="NRP"><Input required maxLength={40} value={draft.nrp} onChange={e=>{setLookupMessage("");setDraft(v=>v?{...v,nrp:e.target.value}:v);}} onBlur={()=>void lookupEmployee()} placeholder="Masukkan NRP"/>{lookupBusy?<p className="mt-1 text-xs text-muted">Memeriksa NRP…</p>:lookupMessage?<p className="mt-1 text-xs text-muted">{lookupMessage}</p>:<p className="mt-1 text-xs text-muted">Setelah NRP diisi, data lama akan dicari otomatis.</p>}</Field>
    <Field label="Nama lengkap"><Input required maxLength={160} value={draft.name} onChange={e=>setDraft(v=>v?{...v,name:e.target.value}:v)} placeholder="Nama sesuai data resmi"/></Field>
    <Field label="Jabatan"><Input maxLength={120} value={draft.jobTitle} onChange={e=>setDraft(v=>v?{...v,jobTitle:e.target.value}:v)} placeholder="Mekanik, PJO, Pengawas"/></Field>
    <SelectField label="Status kerja | Global" value={draft.status} onChange={v=>setDraft(old=>old?{...old,status:v as "Aktif"|"Nonaktif"}:old)} options={[{value:"Aktif",label:"Aktif"},{value:"Nonaktif",label:"Nonaktif"}]}/>
    </FormGrid>
    <div className="min-w-0 space-y-1.5 border-t border-line pt-2">
     {draft.id!==null?<SelectField label="Keanggotaan | Site ini" value={draft.siteActive?"active":"inactive"} onChange={v=>setDraft(old=>old?{...old,siteActive:v==="active"}:old)} options={[{value:"active",label:"Aktif di site"},{value:"inactive",label:"Nonaktif di site"}]}/>:null}
     <p className="text-xs text-muted">{draft.id!==null?"Jika pindah site, nonaktifkan keanggotaan di site ini. Riwayat tetap tersimpan, site lain tidak berubah.":"Menambah karyawan akan mengaktifkan keanggotaan pada site ini."}</p>
     {draftOriginal&&draft.status!==draftOriginal.status?<p role="status" className="rounded-lg border border-line bg-soft px-2.5 py-1.5 text-xs font-medium text-ink">Perubahan status kerja berlaku di semua site.</p>:null}
    </div>
    {admin&&biodataReady?<div className="min-w-0 space-y-1.5 border-t border-line pt-2">
     <h3 className="text-sm font-semibold">Biodata | Site ini</h3>
     <FormGrid className="grid-cols-2">
      <DatePicker label="Tanggal lahir" min="1900-01-01" max={today} monthYear clearable value={draft.biodata.birthDate??""} onChange={date=>setDraft(v=>v?{...v,biodata:{...v.biodata,birthDate:date||null}}:v)}/>
      <Field label="Umur (otomatis)"><Input readOnly aria-label="Umur otomatis" value={ageInYears(draft.biodata.birthDate,today)==null?"":ageInYears(draft.biodata.birthDate,today)+" tahun"} placeholder="—"/></Field>
      <Field label="Nomor permit"><Input maxLength={80} value={draft.biodata.permitNumber??""} onChange={e=>setDraft(v=>v?{...v,biodata:{...v.biodata,permitNumber:e.target.value||null}}:v)} placeholder="Nomor permit"/></Field>
      <Field label="Lokasi kerja"><Input maxLength={160} value={draft.biodata.workLocation??""} onChange={e=>setDraft(v=>v?{...v,biodata:{...v.biodata,workLocation:e.target.value||null}}:v)} placeholder="Contoh: Haju"/></Field>
      <div className="min-w-0"><DatePicker label="Exp permit" min="1900-01-01" monthYear clearable value={draft.biodata.permitExpiry??""} onChange={date=>setDraft(v=>v?{...v,biodata:{...v.biodata,permitExpiry:date||null}}:v)}/><div className="mt-0.5" aria-live="polite"><PermitCountdown expiry={draft.biodata.permitExpiry} today={today}/></div></div>
      <Field label="Plan MCU (otomatis)"><Input readOnly aria-label="Plan MCU otomatis" value={planMcu(draft.biodata.permitExpiry)?formatDate(planMcu(draft.biodata.permitExpiry)):""} placeholder="—"/><p className="mt-0.5 text-[11px] text-muted">70 hari sebelum Exp permit</p></Field>
     </FormGrid>
    </div>:admin?<p className="text-xs text-muted">Biodata belum tersedia pada database ini. Data karyawan tetap bisa disimpan.</p>:null}
    <p className="rounded-xl border border-line bg-soft/50 p-2.5 text-xs leading-relaxed text-muted">Identitas dan status kerja bersama semua site. Ganti nama tampil di riwayat terhubung; teks lama tetap tersimpan. Untuk berhenti di satu site, gunakan keanggotaan Nonaktif.</p>
    <div className="mt-1 space-y-2">
     <DialogFooter>
      {superadmin&&draft.id!==null?<DeleteButton showLabel label="Hapus" title={"Hapus master karyawan "+draft.name+"?"} description="Penghapusan hanya diizinkan jika karyawan tidak memiliki riwayat mekanik dan tidak terdaftar di site lain. Data historis yang terhubung tidak akan dihapus." onConfirm={()=>void deleteEmployeeRecord(draft.id!)} disabled={busy}/>:null}
      <Button type="button" variant="secondary" disabled={busy} className="w-full" onClick={()=>setDraft(null)}>Batal</Button>
      <Button type="submit" variant="primary" loading={busy} disabled={lookupBusy} className="w-full"><UserCheck className="size-4"/>Simpan karyawan</Button>
     </DialogFooter>
    </div>
   </form>:null}
  </Modal>
  <Modal open={selectedMechanic!==null} size="lg" title={selectedMechanic?.full_name??"Ringkasan mekanik"} description={selectedMechanic?selectedMechanic.nrp+" · "+(jobLabel(selectedMechanic.job_title)||"Jabatan kosong")+" · Riwayat terverifikasi":""} onClose={()=>setSelectedMechanic(null)}>
   {selectedMechanic?<div className="space-y-2">
    <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-line [&>div]:border-line [&>div]:bg-soft/50 [&>div:not(:last-child)]:border-r"><div className="min-w-0 px-2.5 py-2.5"><p className="text-[11px] leading-tight text-muted">Pergantian part</p><p className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums text-steel">{selectedMechanicEvents.length.toLocaleString("id-ID")} <small className="text-xs font-normal text-muted">catatan</small></p></div><div className="min-w-0 px-2.5 py-2.5"><p className="text-[11px] leading-tight text-muted">Unit ditangani</p><p className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums text-steel">{new Set(selectedMechanicEvents.map(e=>e.cn)).size.toLocaleString("id-ID")} <small className="text-xs font-normal text-muted">unit</small></p></div><div className="min-w-0 px-2.5 py-2.5"><p className="text-[11px] leading-tight text-muted">Jenis part</p><p className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums text-steel">{new Set(selectedMechanicEvents.map(e=>e.komponen).filter(Boolean)).size.toLocaleString("id-ID")} <small className="text-xs font-normal text-muted">jenis</small></p></div></div>
    <div className="overflow-hidden rounded-xl"><div className="border-b border-line bg-soft px-3 py-2"><h3 className="text-sm font-semibold">Riwayat pekerjaan</h3></div><div className="max-h-[min(55dvh,26rem)] divide-y divide-line overflow-y-auto overscroll-contain">{selectedMechanicEvents.map(event=><div key={event.id} className="grid min-w-0 gap-1 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"><div className="min-w-0"><p className="line-clamp-2 text-sm font-semibold" title={`${event.cn} · ${event.komponen||event.problem||"Catat HM"}`}>{event.cn} · {event.komponen||event.problem||"Catat HM"}</p><p className="mt-1 truncate text-xs text-muted">{formatDate(event.tanggal)} · {event.hm==null?"HM kosong":formatHm(event.hm)+" HM"}</p>{event.problem?<p className="mt-1 line-clamp-2 text-xs" title={event.problem}>{event.problem}</p>:null}</div><span className="whitespace-nowrap text-[11px] font-semibold text-steel sm:text-right">{event.jenis==="UPDATE HM"?"Pekerjaan":"Ganti part"}</span></div>)}{!selectedMechanicEvents.length?<EmptyState compact message="0 riwayat terverifikasi."/>:null}</div></div>
   </div>:null}
  </Modal>
 </div>;
}
