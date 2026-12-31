import { popupFactWide } from "@/lib/popup-facts";
import { DialogFooter } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { syncAfterMutation } from "@/lib/mutation-sync";
import { useCardPagination } from "@/lib/use-card-pagination";
import { PanelListControls } from "@/components/panel-list-controls";
import { useMemo, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { AlertTriangle, ChevronRight, History } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { SectionCard, Modal, FormGrid } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/date-picker";
import { PageControls } from "@/components/ui/page-controls";
import { buttonClass } from "@/lib/button-style";
import { formatDate, formatHm } from "@/lib/format";
import { adminErrorMessage, useIsAdmin, useSiteKode } from "@/lib/role";
import { savePica } from "@/lib/pica-api";
import { currentRepeats, repeatHistory, evidenceChanged, evidenceSignature, flattenEvidence, unknownWork, windowStart,
  type PicaCase, type RepeatOccurrence, type BreakdownEvidence } from "@/lib/repeat-breakdown";
import type { EventRec, UnitRec } from "@/lib/engine";

const stateLabel = {open:"PICA terbuka",done:"PICA selesai",cancelled:"PICA dibatalkan"} as const;
const countDays=(e:readonly BreakdownEvidence[])=>new Set(e.map(r=>r.date)).size;
const title=(label:string)=> <span className="flex min-w-0 items-center gap-2"><AlertTriangle className="size-4 shrink-0 text-s-urgent" aria-hidden="true"/>{label}</span>;
function CaseBadge({record}:{record:PicaCase|undefined}) {
  return <Badge tone={record?.state==="done"?"ok":record?.state==="cancelled"?"history":record?.state==="open"?"progress":"prepare"}>{record?stateLabel[record.state]:"Belum ada PICA"}</Badge>;
}
type Workspace={available:boolean;cases:PicaCase[]};

export function RepeatBreakdownDashboard({units,events,today,workspace}:{units:UnitRec[];events:EventRec[];today:string;workspace:Workspace}) {
  const [page,setPage]=useState(1);const {gridRef,perPage,setPerPage,sizes}=useCardPagination([6,12,24],setPage);
  const admin=useIsAdmin();
  const [openOnly,setOpenOnly]=useState(false);
  const [selected,setSelected]=useState<{cn:string;anchor:string}|null>(null);
  const unitMap=useMemo(()=>new Map(units.map(u=>[u.cn,u])),[units]);
  const repeats=useMemo(()=>currentRepeats(events,today).filter(r=>unitMap.has(r.cn)),[events,today,unitMap]);
  const scopedCases=workspace.cases.filter(c=>unitMap.has(c.cn));
  const openCases=scopedCases.filter(c=>c.state==="open");
  const unknown=unknownWork(events,today).filter(e=>unitMap.has(e.cn));
  const picaByUnit=new Map<string,number>();
  for(const c of openCases)picaByUnit.set(c.cn,(picaByUnit.get(c.cn)??0)+1);
  // Keep earlier open PICA visible even after the 30-day operational window expires.
  const rows=[...repeats.map(r=>({cn:r.cn,repeat:r})),...[...picaByUnit.keys()].filter(cn=>!repeats.some(r=>r.cn===cn)).map(cn=>({cn,repeat:null}))].filter(r=>!openOnly||picaByUnit.has(r.cn));
  const count=Math.max(1,Math.ceil(rows.length/perPage));const p=Math.min(page,count);
  // Server evidence is keyed by the anchor's rolling 30-day window, which
  // may differ from the dashboard's current 30-day count.
  const selection=useMemo(()=>selected?{
    anchor:selected.anchor,
    repeat:repeatHistory(events.filter(e=>e.cn===selected.cn),today).find(r=>r.anchor===selected.anchor),
    record:workspace.cases.find(c=>c.cn===selected.cn&&c.anchor===selected.anchor),
  }:null,[selected,events,today,workspace.cases]);
  return <SectionCard className="panel-list-card" title={title("Repeat Breakdown & PICA")} description={`Breakdown Unschedule · ${formatDate(windowStart(today))}–${formatDate(today)}`}
    actions={rows.length>sizes[0]?<PanelListControls pagination={<PageControls compact page={p} pageCount={count} perPage={perPage} onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}} sizes={sizes} noun="Unit"/>}/>:null}>
    <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
      <div className="min-w-0 rounded-lg border border-line bg-soft/40 px-2.5 py-1.5"><p className="text-xs text-muted">Breakdown berulang</p><p className="font-semibold text-ink tabular-nums">{repeats.length} <small>unit</small></p></div>
      <button type="button" disabled={!workspace.available} aria-pressed={openOnly} title="Tampilkan unit dengan PICA terbuka" onClick={()=>{setOpenOnly(v=>!v);setPage(1);}} className={`ui-interactive min-w-0 rounded-lg border px-2.5 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-steel ${openOnly?"border-steel bg-card":"border-line bg-soft/40"}`}>
        <span className="block text-xs text-muted">PICA terbuka</span><span aria-live="polite" className="font-semibold text-ink tabular-nums">{workspace.available?`${openCases.length} PICA`:"Tidak tersedia"}</span></button>
      <div className="col-span-2 min-w-0 rounded-lg border border-line bg-soft/40 px-2.5 py-1.5 sm:col-span-1"><p className="text-xs text-muted">Pekerjaan belum berkategori</p><p className="font-semibold text-ink tabular-nums">{unknown.length} <small>catatan</small></p></div>
    </div>
    {rows.length ? <div ref={gridRef} className="compact-record-grid compact-record-grid--three mt-2 gap-1.5">
      {rows.slice((p-1)*perPage,p*perPage).map(({cn,repeat})=>{
        const unit=unitMap.get(cn)!;const active=picaByUnit.get(cn)??0;
        const record=repeat?scopedCases.find(c=>c.cn===cn&&c.anchor===repeat.anchor):undefined;
        const activeRecord=openCases.filter(c=>c.cn===cn).sort((a,b)=>b.anchor.localeCompare(a.anchor))[0];
        const target=activeRecord??record;
        const anchor=target?.anchor??repeat?.anchor;
        const canOpen=workspace.available&&Boolean(anchor)&&(Boolean(target)||admin&&unit.status==="Aktif");
        return <div key={cn} className="min-w-0 rounded-xl border border-line bg-card px-2.5 py-2">
          <Link to="/unit/$cn" params={{cn}} hash="repeat-breakdown" aria-label={`Lihat repeat breakdown ${cn}`}
          className="ui-interactive flex min-w-0 items-center gap-2 rounded-lg hover:text-steel focus-visible:outline-2 focus-visible:outline-steel">
          <div className="min-w-0 flex-1"><p className="truncate font-mono text-[13px] font-semibold text-ink" title={cn}>{cn}</p>
            <p className="truncate text-xs text-muted" title={unit.section||"Section belum diisi"}>{unit.section||"Section belum diisi"}{unit.status!=="Aktif"?" · Nonaktif":""}</p>
            {repeat&&<><p className="text-xs text-muted tabular-nums">Breakdown terakhir | {formatDate(repeat.anchor)}</p>{repeat.repeatedComponents.length?<p className="truncate text-xs text-muted" title={repeat.repeatedComponents.join(", ")}>Part berulang | {repeat.repeatedComponents.join(", ")}</p>:null}</>}
          </div>
          <div className="min-w-0 shrink-0 text-right">
            {repeat?<p className="text-[13px] font-semibold text-s-urgent tabular-nums">{repeat.days.length} tanggal breakdown</p>:null}
            {active?<p className="text-xs font-medium text-steel">{active} PICA terbuka</p>:record?<p className="text-xs text-muted">{stateLabel[record.state]}</p>:null}
          </div><ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true"/>
          </Link>
          {canOpen&&anchor&&<button type="button" className={buttonClass(target?"secondary":"primary",{size:"sm"})+" mt-1.5 w-full justify-center"} onClick={()=>setSelected({cn,anchor})}>
            {target?"Buka PICA":"Buat PICA"}{target&&active>1?` · ${formatDate(anchor)}`:""}
          </button>}
        </div>;
      })}
    </div>:<div className="mt-2"><EmptyState compact message={openOnly?"Tidak ada PICA terbuka.":"Tidak ada breakdown berulang dalam 30 hari atau PICA terbuka."}/></div>}
    {unknown.length>0&&<details className="mt-2 min-w-0 rounded-lg border border-line px-2.5 py-1.5"><summary className="cursor-pointer text-xs font-medium text-ink">Lihat {unknown.length} catatan belum berkategori</summary>
      <div className="mt-1 max-h-48 space-y-1 overflow-y-auto">{unknown.map(e=><Link key={e.id} to="/master" search={{tab:"problem",q:e.problem??undefined}} className="ui-interactive flex min-w-0 items-center gap-1 rounded-md border-t border-line py-1 text-xs text-ink"><span className="min-w-0 flex-1 break-words">{e.cn} · {formatDate(e.tanggal)} · {e.problem||"Belum diisi"}</span><ChevronRight className="size-3 shrink-0 text-muted" aria-hidden="true"/></Link>)}</div>
    </details>}
    {!workspace.available&&<p className="mt-1 text-xs text-muted">PICA belum tersedia pada database aktif.</p>}
    {workspace.available&&<p className="mt-1 text-xs text-muted">PICA: akar masalah → tindakan → verifikasi.</p>}
    {selection&&selected&&unitMap.has(selected.cn)&&<PicaEditor key={selected.cn+"-"+selected.anchor} cn={selected.cn} selection={selection} close={()=>setSelected(null)} available={workspace.available} active={unitMap.get(selected.cn)?.status==="Aktif"}/>}
  </SectionCard>;
}

