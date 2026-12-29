import { parseStrictInteger } from "@/lib/strict-numbers";
import { syncAfterMutation } from "@/lib/mutation-sync";
import { useMemo, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { CalendarClock, Gauge, ClipboardCheck, AlertTriangle, Search, History, CalendarDays, Settings2, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { BentoGrid } from "@/components/ui/bento-grid";
import { Badge } from "@/components/ui/badge";
import { PS_BADGE_TONE } from "@/lib/badge-semantics";
import { Button } from "@/components/button";
import { Input } from "@/components/ui/input";
import { Field, FormGrid, Modal, Picker } from "@/components/ui";
import { DialogFooter } from "@/components/ui/dialog";
import { DatePicker } from "@/components/date-picker";
import { PageControls } from "@/components/ui/page-controls";
import { EmptyState } from "@/components/empty-state";
import { SectionMultiPicker, matchesSections, sectionOf, sectionOptions } from "@/components/section-filter";
import { useSnapshot, useIsAdmin, useSiteKode, adminErrorMessage } from "@/lib/role";
import { getPsWorkspace, savePsBaseline, savePsBaselines, setPsSchedule, submitPsActual, reviewPsActual, reopenLatestPs } from "@/lib/ps-planning-api";
import { buildPsRows, PS_STATUS_LABEL, PS_BASELINE_HISTORY_LABEL, PS_AVG_SOURCE_LABEL, psScheduleIssue, previewPsBaseline, psIntervalAt, psFromEvent, psActualMilestone, psCatchUpTargets, psCatchUpCovered, psCatchUpEvidenceMatches, suggestMilestone, PS_BASELINE_BATCH_LIMIT, type PsBaselineProposal, type PsRow, type PsStatus } from "@/lib/ps-planning";
import type { EventRec } from "@/lib/engine";
import { formatDate, formatHm, formatAvg } from "@/lib/format";
import { pageTitle } from "@/lib/page-title";
import { buttonClass } from "@/lib/button-style";
import { showToast } from "@/lib/toast";

export const Route = createFileRoute("/_app/planning-service")({
  validateSearch: (search:Record<string,unknown>)=>({unit:typeof search.unit==="string"&&search.unit.length<=40?search.unit:undefined,catat:search.catat===1||search.catat==="1"?1 as const:undefined}),
  head:({matches})=>pageTitle(matches,"Planning Service"),
  loader:{staleReloadMode:"blocking",handler:async({context})=>context.app.active?getPsWorkspace({data:{site:context.app.active.kode}}):{siteCode:null,available:false,catchUpAvailable:false,records:[],employees:[]}},
  component:PlanningPage,
});
type Workspace=Awaited<ReturnType<typeof getPsWorkspace>>;
type Mode="baseline"|"schedule"|"actual"|"review"|"history"|"correct";
type Filter="all"|"baseline"|"hm"|"due"|"overdue"|"pending"|"upcoming"|"scheduled";
const statusTone=PS_BADGE_TONE;
const priorities:Record<PsStatus,number>={pending:0,overdue:1,due:2,hm:3,upcoming:4,baseline:5};
const number=(v:number)=>v.toLocaleString("id-ID");
const hmText=(v:number|null)=>v==null?"—":formatHm(v)+" HM";
const dateText=(v:string|null)=>v?formatDate(v):"—";
const psText=(milestone:number)=>milestone===0?"Awal unit":"PS "+psIntervalAt(milestone);
const avgText=(r:PsRow)=>r.avg==null?PS_AVG_SOURCE_LABEL.unavailable:formatAvg(r.avg)+" HM/hari · "+PS_AVG_SOURCE_LABEL[r.avgSource];
function PlanningPage(){const site=useSiteKode();const workspace=Route.useLoaderData() as Workspace;return workspace.available?<PlanningWorkspace key={site}/>:<div className="space-y-2"><PageHeader icon={CalendarClock} title="Planning Service"/><EmptyState compact message="Planning Service belum tersedia di database aktif."/></div>;}
function PlanningWorkspace(){
  const {records,employees,catchUpAvailable}=Route.useLoaderData() as Workspace;
  const data=useSnapshot(),site=useSiteKode(),admin=useIsAdmin(),router=useRouter(),search=Route.useSearch();
  const rows=useMemo(()=>buildPsRows(data.units,data.categories,data.events,records,data.today),[data.units,data.categories,data.events,records,data.today]);
  const [query,setQuery]=useState(search.unit??"");
  const [sections,setSections]=useState<string[]>([]);
  const [filter,setFilter]=useState<Filter>("all");
  const [page,setPage]=useState(1),[perPage,setPerPage]=useState(12);
  const [modal,setModal]=useState<{cn:string;mode:Mode}|null>(null);
  const [bulkOpen,setBulkOpen]=useState(false);
  const scoped=rows.filter(r=>matchesSections(sectionOf(r.unit),sections));
  const hasStatus=(r:PsRow,what:Filter)=>what==="all"|| (what==="scheduled"?Boolean(r.plan?.plannedDate)&&r.plan?.state!=="pending":what==="overdue"?r.remaining!=null&&r.remaining<0:what==="due"?r.remaining===0:r.status===what);
  const count=(what:Filter)=>scoped.filter(r=>hasStatus(r,what)).length;
  const filtered=scoped.filter(r=>{
    if(!hasStatus(r,filter))return false;
    const q=query.trim().toLocaleLowerCase("id");return !q||[r.unit.cn,r.unit.model,r.unit.section,r.unit.kategori,r.plan?.assignedName].join(" ").toLocaleLowerCase("id").includes(q);
  }).sort((a,b)=>priorities[a.status]-priorities[b.status]||(a.remaining??Infinity)-(b.remaining??Infinity)||(Number(Boolean(b.candidate))-Number(Boolean(a.candidate)))||(Number(b.hm!=null)-Number(a.hm!=null))||a.unit.cn.localeCompare(b.unit.cn));
  const pages=Math.max(1,Math.ceil(filtered.length/perPage)),currentPage=Math.min(page,pages);
  const visible=filtered.slice((currentPage-1)*perPage,currentPage*perPage);
  // Keep the existing global priority and pagination; separate the two card shapes
  // within a page so a long schedule never staggers the baseline grid.
  const withBaseline=visible.filter(r=>r.last!=null),withoutBaseline=visible.filter(r=>r.last==null);
  const bulkRows=filtered.filter(r=>r.baselineProposal!=null);
  const current=modal?rows.find(r=>r.unit.cn===modal.cn):null;
  const choose=(cn:string,mode:Mode)=>setModal({cn,mode});
  const setStatus=(next:Filter)=>{setFilter(next);setPage(1);};
  const toggle=(next:Filter)=>setStatus(filter===next?"all":next);
  return <div className="min-w-0 space-y-2">
    <PageHeader icon={CalendarClock} title="Planning Service" description="Angka PS menunjukkan jenis servis, bukan tambahan HM. Target nominal selalu +250 HM; jenis mengikuti kelipatan terbesar 2.000/1.000/500/250. Contoh: PS 250 @12.750 → PS 1000 @13.000 HM. Status berdasarkan HM aktual."
      actions={<Link to="/kebutuhan-part" className={buttonClass("secondary")}>Kebutuhan part <ChevronRight className="size-3.5" aria-hidden="true"/></Link>}/>
    <BentoGrid role="group" aria-label="Ringkasan Planning Service">
      <KpiCard icon={CalendarDays} tone="neutral" label="Acuan belum diisi" value={number(count("baseline"))} unit="unit" pressed={filter==="baseline"} onClick={()=>toggle("baseline")}/>
      <KpiCard icon={AlertTriangle} tone="danger" label="Lewat HM | Kini" value={number(count("overdue"))} unit="unit" pressed={filter==="overdue"} onClick={()=>toggle("overdue")}/>
      <KpiCard icon={Gauge} tone="hm" label="Cek HM" value={number(count("hm"))} unit="unit" pressed={filter==="hm"} onClick={()=>toggle("hm")}/>
      <KpiCard icon={ClipboardCheck} tone="prepare" label="Perlu verifikasi" value={number(count("pending"))} unit="unit" pressed={filter==="pending"} onClick={()=>toggle("pending")}/>
    </BentoGrid>
    <section className="min-w-0 rounded-2xl border border-line bg-card p-2.5">
      <div className="grid min-w-0 grid-cols-2 items-end gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_minmax(0,14rem)]">
        <div className="min-w-0 col-span-2 lg:col-span-1"><Field label="Cari unit"><div className="relative min-w-0"><Search className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted"/><Input aria-label="Cari unit Planning Service" className="pl-8" placeholder="Unit, model, Section…" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></div></Field></div>
        <SectionMultiPicker value={sections} options={sectionOptions(rows.map(r=>r.unit))} onChange={v=>{setSections(v);setPage(1);}}/>
        <Picker label="Status" value={filter} options={[{value:"all",label:"Semua status"},...Object.entries(PS_STATUS_LABEL).map(([value,label])=>({value,label})),{value:"scheduled",label:"Sudah dijadwalkan"}]} onChange={v=>setStatus(v as Filter)}/>
      </div>
    </section>
    <section aria-label="Daftar jadwal PS" className="min-w-0 space-y-2">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-1 px-0.5"><div className="flex min-w-0 flex-wrap items-baseline gap-2"><h2 className="text-sm font-semibold text-ink">Jadwal per unit</h2><span className="text-xs text-muted">{number(filtered.length)} unit</span></div>
        {admin&&bulkRows.length>0?<Button variant="secondary" onClick={()=>setBulkOpen(true)}><ClipboardCheck className="size-4" aria-hidden="true"/>Konfirmasi acuan ({number(bulkRows.length)})</Button>:null}
      </div>
      {visible.length?<div className="space-y-2">
        {withBaseline.length>0&&<section aria-label="Unit dengan acuan PS" className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2 px-0.5"><h3 className="text-xs font-semibold text-ink">Jadwal PS</h3><span className="text-xs text-muted">{number(withBaseline.length)} unit</span></div>
          <div className="grid min-w-0 grid-cols-1 gap-1.5">
            {withBaseline.map(r=><PsCard key={r.unit.cn} row={r} admin={admin} catat={Boolean(search.catat)} onAction={mode=>choose(r.unit.cn,mode)}/>)}
          </div>
        </section>}
        {withoutBaseline.length>0&&<section aria-label="Unit tanpa acuan PS" className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2 px-0.5"><h3 className="text-xs font-semibold text-ink">Acuan belum diisi</h3><span className="text-xs text-muted">{number(withoutBaseline.length)} unit</span></div>
          <div className="compact-record-grid compact-record-grid--wide ps-baseline-grid gap-2">
            {withoutBaseline.map(r=><PsCard key={r.unit.cn} row={r} admin={admin} catat={Boolean(search.catat)} onAction={mode=>choose(r.unit.cn,mode)}/>)}
          </div>
        </section>}
      </div>:<div className="rounded-xl border border-line bg-card p-2"><EmptyState compact message="Tidak ada unit sesuai filter."/></div>}
      {visible.length>0?<div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-card p-2"><span className="hidden text-xs text-muted sm:block">{number((currentPage-1)*perPage+1)}–{number(Math.min(filtered.length,currentPage*perPage))} dari {number(filtered.length)} unit</span><PageControls noun="Unit" sizes={[12,24,48]} page={currentPage} pageCount={pages} perPage={perPage} onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}}/></div>:null}
    </section>
    {bulkOpen&&admin?<BulkBaselineDialog rows={bulkRows} site={site} onClose={()=>setBulkOpen(false)} onDone={async()=>{setBulkOpen(false);return syncAfterMutation(router);}}/>:null}
    {current&&modal?<PsDialog key={current.unit.cn+modal.mode} row={current} mode={modal.mode} site={site} today={data.today} admin={admin} catchUpAvailable={catchUpAvailable} employees={employees} events={data.events.filter(e=>e.cn===current.unit.cn)} onMode={mode=>choose(current.unit.cn,mode)} onClose={()=>setModal(null)} onDone={async()=>{setModal(null);return syncAfterMutation(router);}}/>:null}
  </div>;
}
/** Confirm only explicit proposals in the current search/Section scope. */
export function BulkBaselineDialog({rows,site,onClose,onDone,save=savePsBaselines}:{rows:PsRow[];site:string;onClose:()=>void;onDone:()=>Promise<boolean|void>;save?:typeof savePsBaselines}){
  const options=rows.flatMap(r=>r.baselineProposal?[{unit:r.unit,proposal:r.baselineProposal}]:[]).slice(0,PS_BASELINE_BATCH_LIMIT);
  const [selected,setSelected]=useState<Set<string>>(()=>new Set());
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const chosen=options.filter(r=>selected.has(r.unit.cn));
  const all=options.length>0&&chosen.length===options.length;
  function toggle(cn:string){setSelected(old=>{const next=new Set(old);if(next.has(cn))next.delete(cn);else next.add(cn);return next;});setError("");}
  async function submit(){
    if(busy||!chosen.length)return;setBusy(true);setError("");
    try{const proposals:PsBaselineProposal[]=chosen.map(r=>r.proposal);
      const result=await save({data:{site,proposals}});
      if(!result.ok){setError(result.message);return;}
      if(await onDone()!==false) showToast(`${result.confirmed} acuan PS dikonfirmasi.`);
    }catch(e){setError(adminErrorMessage(e));}finally{setBusy(false);}
  }
  return <Modal open title="Konfirmasi acuan PS" description={`${number(rows.length)} unit dengan usulan dari riwayat PS`} onClose={onClose} size="lg" dismissible={!busy}>
    <div className="min-w-0 space-y-2">
      <p className="text-xs text-muted">Pilih unit yang PS terakhirnya benar-benar selesai. Target nominal dan HM aktual berbeda.</p>
      {rows.length>PS_BASELINE_BATCH_LIMIT?<p className="text-xs text-muted">Maksimal {PS_BASELINE_BATCH_LIMIT} unit per konfirmasi.</p>:null}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
        <label className="flex min-w-0 items-center gap-2 text-sm font-medium"><input type="checkbox" className="size-4 shrink-0 accent-steel" checked={all} disabled={busy||!options.length} onChange={()=>{setSelected(all?new Set():new Set(options.map(r=>r.unit.cn)));setError("");}}/>{options.length<rows.length?`Pilih ${options.length} unit`:"Pilih semua"}</label>
        <span className="text-xs font-medium tabular-nums text-muted">{chosen.length} unit dipilih</span>
      </div>
      {options.length?<div className="max-h-[min(52dvh,25rem)] min-w-0 space-y-1.5 overflow-y-auto overscroll-contain pr-1">
        {options.map(({unit,proposal:p})=><label key={unit.cn} className={`flex min-w-0 items-start gap-2 rounded-xl border px-2.5 py-1.5 ${selected.has(unit.cn)?"border-steel bg-soft":"border-line bg-card"}`}>
          <input type="checkbox" className="mt-1 size-4 shrink-0 accent-steel" aria-label={`Pilih ${unit.cn}`} checked={selected.has(unit.cn)} disabled={busy} onChange={()=>toggle(unit.cn)}/>
          <div className="min-w-0 flex-1"><div className="flex min-w-0 flex-wrap items-baseline justify-between gap-1"><span className="truncate font-mono text-sm font-bold text-steel" title={unit.cn}>{unit.cn}</span><span className="truncate text-xs text-muted">{sectionOf(unit)}</span></div>
            <dl className="summary-facts-grid mt-1 gap-1.5"><Metric name="Target PS terakhir" value={psText(p.milestone)+" · "+hmText(p.milestone)}/><Metric name="HM aktual" value={hmText(p.actualHm)}/><Metric name="Tanggal aktual" value={dateText(p.actualDate)}/></dl>
          </div>
        </label>)}
      </div>:<EmptyState compact message="Tidak ada usulan yang masih sesuai. Muat ulang daftar."/>}
      {error?<p role="alert" className="rounded-lg border border-danger/30 bg-danger-bg p-2 text-sm text-danger">{error}</p>:null}
      <DialogFooter><Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Batal</Button><Button type="button" variant="primary" disabled={!chosen.length} loading={busy} onClick={()=>void submit()}>Konfirmasi {chosen.length} acuan</Button></DialogFooter>
    </div>
  </Modal>;
}
function Metric({name,value,wide=false,full=false}:{name:string;value:React.ReactNode;wide?:boolean;full?:boolean}){return <div className={wide?"min-w-0 col-span-2":"min-w-0"}><dt className="text-[11px] text-muted break-words">{name}</dt><dd className={`min-w-0 break-words text-[13px] font-semibold tabular-nums text-ink ${full?"":"line-clamp-2"}`} title={typeof value==="string"?value:undefined}>{value}</dd></div>;}
function PsCard({row:r,admin,catat,onAction}:{row:PsRow;admin:boolean;catat:boolean;onAction:(mode:Mode)=>void}){
  const baseline=!r.last, pending=r.plan?.state==="pending";
  const remaining=r.remaining==null?"—":r.remaining<0?`Lewat ${hmText(-r.remaining)}`:hmText(r.remaining);
  return <article aria-label={"Planning "+r.unit.cn} className={`min-w-0 rounded-xl border border-line bg-card p-2.5 ${baseline?"":"grid gap-2 xl:grid-cols-[minmax(9rem,.85fr)_minmax(0,4fr)_auto] xl:items-center"}`}>
    <div className={`flex min-w-0 items-start justify-between gap-2 ${baseline?"":"xl:col-start-1 xl:row-start-1 xl:flex-col xl:gap-1"}`}>
      <div className="min-w-0 max-w-full"><Link to="/unit/$cn" params={{cn:r.unit.cn}} className="block truncate font-mono text-sm font-bold text-steel hover:underline" title={r.unit.cn}>{r.unit.cn}</Link><p title={sectionOf(r.unit)+" · "+r.unit.model} className="truncate text-[11px] text-muted">{sectionOf(r.unit)} · {r.unit.model||r.unit.kategori}</p>{r.last?<p className="mt-0.5 text-[11px] leading-snug tabular-nums text-muted" title="PS terakhir terverifikasi atau acuan">PS terakhir | {psText(psActualMilestone(r.last))} · {dateText(r.last.actualDate)}</p>:null}</div>
      <div className="flex min-w-0 shrink-0 flex-col items-end gap-0.5"><Badge tone={statusTone[r.status]}>{PS_STATUS_LABEL[r.status]}</Badge>{pending&&r.remaining!=null&&r.remaining<0?<Badge tone="overdue">Lewat HM</Badge>:null}</div>
    </div>
    <dl className={`grid min-w-0 grid-cols-2 gap-x-2 gap-y-1.5 ${baseline?"":pending?"xl:col-start-2 xl:row-start-1 xl:grid-cols-4":"xl:col-start-2 xl:row-start-1 xl:grid-cols-3 2xl:grid-cols-6"}`}>
      <Metric name="HM aktual" value={<>{r.hm==null?"Belum ada HM":hmText(r.hm)}<span className="block text-[11px] font-normal text-muted">{r.hmDate?dateText(r.hmDate):"Tanggal HM belum ada"}</span></>}/>
      {baseline?<><Metric name="Usulan acuan PS" value={r.baselineProposal?psText(r.baselineProposal.milestone)+" · "+hmText(r.baselineProposal.milestone):r.baselineHistoryState!=="proposal"?PS_BASELINE_HISTORY_LABEL[r.baselineHistoryState]:"—"}/><Metric name="HM/hari | Acuan" value={avgText(r)} wide/></>:<>
      <Metric name="Target PS berikutnya" value={r.next!=null?`${psText(r.next)} · ${hmText(r.next)}`:"—"}/>
      <Metric name="Sisa HM" value={<span className={r.remaining!=null&&r.remaining<0?"text-danger":undefined}>{remaining}</span>}/>
      <Metric name="Estimasi service" full value={<>{r.estimate?dateText(r.estimate):r.remaining!=null&&r.remaining<=0?"Sudah jatuh tempo":r.avg==null?"HM/hari belum ada":"—"}<span className="block text-[11px] font-normal text-muted">{avgText(r)}</span></>}/>
      <Metric name="Jadwal planner" value={r.plan?.plannedDate?dateText(r.plan.plannedDate):"Belum dijadwalkan"}/><Metric name="Mekanik | Rencana" value={r.plan?.assignedName||"Belum ditentukan"}/></>}
      {pending?<>{r.plan!.actualTargetHm!=null?<Metric name="PS aktual diajukan" value={psText(r.plan!.actualTargetHm)+" · "+hmText(r.plan!.actualTargetHm)}/>:null}<Metric name="HM realisasi" value={hmText(r.plan!.actualHm)}/><Metric name="Tanggal realisasi" value={dateText(r.plan!.actualDate)}/></>:null}
    </dl>
    {r.plan?.returnReason?<p className="truncate text-xs text-danger xl:col-start-2 xl:row-start-2" title={r.plan.returnReason}>Dikembalikan: {r.plan.returnReason}</p>:null}
    <div className={`flex min-w-0 flex-wrap items-center gap-1 border-t border-line pt-1.5 ${baseline?"":"xl:col-start-3 xl:row-start-1 xl:border-l xl:border-t-0 xl:pl-2 xl:pt-0"}`}>
      {admin?(baseline?<Button variant="primary" onClick={()=>onAction("baseline")}>{r.baselineProposal?"Konfirmasi acuan":"Isi acuan"}</Button>:pending?<Button variant="primary" onClick={()=>onAction("review")}>Verifikasi</Button>:r.next!=null?<>
        <Button variant={catat?"secondary":"primary"} onClick={()=>onAction("schedule")}>Atur jadwal</Button>
        <Button variant={catat?"primary":"secondary"} onClick={()=>onAction("actual")}>Catat PS</Button>
      </>:null):null}
      <Button variant="secondary" onClick={()=>onAction("history")} className="ml-auto"><History className="size-3.5" aria-hidden="true"/> Riwayat</Button>
    </div>
  </article>;
}
const textArea="min-h-16 w-full min-w-0 resize-y rounded-lg border border-field bg-card px-2.5 py-1.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-steel";
function PsDialog({row:r,mode,site,today,admin,catchUpAvailable,employees,events,onMode,onClose,onDone}:{row:PsRow;mode:Mode;site:string;today:string;admin:boolean;catchUpAvailable:boolean;employees:Workspace["employees"];events:EventRec[];onMode:(m:Mode)=>void;onClose:()=>void;onDone:()=>Promise<boolean|void>}){
  const old=r.history.find(x=>x.kind==="baseline");
  const proposal=mode==="baseline"?old:null;
  const suggested=mode==="baseline"&&!old?r.baselineProposal:null;
  const [target,setTarget]=useState(proposal?String(proposal.milestone):suggested?String(suggested.milestone):"");
  const [actualDate,setActualDate]=useState(proposal?.actualDate??suggested?.actualDate??today);
  const [actualHm,setActualHm]=useState(proposal?.actualHm!=null?String(proposal.actualHm):suggested?String(suggested.actualHm):"");
  const [plannedDate,setPlannedDate]=useState(r.plan?.plannedDate??"");
  const [employee,setEmployee]=useState(mode==="schedule"?String(r.plan?.assignedEmployeeId??""):String(proposal?.actualEmployeeId??""));
  const [source,setSource]=useState(suggested?String(suggested.sourceEventId):"");
  const [note,setNote]=useState(proposal?.note??(mode==="actual"?r.plan?.note??"":""));
  const [catchUpTarget,setCatchUpTarget]=useState("");
  const [catchUpReason,setCatchUpReason]=useState("");
  const [reason,setReason]=useState(""),[returning,setReturning]=useState(false),[confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const planned=r.plan;
  const title={baseline:"Konfirmasi acuan PS",schedule:"Atur jadwal PS",actual:"Catat realisasi PS",review:"Verifikasi realisasi PS",history:"Riwayat PS",correct:"Koreksi PS terakhir"}[mode];
  const nominalInput=parseStrictInteger(target,{max:999999750});
  const actualInput=parseStrictInteger(actualHm,{max:999999999});
  const targetIssue=nominalInput.kind==="invalid"?"HM nominal harus bilangan bulat 0–999.999.750.":nominalInput.kind==="valid"&&nominalInput.value!==0&&psIntervalAt(nominalInput.value)==null?"HM nominal harus kelipatan 250.":null;
  const actualIssue=actualInput.kind==="invalid"?"HM aktual harus bilangan bulat 0–999.999.999.":null;
  const selectedHigher=mode==="actual"&&catchUpTarget?Number(catchUpTarget):null;
  const optionsHigher=mode==="actual"&&catchUpAvailable?psCatchUpTargets(r.next,actualInput.value):[];
  const covered=selectedHigher!=null&&r.next!=null?psCatchUpCovered(r.next,selectedHigher):[];
  const sourceChoices=(mode==="baseline"||mode==="actual"?events:[]).filter(e=>e.hm!=null&&e.tanggal<=today&&(mode==="baseline"?(psFromEvent(e)!=null):e.tanggal>=r.last!.actualDate!&&(e.jenis==="UPDATE HM"||psFromEvent(e)===r.interval||(catchUpAvailable&&psCatchUpTargets(r.next,e.hm).some(target=>psIntervalAt(target)===psFromEvent(e))))))
    .sort((a,b)=>b.tanggal.localeCompare(a.tanggal)||b.id-a.id).slice(0,60);
  const employeeOptions=[{value:"",label:"Belum ditentukan"},...employees.map(e=>({value:String(e.id),label:e.name,hint:e.nrp}))];
  const actualTarget=mode==="baseline"?nominalInput.value:r.next;
  const baselinePreview=mode==="baseline"&&!targetIssue?previewPsBaseline({nominal:nominalInput.value,actualHm:actualInput.value,actualDate,latestHm:r.hm,latestDate:r.hmDate,today,hmIssue:actualIssue??r.hmIssue,events}):null;
  const selectSource=(id:string)=>{
    setSource(id);const e=events.find(ev=>String(ev.id)===id);
    if(e&&e.hm!=null){setActualDate(e.tanggal);setActualHm(String(e.hm));if(selectedHigher!=null&&!psCatchUpTargets(r.next,e.hm).includes(selectedHigher))setCatchUpTarget("");if(mode==="baseline"){const ps=psFromEvent(e);if(ps){const target=suggestMilestone(e.hm,ps);setTarget(target==null?"":String(target));}}setConfirmed(false);}
  };
  async function submit(clearPlan=false){
    if(busy)return;setError("");
    if(mode==="baseline"||mode==="actual"){
      if(actualIssue||mode==="baseline"&&targetIssue){setError(actualIssue??targetIssue??"HM tidak valid.");return;}
      if(actualInput.kind!=="valid"||!actualDate||actualTarget==null){setError("Lengkapi tanggal, HM aktual, dan target PS.");return;}
    }
    if(mode==="schedule"){
      const issue=psScheduleIssue(planned?.state==="planned",clearPlan?null:plannedDate||null,clearPlan?null:employee?Number(employee):null,clearPlan);
      if(issue){setError(issue);return;}
    }
    if(mode==="actual"&&selectedHigher!=null){
      const evidence=events.find(e=>String(e.id)===source);
      if(!optionsHigher.includes(selectedHigher)||!confirmed||catchUpReason.trim().length<3){setError("Pilih target PS aktual, konfirmasi cakupan PS, dan isi alasan.");return;}
      if(!(actualInput.kind==="valid"&&psCatchUpEvidenceMatches(evidence,r.unit.cn,actualDate,actualInput.value,selectedHigher))){setError("Pilih catatan Catat dengan jenis PS aktual, HM, dan tanggal yang sesuai.");return;}
    }
    if(mode==="actual"&&selectedHigher==null&&source){
      const evidence=events.find(e=>String(e.id)===source);
      if(evidence&&psFromEvent(evidence)!=null&&psFromEvent(evidence)!==r.interval){setError("Jenis PS pada catatan pendukung berbeda dari target. Pilih target PS aktual yang sesuai.");return;}
    }
    if((mode==="baseline"||mode==="review"&&!returning||mode==="correct")&&!confirmed){setError("Centang konfirmasi terlebih dahulu.");return;}
    setBusy(true);try{
      const common={site,cn:r.unit.cn};
      let result;
      if(mode==="baseline"||mode==="actual"){
        const input={...common,milestone:actualTarget!,actualHm:actualInput.value!,actualDate,sourceEventId:source?Number(source):null,actualEmployeeId:employee?Number(employee):null,note};
        result=mode==="baseline"?await savePsBaseline({data:input}):await submitPsActual({data:{...input,actualTargetHm:selectedHigher,catchUpReason:selectedHigher!=null?catchUpReason:"",catchUpConfirmed:selectedHigher!=null&&confirmed}});
      }else if(mode==="schedule")result=await setPsSchedule({data:{...common,milestone:r.next!,plannedDate:clearPlan?null:plannedDate||null,employeeId:clearPlan?null:employee?Number(employee):null,clearPlan}});
      else if(mode==="review"&&planned)result=await reviewPsActual({data:{...common,id:planned.id,decision:returning?"return":"verify",reason,catchUpConfirmed:!returning&&confirmed}});
      else if(mode==="correct"&&r.history[0])result=await reopenLatestPs({data:{...common,id:r.history[0].id,reason}});
      if(!result?.ok){setError(result?.message??"Tidak bisa disimpan.");return;}
      if(await onDone()!==false) showToast(mode==="actual"?"Realisasi menunggu verifikasi.":mode==="review"&&!returning?"PS diverifikasi. Jadwal berikutnya diperbarui.":mode==="schedule"&&clearPlan?"Rencana PS dihapus.":"Planning Service tersimpan.");
    }catch(e){setError(adminErrorMessage(e));}finally{setBusy(false);}
  }
  return <Modal open title={title} description={r.unit.cn+" · "+sectionOf(r.unit)} onClose={onClose} size="lg" dismissible={!busy}>
    {mode==="history"?<div className="min-w-0 space-y-2">
      <dl className="grid grid-cols-2 gap-2 rounded-xl bg-soft p-2"><Metric name="HM/hari | Acuan" value={avgText(r)}/><Metric name="Tanggal HM" value={dateText(r.hmDate)}/><Metric name="Target PS berikutnya" value={r.next!=null?psText(r.next)+" · "+hmText(r.next):"—"}/><Metric name="Estimasi service" value={dateText(r.estimate)}/></dl>
      {r.hmIssue?<p className="text-xs font-semibold text-danger">{r.hmIssue}</p>:null}
      {r.history.length?<ul className="grid min-w-0 gap-2 sm:grid-cols-2">{r.history.map(h=><li key={h.id} className="min-w-0 rounded-xl border border-line p-2"><div className="flex min-w-0 flex-wrap justify-between gap-1"><strong className="text-sm">{psText(h.milestone)} · {hmText(h.milestone)}</strong><Badge tone={h.kind==="baseline"?"info":h.state==="verified"?"ok":h.state==="pending"?"prepare":"scheduled"}>{h.kind==="baseline"?"Acuan":h.state==="verified"?h.actualTargetHm!=null?"PS susulan":"Selesai":h.state==="pending"?"Perlu verifikasi":"Rencana"}</Badge></div><dl className="mt-1.5 grid grid-cols-2 gap-1.5"><Metric name="Jadwal" value={dateText(h.plannedDate)}/><Metric name="HM realisasi" value={hmText(h.actualHm)}/><Metric name="Tanggal realisasi" value={dateText(h.actualDate)}/><Metric name="Mekanik | Aktual" value={h.actualMechanicName||"—"}/>{h.actualTargetHm!=null?<><Metric name="PS aktual (nominal)" value={psText(h.actualTargetHm)+" · "+hmText(h.actualTargetHm)}/><Metric name="Target terlewat" value={psCatchUpCovered(h.milestone,h.actualTargetHm).map(v=>hmText(v)).join(", ")}/></>:null}</dl>{h.catchUpReason?<p className="mt-1 break-words text-xs text-muted">Alasan PS susulan: {h.catchUpReason}</p>:null}{h.note?<p className="mt-1 break-words text-xs text-muted">{h.note}</p>:null}{h.returnReason?<p className="mt-1 break-words text-xs text-danger">Dikembalikan: {h.returnReason}</p>:null}{h.verifiedByName?<p className="mt-1 break-words text-xs text-muted">Verifikasi: {h.verifiedByName}</p>:null}</li>)}</ul>:<EmptyState compact message="Belum ada acuan PS."/>}
      <DialogFooter>{admin&&r.history.length===1&&r.history[0].kind==="baseline"?<Button onClick={()=>onMode("baseline")}><Settings2 className="size-4"/> Ubah acuan</Button>:null}{admin&&r.history[0]?.state==="verified"?<Button onClick={()=>onMode("correct")}>Koreksi PS terakhir</Button>:null}<Button variant="primary" onClick={onClose}>Tutup</Button></DialogFooter>
    </div>:<form className="min-w-0 space-y-2" onSubmit={e=>{e.preventDefault();if(mode!=="schedule")void submit();}}>
      {mode==="correct"?<>
        <div className="rounded-xl border border-line bg-soft/50 p-2"><p className="font-semibold text-sm">{psText(psActualMilestone(r.history[0]))} · {hmText(psActualMilestone(r.history[0]))}</p><p className="text-xs text-muted">Konfirmasi PS dibatalkan. Catatan HM dan part tetap tersimpan.</p></div>
        <Field label="Alasan koreksi"><textarea required className={textArea} value={reason} onChange={e=>setReason(e.target.value)} maxLength={500}/></Field><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-steel"/> Batalkan verifikasi terakhir dan hitung ulang jadwal.</label>
      </>:mode==="schedule"?<>
        <div className="rounded-xl border border-line bg-soft/50 p-2"><dl className="grid grid-cols-2 gap-2"><Metric name="Target PS" value={psText(r.next!)+" · "+hmText(r.next)}/><Metric name="Estimasi" value={dateText(r.estimate)}/><Metric name="HM/hari | Acuan" value={avgText(r)} wide/></dl></div>
        <FormGrid><div className="relative min-w-0"><DatePicker label="Tanggal rencana (opsional)" value={plannedDate} onChange={setPlannedDate}/>{plannedDate?<button type="button" aria-label="Kosongkan tanggal rencana" className="absolute right-0 top-0 text-xs font-semibold text-steel" onClick={()=>setPlannedDate("")}>Kosongkan</button>:null}</div><Picker label="Mekanik rencana (opsional)" value={employee} options={employeeOptions} onChange={setEmployee}/></FormGrid>
        <p className="text-xs text-muted">Isi tanggal atau mekanik untuk menyimpan rencana. {planned?.state==="planned"?"Gunakan Hapus rencana untuk mengosongkan keduanya.":"Keduanya tidak perlu diisi sekaligus."}</p>
      </>:mode==="review"&&planned?<>
        <dl className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-soft/50 p-2.5"><Metric name="Target PS" value={psText(planned.milestone)+" · "+hmText(planned.milestone)}/><Metric name="HM realisasi" value={hmText(planned.actualHm)}/><Metric name="Tanggal realisasi" value={dateText(planned.actualDate)}/><Metric name="Mekanik | Aktual" value={planned.actualMechanicName||"Belum dicatat"}/></dl>
        {planned.actualTargetHm!=null?<div className="rounded-xl border border-line bg-soft/50 p-2"><dl className="grid grid-cols-2 gap-2"><Metric name="PS aktual (nominal)" value={psText(planned.actualTargetHm)+" · "+hmText(planned.actualTargetHm)}/><Metric name="Target terlewat" value={psCatchUpCovered(planned.milestone,planned.actualTargetHm).map(v=>hmText(v)).join(", ")}/></dl><p className="mt-1 break-words text-xs text-muted">{planned.catchUpReason}</p></div>:null}
        {planned.note?<p className="break-words text-xs text-muted">{planned.note}</p>:null}
        {returning?<Field label="Alasan pengembalian"><textarea className={textArea} value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} required/></Field>:<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-steel"/> {planned.actualTargetHm!=null?"PS lebih tinggi telah selesai dan mencakup seluruh PS terlewat. HM aktual benar.":"Service PS telah selesai dan HM aktual benar."}</label>}
      </>:<>
        {mode==="baseline"?<p className="text-xs text-muted">Isi HM nominal PS yang benar-benar selesai, lalu tanggal dan HM meter saat PS. Acuan baru berlaku setelah dikonfirmasi.</p>:<div><p className="text-sm font-semibold text-ink">{psText(r.next!)} · Target {hmText(r.next)}</p>{r.plan?.returnReason?<p className="break-words text-xs text-danger">Dikembalikan: {r.plan.returnReason}</p>:null}</div>}
        {sourceChoices.length>0?<Picker label="Catatan pendukung (opsional)" value={source} placeholder="Pilih dari Catat" options={[{value:"",label:"Input aktual sendiri"},...sourceChoices.map(e=>({value:String(e.id),label:dateText(e.tanggal)+" · "+hmText(e.hm),hint:e.problem||"Catatan HM"}))]} onChange={selectSource}/>:null}
        {mode==="baseline"?<Field label="HM nominal PS terakhir *" error={targetIssue} helper="Target PS, bukan angka HM meter saat servis."><Input inputMode="numeric" value={target} onChange={e=>{setTarget(e.target.value);setConfirmed(false);setError("");}} placeholder="Contoh 10000"/></Field>:null}
        <FormGrid className="grid-cols-2"><DatePicker label="Tanggal realisasi *" value={actualDate} max={today} onChange={v=>{setActualDate(v);setSource("");setConfirmed(false);}}/><Field label={mode==="baseline"?"HM aktual saat PS *":"HM aktual *"} error={actualIssue}><Input inputMode="numeric" value={actualHm} onChange={e=>{setActualHm(e.target.value);setSource("");setCatchUpTarget("");setConfirmed(false);setError("");}} placeholder="Angka HM"/></Field></FormGrid>
        {baselinePreview?<section className="min-w-0 rounded-xl border border-line bg-soft/50 p-2" aria-label="Pratinjau acuan PS" aria-live="polite">
          <p className="mb-1.5 text-xs font-semibold text-ink">Pratinjau sebelum konfirmasi</p>
          <dl className="grid min-w-0 grid-cols-2 gap-x-2 gap-y-1.5">
            <Metric name="PS terakhir (nominal)" value={psText(baselinePreview.last)+" · "+hmText(baselinePreview.last)}/>
            <Metric name="PS berikutnya (nominal)" value={baselinePreview.next!=null?psText(baselinePreview.next)+" · "+hmText(baselinePreview.next):"—"}/>
            <Metric name={baselinePreview.basis==="draft"?"HM meter saat PS":"HM terakhir tercatat"} value={baselinePreview.basisHm!=null?hmText(baselinePreview.basisHm)+" · "+dateText(baselinePreview.basisDate):"—"}/>
            <Metric name="Sisa HM | Pratinjau" value={baselinePreview.remaining==null?"—":baselinePreview.remaining<0?<span className="text-danger">Lewat {hmText(-baselinePreview.remaining)}</span>:baselinePreview.remaining===0?"Jatuh tempo":hmText(baselinePreview.remaining)}/>
          </dl>
          {baselinePreview.issue?<p className="mt-1.5 break-words text-xs text-danger">{baselinePreview.issue}</p>:null}
        </section>:null}
        {optionsHigher.length>0?<><Picker label="PS yang dikerjakan (nominal)" value={catchUpTarget||String(r.next)} options={[{value:String(r.next),label:psText(r.next!)+" · "+hmText(r.next)},...optionsHigher.map(v=>({value:String(v),label:psText(v)+" · "+hmText(v)}))]} onChange={v=>{setCatchUpTarget(v===String(r.next)?"":v);setConfirmed(false);}}/>
          {selectedHigher!=null?<div className="space-y-2 rounded-xl border border-line bg-soft/50 p-2"><p className="text-xs font-semibold text-ink">Target terlewat: {covered.map(v=>psText(v)+" · "+hmText(v)).join(", ")}</p><Field label="Alasan PS susulan *"><textarea className={textArea} value={catchUpReason} onChange={e=>{setCatchUpReason(e.target.value);setConfirmed(false);}} maxLength={500}/></Field><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-steel"/> PS lebih tinggi telah dikerjakan dan mencakup target terlewat.</label><p className="text-xs text-muted">Wajib memilih catatan PS aktual dari Catat.</p></div>:null}
        </>:null}
        <Picker label="Mekanik aktual (opsional)" value={employee} options={employeeOptions} onChange={setEmployee}/>
        <Field label="Catatan (opsional)"><textarea className={textArea} value={note} onChange={e=>setNote(e.target.value)} maxLength={1000} placeholder="Catatan pekerjaan"/></Field>
        {mode==="baseline"?<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-steel"/> Saya konfirmasi acuan PS tersebut benar.</label>:null}
      </>}
      {error?<p role="alert" className="rounded-lg border border-danger/30 bg-danger-bg p-2 text-sm text-danger">{error}</p>:null}
      <DialogFooter><Button type="button" disabled={busy} onClick={onClose}>Batal</Button>
        {mode==="review"&&!returning?<Button type="button" disabled={busy} onClick={()=>{setReturning(true);setError("");}}>Kembalikan</Button>:null}
        {mode==="schedule"&&planned?.state==="planned"?<Button type="button" variant="secondary" disabled={busy} onClick={()=>void submit(true)}>Hapus rencana</Button>:null}
        <Button type={mode==="schedule"?"button":"submit"} onClick={mode==="schedule"?()=>void submit():undefined} variant="primary" loading={busy}>{mode==="review"?returning?"Kembalikan":"Verifikasi selesai":mode==="actual"?"Ajukan verifikasi":mode==="correct"?"Konfirmasi koreksi":mode==="schedule"?"Simpan jadwal":"Simpan"}</Button>
      </DialogFooter>
    </form>}
  </Modal>;
}
