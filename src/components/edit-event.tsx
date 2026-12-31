import { MechanicPicker } from "@/components/mechanic-picker";
import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Field, Modal, Picker } from "@/components/ui";
import { DialogFooter } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/date-picker";
import { Button } from "@/components/button";
import { Alert } from "@/components/alert";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { showToast } from "@/lib/toast";
import { adminErrorMessage, useSiteKode } from "@/lib/role";
import { deleteEvent, updateEvent } from "@/lib/api";
import { getLinkedPsEvidence,correctLinkedPsEvidence } from "@/lib/ps-evidence-correction-api";
import { psIntervalAt } from "@/lib/ps-planning";
import { formatDate,formatHm } from "@/lib/format";
import { missingHmIssue, parseWholeHm, WHOLE_HM_MESSAGE } from "@/lib/strict-numbers";
import type { EventRec } from "@/lib/engine";
import { eventMechanics } from "@/lib/mechanic-identity";

type Failure = { title: string; text: string };
function failureOf(err: unknown): Failure {
  const text = adminErrorMessage(err);
  return text.startsWith("Gagal tersimpan")
    ? { title: "Gagal tersimpan, coba lagi", text: "Periksa sinyal lalu tekan Simpan lagi. Isian tidak hilang." }
    : { title: "Tidak bisa disimpan", text };
}

