import { popupFactWide } from "@/lib/popup-facts";
import { DialogFooter } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { syncAfterMutation } from "@/lib/mutation-sync";
import { useCardPagination } from "@/lib/use-card-pagination";
import { PanelListControls } from "@/components/panel-list-controls";
import { useMemo, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { ClipboardCheck, ChevronRight } from "lucide-react";
import { SectionCard, Modal, Picker } from "@/components/ui";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { EVALUATION_BADGE_TONE } from "@/lib/badge-semantics";
import { Textarea } from "@/components/ui/textarea";
import { PageControls } from "@/components/ui/page-controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { buttonClass } from "@/lib/button-style";
import { formatDate, formatHm, formatAvg } from "@/lib/format";
import { useIsAdmin, useSiteKode, adminErrorMessage } from "@/lib/role";
import { savePostService } from "@/lib/post-service-api";
import { buildLifetimeIntervals, evaluationRows, needsEvaluation, isScheduledEarly, lifetimeEvidence, lifetimeSignature, displayEvidence,
  type EvaluationRow, type EvaluationStatus, type LifetimeEvidence, type PostServiceReview, type ReviewOutcome } from "@/lib/post-service";
import type { ComponentRec, EventRec, UnitRec } from "@/lib/engine";
import { classifyWork } from "@/lib/repeat-breakdown";

const statusLabel:Record<EvaluationStatus,string>={new:"Belum dievaluasi",open:"Proses evaluasi",changed:"Bukti berubah",done:"Evaluasi selesai",cancelled:"Dibatalkan",invalid:"Data perlu dicek",scheduled:"Ganti terjadwal"};
const outcomeLabel:Record<ReviewOutcome,string>={planned:"Ganti terjadwal",failure:"Kerusakan dini",other:"Penyebab lain"};
const workLabel={breakdown:"Breakdown tercatat",scheduled:"Terjadwal",unknown:"Jenis belum pasti",ignored:"Jenis belum pasti"};
const ratio=(p:number)=>p>0&&p<0.05?"<0,1%":p<100&&p>=99.95?"<100%":formatAvg(p)+"%";
function Status({status}:{status:EvaluationStatus}){
  return <Badge tone={EVALUATION_BADGE_TONE[status]}>{statusLabel[status]}</Badge>;
}
function EvidenceDetails({evidence,stored}:{evidence:LifetimeEvidence;stored:boolean}){
  const lifetime=evidence.replaced.hm!-evidence.installed.hm!;
  const percent=lifetime/evidence.targetHm*100;
  return <div className="min-w-0 space-y-1.5">
    <div className="grid min-w-0 grid-cols-3 gap-1.5">
      {[[ "Umur aktual",formatHm(lifetime)+" HM"],[stored?"Target | Evaluasi":"Target | Master",formatHm(evidence.targetHm)+" HM"],["Dari target",ratio(percent)]].map(([label,value])=><div key={label} className="min-w-0 rounded-lg border border-line bg-soft/50 px-2 py-1.5"><p className="text-[11px] leading-tight text-muted">{label}</p><p className="mt-0.5 break-words text-[13px] font-semibold tabular-nums text-ink">{value}</p></div>)}
    </div>
    <div className="grid min-w-0 grid-cols-2 gap-1.5">
      {([[ "Pemasangan",evidence.installed],["Ganti kembali",evidence.replaced]] as const).map(([label,r])=><div key={label} className="min-w-0 rounded-lg border border-line px-2 py-1.5">
        <p className="text-xs text-muted">{label} · {formatDate(r.date)}</p><p className="text-[13px] font-semibold tabular-nums text-ink">{formatHm(r.hm)} HM</p><p className="break-words text-xs text-muted">{r.work||"Jenis belum diisi"}</p>
      </div>)}
    </div>
  </div>;
}
type Draft={outcome:string;cause:string;action:string;verification:string;reason:string;refreshEvidence:boolean};
function ReviewEditor({row,available,close,dashboard}:{row:EvaluationRow;available:boolean;close:()=>void;dashboard:boolean}){
  const router=useRouter(),site=useSiteKode(),admin=useIsAdmin();
  const record=row.review;const fresh=lifetimeEvidence(row.interval);
  const changed=Boolean(record&&lifetimeSignature(fresh)!==lifetimeSignature(record.evidence));
  const [draft,setDraft]=useState<Draft>({outcome:record?.outcome??"",cause:record?.cause??"",action:record?.action??"",verification:record?.verification??"",reason:"",refreshEvidence:false});
  const [decision,setDecision]=useState<PostServiceReview["state"]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[discard,setDiscard]=useState(false);
  const dirty=draft.outcome!==(record?.outcome??"")||draft.cause!==(record?.cause??"")||draft.action!==(record?.action??"")||draft.verification!==(record?.verification??"")||Boolean(draft.reason)||draft.refreshEvidence;
  const editable=admin&&available&&(record?record.state==="open":Boolean(fresh)&&row.status!=="scheduled");
  const evidence=record&&!draft.refreshEvidence?record.evidence:fresh;
  const set=(key:keyof Draft,value:string|boolean)=>setDraft(d=>({...d,[key]:value}));
  const outcome=(draft.outcome||null) as ReviewOutcome|null;
  async function save(state:PostServiceReview["state"]){
    if(busy)return;setBusy(true);setError("");
    try{
      const result=await savePostService({data:{site,cn:row.cn,replacementId:row.replacementId,id:record?.id??null,revision:record?.revision??null,evidence:lifetimeSignature(fresh),
        refreshEvidence:draft.refreshEvidence,outcome,cause:draft.cause,action:draft.action,verification:draft.verification,reason:draft.reason,state}});
      if(!result.ok){setError(result.message);return;}
      await syncAfterMutation(router,state==="done"?"Evaluasi selesai.":state==="cancelled"?"Evaluasi dibatalkan.":"Evaluasi tersimpan.");close();
    }catch(e){setError(adminErrorMessage(e));}finally{setBusy(false);}
  }
  return <Modal open title={record?`Evaluasi part #${record.id}`:row.status==="scheduled"?"Umur pakai part":"Evaluasi umur pakai"} description={`${row.cn} · ${evidence?.component??row.interval?.component??"Part"}`} onClose={close} size="lg" dirty={dirty} dismissible={!busy}>
    <div className="space-y-2">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
        <span className="text-xs font-medium text-muted">{evidence?workLabel[classifyWork({jenis:"GANTI KOMPONEN",problem:evidence.replaced.work,workCategory:evidence.replaced.workCategory})]:"Data umur belum valid"}</span>
        {available&&<Status status={row.status}/>}
      </div>
      {changed&&<div className="rounded-lg border border-line bg-soft p-2 text-xs">
        <p className="font-semibold text-s-urgent">Riwayat atau target HM berubah</p>
        {fresh&&editable?<label className="mt-1 flex items-center gap-2 text-ink"><Checkbox checked={draft.refreshEvidence} onChange={e=>set("refreshEvidence",e.target.checked)}/>Gunakan bukti terbaru</label>:<p className="mt-1 text-muted">{fresh?"Buka kembali untuk memperbarui bukti.":"Bukti tersimpan tidak lagi cocok dengan data saat ini."}</p>}
        {row.interval?.status==="target"&&<p className="mt-1 text-muted">Umur terbaru {formatHm(row.interval.lifetimeHm)} HM · target {formatHm(row.interval.targetHm)} HM</p>}
      </div>}
      {evidence?<EvidenceDetails evidence={evidence} stored={Boolean(record&&!draft.refreshEvidence)}/>:row.interval&&<div className="rounded-lg border border-line p-2 text-xs">
        <p className="font-semibold text-s-urgent">{row.interval.issue}</p>
        <p className="mt-1 text-muted">Pemasangan {formatDate(row.interval.installed.date)} · {row.interval.installed.hm!=null?formatHm(row.interval.installed.hm)+" HM":"HM kosong"}</p>
        <p className="text-muted">Ganti kembali {formatDate(row.interval.replaced.date)} · {row.interval.replaced.hm!=null?formatHm(row.interval.replaced.hm)+" HM":"HM kosong"}</p>
        <p className="mt-1">Periksa data di Catat atau Master.</p>
      </div>}
      {record?.closedDate&&<p className="text-xs text-muted">{statusLabel[record.state==="done"?"done":"cancelled"]} · {formatDate(record.closedDate)}</p>}
      {record?.reason&&<p className="break-words text-xs text-muted">Alasan terakhir: {record.reason}</p>}
      {(editable||record)&&<div className="min-w-0 space-y-2 border-t border-line pt-2">
        <h3 className="text-[13px] font-semibold text-ink">Tindak lanjut</h3>
        {editable?<><Picker label="Hasil evaluasi" value={draft.outcome} onChange={v=>set("outcome",v)} options={Object.entries(outcomeLabel).map(([value,label])=>({value,label}))} placeholder="Pilih hasil evaluasi"/>
          <label className="block text-[13px] font-medium text-ink">Penyebab<Textarea value={draft.cause} onChange={e=>set("cause",e.target.value)} maxLength={1500} placeholder="Isi berdasarkan pemeriksaan"/></label>
          <label className="block text-[13px] font-medium text-ink">Tindakan<Textarea value={draft.action} onChange={e=>set("action",e.target.value)} maxLength={1500} placeholder="Tindakan atau pertimbangan preventif"/></label>
          <label className="block text-[13px] font-medium text-ink">Hasil verifikasi<Textarea value={draft.verification} onChange={e=>set("verification",e.target.value)} maxLength={1500} placeholder="Isi sebelum selesai"/></label>
        </>:<dl className="summary-facts-grid gap-1.5 text-xs">{[["Hasil evaluasi",record?.outcome?outcomeLabel[record.outcome]:""],["Penyebab",record?.cause],["Tindakan",record?.action],["Hasil verifikasi",record?.verification]].map(([key,value])=><div key={key} className="fact-tile" data-popup-wide={popupFactWide(key ?? "") || undefined}><dt className="text-muted">{key}</dt><dd className="mt-0.5 whitespace-pre-wrap break-words font-medium text-ink">{value||"Belum diisi"}</dd></div>)}</dl>}
      </div>}
      {decision&&decision!=="done"&&<label className="block text-[13px] font-medium text-ink">{decision==="open"?"Alasan buka kembali":"Alasan pembatalan"}<Textarea value={draft.reason} onChange={e=>set("reason",e.target.value)} maxLength={500}/></label>}
      {decision==="done"&&<p className="text-xs font-medium text-ink">Konfirmasi hasil evaluasi dan verifikasi.</p>}
      {discard&&<p className="text-xs font-medium text-ink">Buang perubahan yang belum disimpan?</p>}
      {error&&<p role="alert" className="break-words text-xs font-medium text-danger">{error}</p>}
      <DialogFooter>
        {discard?<><button type="button" className={buttonClass("secondary",{size:"sm"})} onClick={()=>setDiscard(false)}>Lanjutkan edit</button><button type="button" className={buttonClass("primary",{size:"sm"})} onClick={close}>Buang perubahan</button></>:decision?<><button type="button" className={buttonClass("secondary",{size:"sm"})} disabled={busy} onClick={()=>setDecision(null)}>Kembali</button><button type="button" className={buttonClass("primary",{size:"sm"})} disabled={busy} onClick={()=>void save(decision)}>Konfirmasi</button></>
        :<>{dashboard&&!dirty&&!busy&&<Link to="/unit/$cn" params={{cn:row.cn}} hash="pasca-service" onClick={close} className={buttonClass("secondary",{size:"sm"})}>Detail unit</Link>}
          <button type="button" className={buttonClass("secondary",{size:"sm"})} disabled={busy} onClick={()=>dirty?setDiscard(true):close()}>Tutup</button>
          {editable&&record&&<><button type="button" className={buttonClass("secondary",{size:"sm"})} disabled={busy} onClick={()=>setDecision("cancelled")}>Batalkan evaluasi</button><button type="button" className={buttonClass("secondary",{size:"sm"})} disabled={busy} onClick={()=>setDecision("done")}>Tandai selesai</button></>}
          {editable&&<button type="button" className={buttonClass("primary",{size:"sm"})} disabled={busy} onClick={()=>void save("open")}>{busy?"Menyimpan…":record?"Simpan":"Buat evaluasi"}</button>}
          {admin&&available&&record&&record.state!=="open"&&<button type="button" className={buttonClass("primary",{size:"sm"})} onClick={()=>setDecision("open")}>Buka kembali</button>}</>}
      </DialogFooter>
    </div>
  </Modal>;
}
type Filter="pending"|"scheduled"|"done"|"invalid"|"cancelled"|"all";
const filters:Record<Filter,string>={pending:"Perlu evaluasi",scheduled:"Terjadwal <100%",done:"Evaluasi selesai",invalid:"Data perlu dicek",cancelled:"Dibatalkan",all:"Semua catatan"};
export function PostServicePanel({units,events,components,today,workspace,dashboard=false}:{units:UnitRec[];events:EventRec[];components:ComponentRec[];today:string;workspace:{available:boolean;reviews:PostServiceReview[]};dashboard?:boolean}){
  const [filter,setFilter]=useState<Filter>("pending"),[page,setPage]=useState(1),[selected,setSelected]=useState<number|null>(null);
  const {gridRef,perPage,setPerPage,sizes}=useCardPagination([4,8,12,24],setPage);
  const lookup=useMemo(()=>new Map(units.map(u=>[u.cn,u])),[units]);
  const intervals=useMemo(()=>buildLifetimeIntervals(events,components,today).filter(i=>lookup.has(i.cn)),[events,components,today,lookup]);
  const rows=useMemo(()=>evaluationRows(intervals,workspace.reviews.filter(r=>lookup.has(r.cn))),[intervals,workspace.reviews,lookup]);
  const counts={pending:rows.filter(needsEvaluation).length,scheduled:rows.filter(r=>isScheduledEarly(r.interval)).length,done:rows.filter(r=>r.status==="done").length,invalid:rows.filter(r=>r.status==="invalid").length,cancelled:rows.filter(r=>r.status==="cancelled").length,all:rows.length};
  const total=intervals.filter(i=>i.status==="early").length;
  const visible=rows.filter(r=>filter==="all"||filter==="pending"&&needsEvaluation(r)||filter==="scheduled"&&isScheduledEarly(r.interval)||filter!=="scheduled"&&r.status===filter);
  const count=Math.max(1,Math.ceil(visible.length/perPage)),p=Math.min(page,count);
  const selection=rows.find(r=>r.replacementId===selected);
  return <div id="pasca-service" className="min-w-0 scroll-mt-24">
    <SectionCard className="panel-list-card" title={<span className="flex min-w-0 items-center gap-2"><ClipboardCheck className="size-4 shrink-0 text-steel" aria-hidden="true"/>Kontrol Pasca-Service</span>}
      description="Seluruh riwayat · Target HM Master saat ini"
      actions={rows.length>0?<PanelListControls filter={
        <Select value={filter} onValueChange={v=>{setFilter(v as Filter);setPage(1);}}>
          <SelectTrigger aria-label="Filter evaluasi part" className="w-full"><SelectValue>{filters[filter]} ({counts[filter]})</SelectValue></SelectTrigger>
          <SelectContent>{Object.entries(filters).map(([key,label])=><SelectItem key={key} value={key}>{label} ({counts[key as Filter]})</SelectItem>)}</SelectContent>
        </Select>
      } pagination={visible.length>sizes[0]?<PageControls compact page={p} pageCount={count} perPage={perPage} onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}} sizes={sizes} noun="Catatan"/>:null}/>:null}>
      <div className="panel-metric-grid min-w-0 gap-1.5">
        {([["Ganti sebelum target",total+" catatan"],["Terjadwal <100%",counts.scheduled+" catatan"],["Perlu evaluasi",workspace.available?counts.pending+" catatan":"Tidak tersedia"],["Evaluasi selesai",workspace.available?counts.done+" catatan":"Tidak tersedia"]] as const).map(([label,value])=><div key={label} className="min-w-0 rounded-lg border border-line bg-soft/40 px-2.5 py-1.5"><p className="text-xs text-muted">{label}</p><p className="text-[13px] font-semibold tabular-nums text-ink">{value}</p></div>)}
      </div>
      <div className="mt-1.5 min-w-0 space-y-1.5">
      {!workspace.available&&<p className="text-xs text-muted">Penyimpanan evaluasi belum tersedia pada database aktif.</p>}
      {visible.length?<div ref={gridRef} className="compact-record-grid compact-record-grid--four gap-1.5">
        {visible.slice((p-1)*perPage,p*perPage).map(row=>{
          const unit=lookup.get(row.cn)!;const e=displayEvidence(row),interval=row.interval;
          const component=e?.component??interval?.component??"Part";
          const life=e&&e.installed.hm!=null&&e.replaced.hm!=null?e.replaced.hm-e.installed.hm:interval?.lifetimeHm;
          const target=e?.targetHm??interval?.targetHm;const percentage=life!=null&&target?life/target*100:null;
          const date=e?.replaced.date??interval?.replaced.date;
          const installedDate=e?.installed.date??interval?.installed.date;
          return <button type="button" key={row.replacementId} aria-label={`Evaluasi ${row.cn} ${component} ${row.replacementId}`} onClick={()=>setSelected(row.replacementId)}
            className="ui-interactive flex min-w-0 items-start gap-2 rounded-xl border border-line bg-card px-2.5 py-2 text-left hover:border-steel focus-visible:outline-2 focus-visible:outline-steel">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-ink" title={component}>{component}</p>
              {dashboard&&<p className="truncate font-mono text-xs font-medium text-ink" title={row.cn}>{row.cn}</p>}
              {dashboard?<p className="truncate text-xs text-muted" title={unit.section||"Section belum diisi"}>{unit.section||"Section belum diisi"}</p>:null}
              <p className="break-words text-[11px] tabular-nums text-muted">Pasang | {formatDate(installedDate)}</p>
              <p className="break-words text-[11px] tabular-nums text-muted">Ganti | {formatDate(date)}</p>
              {life!=null&&target!=null?<p className="text-xs tabular-nums text-muted" title={row.review?"Umur aktual dan target HM saat evaluasi":"Umur aktual dibanding target HM Master"}>{formatHm(life)} / {formatHm(target)} HM{row.status==="changed"?" · tersimpan":""}</p>:<p className="truncate text-xs text-muted" title={interval?.issue}>{interval?.issue||"Data tidak tersedia"}</p>}
              {e&&<p className="truncate text-xs text-muted" title={e.replaced.work}>{e.replaced.work||"Jenis belum diisi"} · {workLabel[classifyWork({jenis:"GANTI KOMPONEN",problem:e.replaced.work,workCategory:e.replaced.workCategory})]}</p>}
            </div>
            <div className="min-w-0 shrink-0 text-right">
              {percentage!=null&&<p className={`text-[13px] font-semibold tabular-nums ${row.status==="scheduled"?"text-muted":"text-s-urgent"}`}>{ratio(percentage)} <span className="text-[11px] font-normal text-muted">target</span></p>}
              {workspace.available&&<Status status={row.status}/>}
            </div><ChevronRight className="size-4 shrink-0 self-center text-muted" aria-hidden="true"/>
          </button>;
        })}
      </div>:<div><EmptyState compact message={filter==="pending"?"Tidak ada evaluasi tertunda.": "Tidak ada catatan pada filter ini."}/></div>}
      </div>
    </SectionCard>
    {selection&&<ReviewEditor key={selection.replacementId} row={selection} available={workspace.available} dashboard={dashboard} close={()=>setSelected(null)}/>}
  </div>;
}
