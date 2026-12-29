import { syncAfterMutation } from "@/lib/mutation-sync";
import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Plus, LockKeyhole } from "lucide-react";
import { Modal,Field,FormGrid } from "@/components/ui";
import { Button } from "@/components/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { workCategoryBadgeTone } from "@/lib/badge-semantics";
import { SelectField } from "@/components/select-field";
import { DialogFooter } from "@/components/ui/dialog";
import { DeleteButton } from "@/components/confirm-dialog";
import { saveWorkCategory,deleteWorkCategory } from "@/lib/work-category-api";
import { adminErrorMessage,useIsAdmin,useSiteKode,useSnapshot } from "@/lib/role";
import { WORK_BEHAVIOR_LABEL,type WorkBehavior,type WorkCategory } from "@/lib/work-category";

type Draft={code:string|null;label:string;behavior:WorkBehavior};
export function WorkCategoryManager({onClose}:{onClose:()=>void}){
  const site=useSiteKode(),data=useSnapshot(),admin=useIsAdmin(),router=useRouter();
  const [draft,setDraft]=useState<Draft|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const count=(code:string)=>data.problems.filter(p=>p.workCategory?.code===code).length;
  const edit=(c?:WorkCategory)=>{setDraft(c?{code:c.code,label:c.label,behavior:c.behavior}:{code:null,label:"",behavior:"scheduled"});setError("");};
  async function save(){
    if(!draft||busy||!draft.label.trim())return;
    setBusy(true);setError("");
    try{const r=await saveWorkCategory({data:{site,...draft}});
      if(!r.ok){setError(r.message);return;}
      setDraft(null);await syncAfterMutation(router,"Kategori tersimpan.");
    }catch(e){setError(adminErrorMessage(e));}finally{setBusy(false);}
  }
  async function remove(code:string){
    if(busy)return;setBusy(true);setError("");
    try{const r=await deleteWorkCategory({data:{site,code}});
      if(!r.ok){setError(r.message);return;}setDraft(null);await syncAfterMutation(router,"Kategori dihapus.");
    }catch(e){setError(adminErrorMessage(e));}finally{setBusy(false);}
  }
  return <Modal open title={draft?(draft.code?"Ubah kategori tambahan":"Kategori pekerjaan baru"):"Kategori pekerjaan"} description={draft?`Site: ${data.site.nama} · Hanya site ini.`:`Site: ${data.site.nama} · ${data.workCategories.length} kategori · ${data.problems.filter(p=>!p.workCategory).length} jenis belum berkategori`} onClose={draft?()=>{setDraft(null);setError("");}:onClose} size="lg" dismissible={!busy}>
    {draft?<form className="min-w-0 space-y-2" onSubmit={e=>{e.preventDefault();void save();}}>
      <FormGrid><Field label="Nama kategori"><Input required value={draft.label} maxLength={80} onChange={e=>setDraft({...draft,label:e.target.value})}/></Field>
      <SelectField label="Aturan perhitungan" value={draft.behavior} options={Object.entries(WORK_BEHAVIOR_LABEL).map(([value,label])=>({value,label}))} onChange={v=>setDraft({...draft,behavior:v as WorkBehavior})}/></FormGrid>
      {draft.code?<p className="text-xs text-muted">Aturan baru berlaku untuk riwayat jenis pekerjaan di site ini.</p>:null}
      {error?<p role="alert" className="text-xs font-semibold text-danger">{error}</p>:null}
      <DialogFooter>
        {draft.code&&!count(draft.code)?<DeleteButton showLabel label="Hapus" title="Hapus kategori tambahan?" description="Hanya kategori yang tidak dipakai jenis pekerjaan dapat dihapus." onConfirm={()=>void remove(draft.code!)}/>:null}
        <Button type="button" variant="secondary" disabled={busy} onClick={()=>{setDraft(null);setError("");}}>Batal</Button>
        <Button type="submit" variant="primary" disabled={!draft.label.trim()} loading={busy}>Simpan</Button>
      </DialogFooter>
    </form>:<div className="min-w-0 space-y-2">
      {!data.workCategoryAvailable?<p className="text-xs text-muted">Kategori belum tersedia di database aktif.</p>:null}
      <div className="grid min-w-0 grid-cols-2 gap-1.5 sm:grid-cols-3">
        {data.workCategories.map(c=><div key={c.code} className="min-w-0 rounded-xl border border-line bg-card p-2">
          <div className="flex min-w-0 items-start justify-between gap-1"><p className="min-w-0 break-words text-xs font-semibold text-ink">{c.label}</p>{c.builtin?<LockKeyhole className="mt-0.5 size-3.5 shrink-0 text-muted" aria-label="Kategori bawaan"/>:null}</div>
          <div className="mt-1 min-w-0"><Badge tone={workCategoryBadgeTone(c)} title={WORK_BEHAVIOR_LABEL[c.behavior]}><span className="truncate">{WORK_BEHAVIOR_LABEL[c.behavior]}</span></Badge></div>
          <div className="mt-1.5 flex min-w-0 flex-wrap items-center justify-between gap-1"><span className="text-xs tabular-nums text-steel">{count(c.code)} jenis</span>{c.builtin?<Badge tone="history">Bawaan</Badge>:admin&&data.workCategoryAvailable?<Button size="sm" variant="secondary" onClick={()=>edit(c)}>Ubah</Button>:<Badge tone="info">Tambahan</Badge>}</div>
        </div>)}
      </div>
      <DialogFooter><Button type="button" variant="secondary" onClick={onClose}>Tutup</Button>{admin&&data.workCategoryAvailable?<Button type="button" variant="primary" onClick={()=>edit()}><Plus className="size-4"/>Tambah kategori</Button>:null}</DialogFooter>
    </div>}
  </Modal>;
}
