import { MechanicPicker } from "@/components/mechanic-picker";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Field, Modal, Picker } from "@/components/ui";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/date-picker";
import { Button } from "@/components/button";
import { Alert } from "@/components/alert";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { showToast } from "@/lib/toast";
import { adminErrorMessage, useSiteKode } from "@/lib/role";
import { deleteEvent, updateEvent } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { missingHmIssue, parseWholeHm, WHOLE_HM_MESSAGE } from "@/lib/strict-numbers";
import type { EventRec } from "@/lib/engine";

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
  const [mechanicName, setMechanicName] = useState(event.mechanicNameDisplay ?? event.mechanicName ?? "");
  const [problem, setProblem] = useState(event.problem ?? "");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmMissingHm,setConfirmMissingHm]=useState(false);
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
        problem:event.jenis==="GANTI KOMPONEN"?problem:null,
        mechanicName:event.jenis==="GANTI KOMPONEN"?mechanicName:null,
      }});
      if(!result.ok){setFailure({title:"Belum bisa disimpan",text:result.message});return;}
      if(await onSaved()!==false)showToast("Perubahan tersimpan.");
    }catch(err){setFailure(failureOf(err));}
    finally{setSaving(false);}
  }
  return (
    <Modal open title={`Ubah ${event.cn}`} description={event.jenis === "UPDATE HM" ? "Catatan angka HM" : (event.komponen ?? undefined)} dirty={tanggal!==event.tanggal||hm!==(event.hm==null?"":String(event.hm))||komponen!==(event.komponen??"")||mechanicName!==(event.mechanicNameDisplay??event.mechanicName??"")||problem!==(event.problem??"")} onClose={onClose}>
      <form
        className="space-y-2"
        onSubmit={(submitEvent)=>{submitEvent.preventDefault();void save();}}
      >
        {failure ? (
          <Alert tone="danger" title={failure.title}>
            {failure.text}
          </Alert>
        ) : null}
        <DatePicker label="Tanggal" value={tanggal} max={today} onChange={setTanggal} />
        <Field label="Angka HM unit">
          <Input inputMode="numeric" placeholder="Isi angka HM" value={hm} onChange={(item)=>setHm(item.target.value)}
            aria-invalid={!!hmError||undefined} aria-describedby="edit-hm-note" className={hmError?"border-danger":undefined}/>
          <p id="edit-hm-note" role={hmError?"alert":undefined} className={hmError?"text-xs font-medium text-danger":"text-xs text-muted"}>
            {hmError || (parsedHm.kind==="empty"?event.hm==null?"Riwayat lama belum memiliki HM. Isi hanya jika angka HM asli tersedia.":"Jika HM dihapus, umur dan jadwal part tidak dapat dihitung.":"Gunakan bilangan bulat tanpa tanda atau pemisah.")}
          </p>
        </Field>
        {event.jenis === "GANTI KOMPONEN" && (
          <>
            <div className="min-w-0" role="group" aria-label="Nama mekanik">
                <span className="mb-1 block text-[13px] font-medium text-ink">Nama mekanik</span>
                <MechanicPicker value={mechanicName} onChange={setMechanicName} />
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
          </>
        )}
        <DialogFooter>
          <Button type="button" variant="dangerSoft" onClick={() => setConfirming(true)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Hapus catatan
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" variant="primary" loading={saving} disabled={!!hmError}>
            Simpan
          </Button>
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