function EvidenceList({evidence}:{evidence:BreakdownEvidence[]}) {
  const dates=[...new Set(evidence.map(e=>e.date))].sort().reverse();
  return <div className="min-w-0 space-y-1.5">
    {dates.map(date=>{
      const entries=evidence.filter(e=>e.date===date);
      return <div key={date} className="min-w-0 rounded-lg border border-line px-2.5 py-1.5">
        <p className="text-xs font-semibold text-ink">{formatDate(date)} · {entries.length} catatan pekerjaan</p>
        {entries.map(e=><div key={e.id} className="mt-1 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-1 border-t border-line pt-1">
          <div className="min-w-0"><p className="break-words text-[13px] font-medium text-ink">{e.component||"Part tidak tercatat"}</p><p className="break-words text-xs text-muted">{e.work||"Jenis pekerjaan belum diisi"}</p></div>
          <span className="text-right text-xs tabular-nums text-muted">{e.hm==null?"HM kosong":formatHm(e.hm)+" HM"}</span>
        </div>)}
      </div>;
    })}
  </div>;
}

type DetailSelection={anchor:string;repeat:RepeatOccurrence|undefined;record:PicaCase|undefined};
type Draft={rootCause:string;action:string;pic:string;targetDate:string;verification:string;reason:string;refreshEvidence:boolean};
function PicaEditor({cn,selection,close,available,active}:{cn:string;selection:DetailSelection;close:()=>void;available:boolean;active:boolean}){
  const router=useRouter();const site=useSiteKode();const admin=useIsAdmin();
  const {anchor,repeat,record}=selection;const changed=record?evidenceChanged(record,repeat):false;
  const original:Draft={rootCause:record?.rootCause??"",action:record?.action??"",pic:record?.pic??"",targetDate:record?.targetDate??"",verification:record?.verification??"",reason:"",refreshEvidence:false};
  const [draft,setDraft]=useState<Draft>(original);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  const [discard,setDiscard]=useState(false);
  const [decision,setDecision]=useState<"done"|"cancelled"|"open"|null>(null);
  const dirty=JSON.stringify(draft)!==JSON.stringify(original);
  const editable=admin&&available&&(record?record.state==="open":active&&Boolean(repeat));
  const set=(key:keyof Draft,value:string|boolean)=>setDraft(d=>({...d,[key]:value}));
  const fresh=repeat?flattenEvidence(repeat):[];
  const evidence=record&&!draft.refreshEvidence?record.evidence:fresh;
  async function save(state:PicaCase["state"]){
    if(busy)return;
    setBusy(true);setError("");
    try {
      const result=await savePica({data:{site,cn,anchor,id:record?.id??null,revision:record?.revision??null,
        evidence:evidenceSignature(fresh),rootCause:draft.rootCause,action:draft.action,pic:draft.pic,targetDate:draft.targetDate||null,
        verification:draft.verification,state,reason:draft.reason,refreshEvidence:draft.refreshEvidence}});
      if(!result.ok){setError(result.message);return;}
      await syncAfterMutation(router,state==="done"?"PICA ditutup.":state==="cancelled"?"PICA dibatalkan.":"PICA tersimpan.");close();
    }catch(e){setError(adminErrorMessage(e));}finally{setBusy(false);}
  }
  return <Modal open title={record?`PICA #${record.id}`:"Detail breakdown berulang"} description={`${cn} · ${formatDate(windowStart(anchor))}–${formatDate(anchor)}`}
    onClose={close} size="lg" dirty={dirty} dismissible={!busy}>
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1"><p className="text-[13px] font-semibold text-ink">{countDays(evidence)} tanggal breakdown · {evidence.length} catatan pekerjaan</p>{available&&<CaseBadge record={record}/>}</div>
      {changed&&<div className="rounded-lg border border-line bg-soft p-2 text-xs text-ink">
        <p className="font-medium text-s-urgent">Bukti sumber berubah</p>
        {repeat&&editable?<label className="mt-1 flex items-center gap-2"><Checkbox checked={draft.refreshEvidence} onChange={e=>set("refreshEvidence",e.target.checked)} />Gunakan riwayat terbaru</label>:<p>Riwayat tersimpan tetap ditampilkan.</p>}
      </div>}
      <EvidenceList evidence={evidence}/>
      {record&&record.closedDate&&<p className="text-xs text-muted">{stateLabel[record.state]} · {formatDate(record.closedDate)}</p>}
      {record&&record.reason&&<p className="break-words text-xs text-muted">Alasan terakhir: {record.reason}</p>}
      {(editable||record)&&<div className="min-w-0 space-y-2 border-t border-line pt-2">
        <h3 className="text-[13px] font-semibold text-ink">Tindak lanjut PICA</h3>
        {editable?<><label className="block text-[13px] font-medium text-ink">Akar masalah<Textarea value={draft.rootCause} onChange={e=>set("rootCause",e.target.value)} maxLength={1500} placeholder="Isi setelah investigasi"/></label>
          <label className="block text-[13px] font-medium text-ink">Tindakan perbaikan<Textarea value={draft.action} onChange={e=>set("action",e.target.value)} maxLength={1500} placeholder="Tindakan yang disepakati"/></label>
          <FormGrid><label className="block text-[13px] font-medium text-ink">PIC<Input value={draft.pic} onChange={e=>set("pic",e.target.value)} maxLength={120} placeholder="Opsional"/></label>
            <DatePicker label="Target selesai" value={draft.targetDate} onChange={v=>set("targetDate",v)} clearable/>
          </FormGrid>
          <label className="block text-[13px] font-medium text-ink">Hasil verifikasi<Textarea value={draft.verification} onChange={e=>set("verification",e.target.value)} maxLength={1500} placeholder="Isi sebelum PICA selesai"/></label></>
          :<dl className="summary-facts-grid gap-1.5 text-xs">{[["Akar masalah",record?.rootCause],["Tindakan perbaikan",record?.action],["PIC",record?.pic],["Target selesai",record?.targetDate?formatDate(record.targetDate):""],["Hasil verifikasi",record?.verification]].map(([name,value])=><div key={name} className="fact-tile" data-popup-wide={popupFactWide(name ?? "") || undefined}><dt className="text-muted">{name}</dt><dd className="mt-0.5 whitespace-pre-wrap break-words font-medium text-ink">{value||"Belum diisi"}</dd></div>)}</dl>}
      </div>}
      {decision&&decision!=="done"&&<label className="block text-[13px] font-medium text-ink">{decision==="open"?"Alasan buka kembali":"Alasan pembatalan"}<Textarea value={draft.reason} onChange={e=>set("reason",e.target.value)} maxLength={500}/></label>}
      {decision==="done"&&<p className="text-xs font-medium text-ink">Konfirmasi hasil verifikasi dan tutup PICA ini.</p>}
      {discard&&<p className="text-xs font-medium text-ink">Buang perubahan yang belum disimpan?</p>}
      {error&&<p role="alert" className="break-words text-xs font-medium text-danger">{error}</p>}
      <DialogFooter>
        {discard?<><button type="button" className={buttonClass("secondary",{size:"sm"})} onClick={()=>setDiscard(false)}>Lanjutkan edit</button><button type="button" className={buttonClass("primary",{size:"sm"})} onClick={close}>Buang perubahan</button></>:decision?<><button type="button" className={buttonClass("secondary",{size:"sm"})} disabled={busy} onClick={()=>setDecision(null)}>Kembali</button><button type="button" className={buttonClass("primary",{size:"sm"})} disabled={busy} onClick={()=>void save(decision)}>Konfirmasi</button></>
          :<><button type="button" className={buttonClass("secondary",{size:"sm"})} disabled={busy} onClick={()=>dirty?setDiscard(true):close()}>Tutup</button>
            {editable&&record&&<><button type="button" className={buttonClass("secondary",{size:"sm"})} disabled={busy} onClick={()=>setDecision("cancelled")}>Batalkan PICA</button><button type="button" className={buttonClass("secondary",{size:"sm"})} disabled={busy} onClick={()=>setDecision("done")}>Tandai selesai</button></>}
            {editable&&<button type="button" className={buttonClass("primary",{size:"sm"})} disabled={busy} onClick={()=>void save("open")}>{busy?"Menyimpan…":record?"Simpan":"Buat PICA"}</button>}
            {admin&&available&&record&&record.state!=="open"&&<button type="button" className={buttonClass("primary",{size:"sm"})} onClick={()=>setDecision("open")}>Buka kembali</button>}</>}
      </DialogFooter>
    </div>
  </Modal>;
}
export function UnitRepeatBreakdown({unit,events,today,workspace}:{unit:UnitRec;events:EventRec[];today:string;workspace:Workspace}){
  const [selected,setSelected]=useState<string|null>(null);const [page,setPage]=useState(1);const {gridRef,perPage,setPerPage,sizes}=useCardPagination([5,10,20],setPage);
  const admin=useIsAdmin();
  const history=useMemo(()=>repeatHistory(events,today),[events,today]);
  const current=useMemo(()=>currentRepeats(events,today)[0],[events,today]);
  const cases=workspace.cases.filter(c=>c.cn===unit.cn);
  const unknown=unknownWork(events,today,true);
  const keys=[...new Set([...history.map(r=>r.anchor),...cases.map(c=>c.anchor)])].sort().reverse();
  const rows=keys.map(anchor=>({anchor,repeat:history.find(r=>r.anchor===anchor),record:cases.find(c=>c.anchor===anchor)}));
  const selection=rows.find(r=>r.anchor===selected);
  const count=Math.max(1,Math.ceil(rows.length/perPage));const p=Math.min(page,count);
  return <div id="repeat-breakdown" className="min-w-0 scroll-mt-24">
    <SectionCard className="panel-list-card" title={title("Repeat Breakdown & PICA")} description={workspace.available?`${cases.filter(c=>c.state==="open").length} PICA terbuka`:"PICA tidak tersedia"} actions={rows.length>sizes[0]?<PanelListControls pagination={<PageControls compact page={p} pageCount={count} perPage={perPage} onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}} sizes={sizes} noun="Riwayat"/>}/>:null}>
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
        <Badge tone={current?"danger":"ok"}>{current?current.days.length:0} tanggal breakdown · 30 hari terakhir</Badge>
        <span className="text-muted">{windowStart(today)&&formatDate(windowStart(today))}–{formatDate(today)}</span>
      </div>
      {rows.length?<div ref={gridRef} className="compact-record-grid compact-record-grid--five mt-2 gap-1.5">
        {rows.slice((p-1)*perPage,p*perPage).map(row=>{
          const e=row.record?.evidence??(row.repeat?flattenEvidence(row.repeat):[]);
          return <button type="button" key={row.anchor} onClick={()=>setSelected(row.anchor)} aria-label={`${row.record?"Buka PICA":admin&&workspace.available&&unit.status==="Aktif"?"Buat PICA":"Lihat repeat breakdown"} ${row.anchor}`} className="ui-interactive flex min-w-0 items-center gap-2 rounded-xl border border-line bg-card px-2.5 py-2 text-left hover:border-steel focus-visible:outline-2 focus-visible:outline-steel">
            <History className="size-4 shrink-0 text-steel" aria-hidden="true"/><div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-ink">{formatDate(row.anchor)} · {countDays(e)} tanggal breakdown</p>
              <p className="truncate text-xs text-muted" title={row.repeat?.repeatedComponents.join(", ")}>{row.repeat?.repeatedComponents.length?`Part berulang: ${row.repeat.repeatedComponents.join(", ")}`:`${e.length} catatan pekerjaan`}</p>
              {row.record&&evidenceChanged(row.record,row.repeat)&&<p className="text-xs font-medium text-s-urgent">Bukti sumber berubah</p>}
            </div><div className="min-w-0 shrink-0 text-right">{workspace.available&&<><CaseBadge record={row.record}/>{(row.record||admin&&unit.status==="Aktif")&&<span className="block text-xs font-semibold text-steel">{row.record?"Buka PICA":"Buat PICA"}</span>}</>}</div><ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true"/>
          </button>;
        })}
      </div>:<div className="mt-2"><EmptyState compact message="Belum ada breakdown berulang dalam riwayat unit."/></div>}
      {unknown.length>0&&<details className="mt-2 min-w-0 rounded-lg border border-line px-2.5 py-1.5"><summary className="cursor-pointer text-xs font-medium text-ink">{unknown.length} catatan belum berkategori</summary>
        <p className="mt-1 text-xs text-muted">Tidak dihitung sebagai breakdown. Tentukan kategori di Master Data.</p>
        <div className="mt-1 max-h-48 space-y-1 overflow-y-auto">{unknown.map(e=><p key={e.id} className="break-words border-t border-line pt-1 text-xs text-muted">{formatDate(e.tanggal)} · {e.problem||"Belum diisi"} · {e.komponen||(e.jenis==="UPDATE HM"?"Part tidak tercatat":"Part belum diisi")}</p>)}</div>
      </details>}
      {!workspace.available&&<p className="mt-1 text-xs text-muted">PICA belum tersedia pada database aktif.</p>}
    </SectionCard>
    {selection&&<PicaEditor key={selection.anchor} cn={unit.cn} selection={selection} close={()=>setSelected(null)} available={workspace.available} active={unit.status==="Aktif"}/>}
  </div>;
}
