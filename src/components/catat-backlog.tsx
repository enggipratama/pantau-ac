import { syncAfterMutation } from "@/lib/mutation-sync";
import { useEffect,useState } from "react";
import { Link,useRouter } from "@tanstack/react-router";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Modal,Picker } from "@/components/ui";
import { DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/alert";
import { buttonClass } from "@/lib/button-style";
import { closeBacklogFromCatat,getReplacementBacklogCandidates } from "@/lib/backlog-api";
import type { BacklogCandidate } from "@/lib/backlog-completion";
import { backlogDate,backlogCompletionIssue,backlogEvidenceChronologyIssue,backlogWitaDay } from "@/lib/backlog-rules";
import { BacklogHistoricalConfirmation } from "@/components/backlog-historical-confirmation";
import { formatHm } from "@/lib/format";
import { adminErrorMessage } from "@/lib/role";

export function CatatBacklogFollowup({site,eventIds}:{site:string;eventIds:number[]}) {
  const router=useRouter();
  const [candidates,setCandidates]=useState<BacklogCandidate[]>([]);
  const [checking,setChecking]=useState(false);
  const [checkError,setCheckError]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const [chosen,setChosen]=useState<BacklogCandidate|null>(null);
  const [closing,setClosing]=useState(false);
  const [completionReason,setCompletionReason]=useState("");
  const [historicalConfirmed,setHistoricalConfirmed]=useState(false);
  const [historicalReason,setHistoricalReason]=useState("");
  const [error,setError]=useState("");
  // IDs are returned by the committed Catat transaction, not matched by guessing at the last history row.
  useEffect(()=>{
    let current=true;
    setCandidates([]);setChosen(null);setError("");setCheckError(false);
    if(!eventIds.length){setChecking(false);return;}
    setChecking(true);
    void getReplacementBacklogCandidates({data:{site,eventIds}})
      .then(rows=>{if(current)setCandidates(rows);})
      .catch(()=>{if(current)setCheckError(true);})
      .finally(()=>{if(current)setChecking(false);});
    return ()=>{current=false;};
  },[site,eventIds,attempt]);
  const requiresQuantityReason=Boolean(chosen&&chosen.qtyReceived<chosen.qtyNeeded);
  const requiresHistoricalReason=Boolean(chosen?.historicalEvidence);
  const requiresReason=requiresQuantityReason||requiresHistoricalReason;
  const completionIssue=chosen?(backlogCompletionIssue(chosen.qtyNeeded,chosen.qtyReceived,completionReason)??
    backlogEvidenceChronologyIssue(chosen.eventDate,backlogWitaDay(chosen.createdAt),{confirmed:historicalConfirmed,reason:historicalReason})):null;
  async function close() {
    if(!chosen||closing||completionIssue)return;
    const target=chosen;
    setClosing(true);setError("");
    try{
      const result=await closeBacklogFromCatat({data:{site,id:target.backlogId,eventId:target.eventId,completionReason:requiresQuantityReason?completionReason:"",historicalConfirmed:requiresHistoricalReason&&historicalConfirmed,historicalReason:requiresHistoricalReason?historicalReason:""}});
      if(!result.ok){setError(result.message);setChosen(null);return;}
      setChosen(null);
      // One replacement event can close only one backlog, even when several are suggested.
      setCandidates(rows=>rows.filter(row=>row.eventId!==target.eventId&&row.backlogId!==target.backlogId));
      await syncAfterMutation(router,`Backlog #${target.backlogId} ditutup.`);
    }catch(e){setError(adminErrorMessage(e));setChosen(null);}
    finally{setClosing(false);}
  }
  if(checking)return <p role="status" className="rounded-xl border border-line bg-soft/50 p-2 text-xs text-muted">Mencari backlog terkait…</p>;
  if(checkError)return <div className="space-y-1"><Alert tone="danger" title="Catatan ganti sudah tersimpan.">Backlog terkait belum bisa diperiksa.</Alert><Button variant="secondary" size="sm" onClick={()=>setAttempt(x=>x+1)}>Coba lagi</Button></div>;
  if(!candidates.length&&!error)return null;
  return <section aria-label="Tutup backlog terkait" className="space-y-2 rounded-xl border border-line bg-soft/50 p-2.5">
    <div className="space-y-0.5"><h3 className="text-sm font-semibold">Tutup backlog terkait?</h3><p className="text-xs text-muted">Catatan ganti sudah tersimpan. Pilih backlog yang benar-benar selesai, atau abaikan. Satu catatan hanya boleh menjadi satu bukti.</p></div>
    {error?<Alert tone="danger" title="Belum tertutup">{error}</Alert>:null}
    {candidates.map(row=><div key={`${row.eventId}-${row.backlogId}`} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-card p-2">
      <div className="min-w-0 flex-1 basis-40"><p className="break-words text-[13px] font-semibold">#{row.backlogId} · {row.component}</p>
        <p className="break-words text-xs text-muted">{row.cn} · {row.kind==="corrective"?"Korektif":"Preventif"} · Target {backlogDate(row.targetDate)}</p>
        <p className="break-words text-xs text-muted">Ganti {backlogDate(row.eventDate)} · {row.eventHm==null?"HM kosong":formatHm(row.eventHm)+" HM"} · Bukti #{row.eventId}</p>
        {row.historicalEvidence?<p className="text-xs font-semibold text-prepare">Bukti sebelum backlog dibuat ({backlogDate(row.createdAt)})</p>:null}
        <p className="break-words text-xs text-muted">Diterima {row.qtyReceived}/{row.qtyNeeded} {row.unitName}</p>
        {row.problem||row.pic?<p className="break-words text-xs text-muted">{[row.problem,row.pic].filter(Boolean).join(" · ")}</p>:null}
      </div>
      <Button variant="secondary" size="sm" disabled={closing} aria-label={`Tutup backlog #${row.backlogId}`} onClick={()=>{setChosen(row);setCompletionReason("");setHistoricalConfirmed(false);setHistoricalReason("");}}>Tutup backlog</Button>
    </div>)}
    <ConfirmDialog open={chosen!==null&&!requiresReason} title={`Tutup backlog #${chosen?.backlogId??""}?`} description={chosen?`${chosen.cn} · ${chosen.component}. Bukti #${chosen.eventId}, ganti ${backlogDate(chosen.eventDate)}. Status pengadaan dan penerimaan tidak diubah.`:undefined}
      tone="primary" confirmLabel="Tutup backlog" loadingText="Menutup…" busy={closing}
      onOpenChange={open=>{if(!open)setChosen(null);}} onConfirm={()=>void close()}/>
    <Modal open={chosen!==null&&requiresReason} title={`Tutup backlog #${chosen?.backlogId??""}?`} description={chosen?`${chosen.cn} · ${chosen.component} · Bukti #${chosen.eventId}`:undefined} dismissible={!closing} onClose={()=>{if(!closing)setChosen(null);}}>
      <div className="min-w-0 space-y-2">
        <p className="rounded-xl border border-line bg-soft/50 p-2 text-xs text-muted">Diterima {chosen?.qtyReceived}/{chosen?.qtyNeeded} {chosen?.unitName}. Status pengadaan dan jumlah penerimaan tidak diubah.</p>
        {requiresQuantityReason?<label className="block space-y-1"><span className="block text-[13px] font-medium">Alasan penyelesaian *</span><Textarea required maxLength={500} value={completionReason} onChange={e=>setCompletionReason(e.target.value)} aria-invalid={completionReason.trim().length<3||undefined} placeholder="Contoh: part diambil dari stok lain"/></label>:null}
        {chosen&&requiresHistoricalReason?<BacklogHistoricalConfirmation eventDate={chosen.eventDate} createdAt={chosen.createdAt} confirmed={historicalConfirmed} reason={historicalReason} onConfirmed={setHistoricalConfirmed} onReason={setHistoricalReason}/>:null}
        <DialogFooter><Button variant="secondary" disabled={closing} onClick={()=>setChosen(null)}>Batal</Button><Button variant="primary" disabled={closing||Boolean(completionIssue)} onClick={()=>void close()} loading={closing}>Tutup backlog</Button></DialogFooter>
      </div>
    </Modal>
  </section>;
}

/** This is a requirement, not an actual replacement. Never submits a GANTI event. */
export function CatatBacklogRequest({cn,parts}:{cn:string;parts:{value:string;label:string}[]}) {
  const [expanded,setExpanded]=useState(false);
  const [part,setPart]=useState("");
  const selected=parts.some(p=>p.value===part)?part:"";
  return <div className="space-y-1.5 rounded-xl border border-line bg-soft/30 p-2">
    <div className="flex flex-wrap items-center justify-between gap-1.5"><div className="min-w-0 flex-1"><p className="text-[13px] font-semibold">Part masih dibutuhkan?</p><p className="text-xs text-muted">Buat backlog, bukan catatan ganti{cn?` · ${cn}`:""}.</p></div>
      <Button variant="secondary" size="sm" aria-expanded={expanded} onClick={()=>setExpanded(x=>!x)}>{expanded?"Tutup":"Buat backlog"}</Button></div>
    {expanded?<div className="space-y-1.5">
      {cn?<Picker label="Part belum diganti" value={selected} options={parts} onChange={setPart} placeholder="Pilih part yang dibutuhkan"/>:null}
      {cn&&!selected?<p className="text-xs text-muted">Pilih part lain yang belum diganti.</p>:<Link to="/backlog" search={{unit:cn||undefined,part:selected||undefined,section:undefined,create:1,source:"catat"}} className={buttonClass("primary")+" w-full justify-center"}>Lanjut buat backlog</Link>}
    </div>:null}
  </div>;
}