export function EditEvent({
  event,
  components,
  problems,
  today,
  onClose,
  onSaved,
}: {
  event: EventRec;
  components: string[];
  problems: string[];
  today: string;
  onClose: () => void;
  onSaved: () => Promise<boolean|void>;
}) {
  const site = useSiteKode();
  const [tanggal, setTanggal] = useState(event.tanggal);
  const [hm, setHm] = useState(event.hm == null ? "" : String(event.hm));
  const [komponen, setKomponen] = useState(event.komponen ?? "");
  const previousMechanics = event.mechanics ?? [];
  const [mechanicIds, setMechanicIds] = useState<number[]>(()=>previousMechanics.map(e=>e.id));
  const [mechanicsEdited, setMechanicsEdited] = useState(false);
  const legacyMechanics = eventMechanics(event).filter(e=>!e.verified);
  function changeMechanics(ids:number[]){setMechanicIds(ids);setMechanicsEdited(true);setConfirmed(false);}
  const [problem, setProblem] = useState(event.problem ?? "");
  const [note,setNote]=useState(event.note??"");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmMissingHm,setConfirmMissingHm]=useState(false);
  const [linked,setLinked]=useState<Awaited<ReturnType<typeof getLinkedPsEvidence>>>(null);
  const [linkLoading,setLinkLoading]=useState(true);
  const [correcting,setCorrecting]=useState(false);
  const [mode,setMode]=useState<"edit"|"replace">("edit");
  const [replacement,setReplacement]=useState("");
  const [deleteOld,setDeleteOld]=useState(false);
  const [reason,setReason]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  useEffect(()=>{
    let active=true;
    setLinkLoading(true);
    getLinkedPsEvidence({data:{site,eventId:event.id}}).then(result=>{
      if(!active)return;
      setLinked(result);
      if(result)setMode(result.canEdit?"edit":"replace");
    }).catch(()=>{if(active)setLinked(null);}).finally(()=>{if(active)setLinkLoading(false);});
    return()=>{active=false;};
  },[site,event.id]);
  const parsedHm=parseWholeHm(hm);
  const hmError=parsedHm.kind==="invalid"?WHOLE_HM_MESSAGE:parsedHm.kind==="empty"&&event.jenis==="UPDATE HM"&&event.hm!=null?"Angka HM tidak boleh dihapus.":null;
  async function save(ackMissingHm=false){
    if(saving||hmError)return;
    if(parsedHm.kind==="empty"&&event.hm!=null&&event.jenis==="GANTI KOMPONEN"&&!ackMissingHm){setConfirmMissingHm(true);return;}
    const issue=missingHmIssue(event.jenis,parsedHm.value,ackMissingHm,event.hm);
    if(issue){setFailure({title:"Belum bisa disimpan", text:issue});return;}
    setConfirmMissingHm(false);
    setSaving(true);
    setFailure(null);
    try {
      const result=await updateEvent({data:{
        site,
        id:event.id,
        tanggal,
        hm:parsedHm.value,
        ackMissingHm: parsedHm.kind==="empty"&&ackMissingHm,
        komponen:event.jenis==="GANTI KOMPONEN"?komponen:null,
        problem:problem||null,
        ...(mechanicsEdited?{mechanicIds:problem?mechanicIds:[]}:{}),
        note,
      }});
      if(!result.ok){setFailure({title:"Belum bisa disimpan",text:result.message});return;}
      if(await onSaved()!==false)showToast("Perubahan tersimpan.");
    }catch(err){setFailure(failureOf(err));}
    finally{setSaving(false);}
  }
  async function applyCorrection(){
    if(!linked||saving||!confirmed||reason.trim().length<3||mode==="edit"&&(parsedHm.kind!=="valid"||!tanggal)||mode==="replace"&&!replacement)return;
    const p=linked.plan;
    if(p.actual_date==null||p.actual_hm==null)return;
    setSaving(true);setFailure(null);
    try{
      const result=await correctLinkedPsEvidence({data:{site,eventId:event.id,psId:Number(p.id),expectedDate:linked.source.tanggal,expectedHm:linked.source.hm,
        expectedActualDate:p.actual_date,expectedActualHm:Number(p.actual_hm),reason,confirmed:true,mode,
        ...(mode==="edit"?{date:tanggal,hm:parsedHm.value!,problem:problem||null,...(mechanicsEdited?{mechanicIds:problem?mechanicIds:[]}:{}),note}:{replacementId:Number(replacement),deleteOld})}});
      if(!result.ok){setFailure({title:"Koreksi belum tersimpan",text:result.message});return;}
      if(await onSaved()!==false)showToast(deleteOld&&mode==="replace"?"Bukti PS diganti dan catatan HM lama dihapus.":"Koreksi bukti PS tersimpan.");
    }catch(err){setFailure(failureOf(err));}finally{setSaving(false);}
  }
  const psLabel=linked?`PS ${psIntervalAt(Number(linked.plan.actual_target_hm??linked.plan.milestone_hm))??"awal"} · ${formatHm(Number(linked.plan.actual_target_hm??linked.plan.milestone_hm))} HM`:"";
  return (
    <Modal open title={`Ubah ${event.cn}`} description={event.jenis === "UPDATE HM" ? "Catatan angka HM" : (event.komponen ?? undefined)} dirty={reason.trim().length>0||tanggal!==event.tanggal||hm!==(event.hm==null?"":String(event.hm))||komponen!==(event.komponen??"")||mechanicsEdited||problem!==(event.problem??"")||note!==(event.note??"")} onClose={onClose} dismissible={!saving&&!deleting}>
      <form
        className="space-y-2"
        onSubmit={(submitEvent)=>{submitEvent.preventDefault();if(!linked&&!linkLoading)void save();}}
      >
        {failure ? (
          <Alert tone="danger" title={failure.title}>
            {failure.text}
          </Alert>
        ) : null}
        {linked?<div className="min-w-0 space-y-2 rounded-xl border border-line bg-soft/40 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1"><strong className="text-sm">{psLabel}</strong><Badge tone={linked.plan.state==="verified"?"ok":linked.plan.state==="pending"?"prepare":"scheduled"}>{linked.plan.state==="verified"?"Terverifikasi":linked.plan.state==="pending"?"Menunggu verifikasi":"Rencana"}</Badge></div>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div><dt className="text-muted">Bukti saat ini #{linked.source.id}</dt><dd className="font-semibold">{formatDate(linked.source.tanggal)} · {linked.source.hm==null?"-":formatHm(linked.source.hm)+" HM"}</dd></div>
            <div><dt className="text-muted">Realisasi PS</dt><dd className="font-semibold">{formatDate(linked.plan.actual_date)} · {linked.plan.actual_hm==null?"-":formatHm(Number(linked.plan.actual_hm))+" HM"}</dd></div>
          </dl>
          {linked.source.tanggal!==linked.plan.actual_date||linked.source.hm!==Number(linked.plan.actual_hm)?<p className="text-xs font-semibold text-amber">Tanggal atau HM bukti berbeda dari realisasi PS.</p>:null}
          <p className="text-xs text-muted">Target nominal, verifikasi, dan jadwal PS lain tetap tersimpan.</p>
          {linked.plan.actual_date==null||linked.plan.actual_hm==null?<p className="text-xs text-muted">Realisasi PS belum lengkap; koreksi melalui Planning Service.</p>:!correcting?<Button type="button" variant="secondary" className="w-full" onClick={()=>{setCorrecting(true);if(linked.canEdit&&linked.plan.actual_date&&linked.plan.actual_hm!=null){setTanggal(linked.plan.actual_date);setHm(String(linked.plan.actual_hm));}}}>Koreksi catatan PS</Button>:<>
            <Picker label="Cara koreksi" value={mode} options={[...(linked.canEdit?[{value:"edit",label:"Ubah tanggal / HM catatan ini"}]:[]),{value:"replace",label:"Ganti bukti dengan catatan lain"}]} onChange={v=>{setMode(v as "edit"|"replace");setConfirmed(false);setDeleteOld(false);}}/>
            {mode==="replace"?<>
              <Picker label="Catatan pengganti" value={replacement} options={[{value:"",label:"Pilih catatan pengganti"},...linked.replacements.map(e=>({value:String(e.id),label:`${formatDate(e.tanggal)} · ${formatHm(e.hm)} HM · ${e.problem||"Catat HM"} · #${e.id}`}))]} onChange={v=>{setReplacement(v);setConfirmed(false);}}/>
              {!linked.replacements.length?<p className="text-xs text-muted">Belum ada catatan dengan tanggal, HM, dan jenis PS yang sesuai. {linked.canEdit?"Gunakan Ubah tanggal / HM.":"Catat bukti PS yang benar terlebih dahulu."}</p>:null}
              {linked.linkedBacklog?<p className="text-xs text-muted">Catatan lama digunakan sebagai bukti backlog dan tidak dapat dihapus.</p>:null}
              {linked.canDelete?<label className="flex items-start gap-2 text-xs"><Checkbox className="mt-0.5" checked={deleteOld} onChange={e=>{setDeleteOld(e.target.checked);setConfirmed(false);}}/> Hapus catatan HM lama setelah bukti berhasil diganti</label>:null}
            </>:<p className="text-xs text-muted">Ubah tanggal / HM di bawah. Realisasi PS juga akan mengikuti perubahan tersebut.</p>}
            <Field label="Alasan koreksi *"><Input value={reason} maxLength={500} onChange={e=>{setReason(e.target.value);setConfirmed(false);}} placeholder="Contoh: Catatan HM salah tanggal"/></Field>
            <label className="flex items-start gap-2 text-xs"><Checkbox className="mt-0.5" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Saya memastikan bukti dan realisasi PS yang dikoreksi benar.</label>
          </>}
        </div>:linkLoading?<p className="text-xs text-muted">Memeriksa hubungan catatan PS…</p>:null}
        {!linked||correcting&&mode==="edit"?<>
        <DatePicker label="Tanggal" value={tanggal} max={today} onChange={v=>{setTanggal(v);setConfirmed(false);}} />
        <Field label="Angka HM unit">
          <Input inputMode="numeric" placeholder="Isi angka HM" value={hm} onChange={(item)=>{setHm(item.target.value);setConfirmed(false);}}
            aria-invalid={!!hmError||undefined} aria-describedby="edit-hm-note" className={hmError?"border-danger":undefined}/>
          <p id="edit-hm-note" role={hmError?"alert":undefined} className={hmError?"text-xs font-medium text-danger":"text-xs text-muted"}>
            {hmError || (parsedHm.kind==="empty"?event.hm==null?"Riwayat lama belum memiliki HM. Isi hanya jika angka HM asli tersedia.":"Jika HM dihapus, umur dan jadwal part tidak dapat dihitung.":"Gunakan bilangan bulat tanpa tanda atau pemisah.")}
          </p>
        </Field>
        {event.jenis==="UPDATE HM"&&(!linked||correcting&&mode==="edit")?<>
          <Picker label="Jenis pekerjaan (opsional)" value={problem} options={[{value:"",label:"Catat HM saja"},...problems.map(name=>({value:name,label:name}))]} onChange={v=>{setProblem(v);setConfirmed(false);if(!v)changeMechanics([]);}}/>
          {problem?<MechanicPicker label="Mekanik (opsional)" value={mechanicIds} previous={previousMechanics} onChange={changeMechanics}/>:null}
          {problem&&legacyMechanics.length?<p className="text-xs text-muted">Nama lama: {legacyMechanics.map(e=>e.name).join(", ")}. {mechanicsEdited?"Pilihan baru mengganti nama lama.":"Tetap tersimpan jika pilihan tidak diubah."}</p>:null}
          <Field label="Catatan (opsional)"><Textarea value={note} maxLength={1000} onChange={e=>{setNote(e.target.value);setConfirmed(false);}} placeholder="Catatan pekerjaan atau HM"/></Field>
        </>:null}
        {event.jenis === "GANTI KOMPONEN" && (
          <>
            <div className="min-w-0" role="group" aria-label="Nama mekanik">
                <MechanicPicker label="Nama mekanik" value={mechanicIds} previous={previousMechanics} onChange={changeMechanics} />
                {legacyMechanics.length?<p className="text-xs text-muted">Nama lama: {legacyMechanics.map(e=>e.name).join(", ")}. {mechanicsEdited?"Pilihan baru mengganti nama lama.":"Tetap tersimpan jika pilihan tidak diubah."}</p>:null}
              </div>
            <Picker
              label="Komponen"
              value={komponen}
              placeholder="Pilih komponen"
              options={components.map((name) => ({ value: name, label: name }))}
              onChange={setKomponen}
            />
            <Picker
              label="Jenis pekerjaan"
              value={problem}
              placeholder="Pilih jenis pekerjaan"
              options={problems.map((name) => ({ value: name, label: name }))}
              onChange={setProblem}
            />
            <Field label="Catatan (opsional)"><Textarea value={note} maxLength={1000} onChange={e=>setNote(e.target.value)} placeholder="Catatan pekerjaan"/></Field>
          </>
        )}
        </>:null}
        <DialogFooter>
          {linked?<><Button variant="secondary" onClick={onClose} disabled={saving}>Batal</Button>{correcting?<Button type="button" variant="primary" loading={saving} disabled={!confirmed||reason.trim().length<3||mode==="edit"&&(parsedHm.kind!=="valid"||!!hmError)||mode==="replace"&&!replacement} onClick={()=>void applyCorrection()}>Simpan koreksi</Button>:null}</>:<>
          <Button type="button" variant="dangerSoft" disabled={linkLoading} onClick={() => setConfirming(true)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Hapus catatan
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" variant="primary" loading={saving} disabled={!!hmError||linkLoading}>
            Simpan
          </Button>
          </>}
        </DialogFooter>
      </form>
      <ConfirmDialog open={confirmMissingHm} busy={saving} title="Hapus HM dari catatan ini?"
        description="Catatan ganti tetap tersimpan sebagai riwayat belum lengkap. Umur dan jadwal part yang terkait tidak dapat dihitung sampai HM asli diisi kembali."
        confirmLabel="Simpan tanpa HM" tone="primary" loadingText="Menyimpan…" onOpenChange={setConfirmMissingHm} onConfirm={()=>void save(true)}/>
      <ConfirmDialog
        open={confirming}
        busy={deleting}
        title={`Hapus catatan ${event.cn} tanggal ${formatDate(event.tanggal).replace(/ /g, "\u00a0")}?`}
        description="Tidak bisa dikembalikan."
        onOpenChange={setConfirming}
        onConfirm={() => {
          setDeleting(true);
          setFailure(null);
          deleteEvent({ data: { site, id: event.id } }).then(
            async (result) => {
              setDeleting(false);
              setConfirming(false);
              if (!result.ok) {
                setFailure({ title: "Tidak bisa dihapus", text: result.message });
                return;
              }
              if(await onSaved()!==false) showToast(`Catatan ${event.cn} ${formatDate(event.tanggal)} dihapus.`);
            },
            (err: unknown) => {
              setDeleting(false);
              setConfirming(false);
              setFailure(failureOf(err));
            },
          );
        }}
      />
    </Modal>
  );
}
