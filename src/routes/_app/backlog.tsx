import { useMemo, useState, type ReactNode } from "react";
import { RowAction } from "@/components/row-action";
import { EmptyState } from "@/components/empty-state";
import { DialogFooter } from "@/components/ui/dialog";
import { PageHeader } from "@/components/page-header";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ClipboardList, Plus, Search, PackageCheck, Truck, AlertTriangle, Clock3, Trash2 } from "lucide-react";
import { listBacklogs, createBacklog, updateBacklog, deleteBacklog, reopenBacklog } from "@/lib/backlog-api";
import { useIsAdmin, useSiteKode, useSnapshot, adminErrorMessage } from "@/lib/role";
import { pageTitle } from "@/lib/page-title";
import { Badge } from "@/components/ui/badge";
import { Modal, Picker, Toolbar, CardActions, SectionCard, FormGrid } from "@/components/ui";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DatePicker } from "@/components/date-picker";

import { buttonClass } from "@/lib/button-style";
import { Input } from "@/components/ui/input";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { PageControls } from "@/components/ui/page-controls";
import { showToast, showErrorToast } from "@/lib/toast";
import { formatDate, formatHm } from "@/lib/format";

export const Route = createFileRoute("/_app/backlog")({
  validateSearch: (search: Record<string, unknown>) => ({
    unit: typeof search.unit === "string" && search.unit.length <= 40 ? search.unit : undefined,
    part: typeof search.part === "string" && search.part.length <= 120 ? search.part : undefined,
    create: search.create === "1" || search.create === 1 ? 1 as const : undefined,
  }),
  head: ({ matches }) => pageTitle(matches, "Backlog Part"),
  loader: async ({ context }) => context.app.active ? listBacklogs({ data: { site: context.app.active.kode } }) : { items: [], updates: [] },
  component: BacklogPage,
});

type Item = Awaited<ReturnType<typeof listBacklogs>>["items"][number];
type DraftCreate = {
  cn: string; component: string; kind: "corrective" | "preventive"; problem: string;
  note: string; qtyNeeded: number; unitName: string; priority: "normal" | "high" | "critical";
  targetDate: string; requiredDate: string; pic: string;
};
const blank: DraftCreate = {cn:"",component:"",kind:"corrective",problem:"",note:"",qtyNeeded:1,unitName:"pcs",priority:"normal",targetDate:"",requiredDate:"",pic:""};
const procurementLabels: Record<Item["procurementStatus"], string> = {
  new:"Belum diproses", requested:"Menunggu permintaan", ordered:"Menunggu part / PO",
  shipping:"Dalam pengiriman", partial:"Diterima sebagian", available:"Part tersedia",
};
const workLabels: Record<Item["workStatus"], string> = {
  open:"Belum dikerjakan",scheduled:"Dijadwalkan",done:"Selesai",cancelled:"Dibatalkan",
};
const priorityLabels: Record<Item["priority"], string> = {normal:"Normal",high:"Tinggi",critical:"Kritis"};
const day = (v: string | null) => formatDate(v);
function FieldLabel({ label, children }: { label:string; children: ReactNode }) {
  return <label className="block min-w-0 space-y-1"><span className="block text-[13px] font-medium text-ink">{label}</span>{children}</label>;
}
type Option = { value: string; label: string };
/** All Backlog dropdowns use the same searchable menu, trigger, labels, and placeholder. */
function DropField({label,value,onChange,options}: {label:string;value:string;onChange:(next:string)=>void;options:Option[]}) {
  return <Picker label={label} value={value} onChange={onChange} options={options}
    placeholder={`Cari ${label.toLowerCase()}...`}/>;
}
function DateField({label,value,onChange}: {label:string;value:string;onChange:(date:string)=>void}) {
  return <div className="min-w-0 space-y-1">
    <DatePicker label={label} value={value} onChange={onChange}/>
    {value ? <button type="button" onClick={()=>onChange("")} className="inline-flex min-h-9 items-center text-xs font-medium text-steel hover:underline">Kosongkan tanggal</button> : null}
  </div>;
}
const textareaClass = "min-h-20 w-full min-w-0 resize-y rounded-lg border border-field bg-card px-3 py-2 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel";
const priorityTone = (p: Item["priority"]) => p==="critical"?"danger" as const:p==="high"?"warning" as const:"neutral" as const;
const workTone = (p: Item["workStatus"]) => p==="done"?"ok" as const:p==="cancelled"?"danger" as const:p==="scheduled"?"info" as const:"neutral" as const;
const procurementTone = (p: Item["procurementStatus"]) => p==="available"?"ok" as const:p==="partial"?"warning" as const:p==="shipping"?"info" as const:p==="ordered"?"prepare" as const:"neutral" as const;
function Summary({ icon, title, count, unit = "backlog", tone = "steel", hint }: {icon:typeof ClipboardList;title:string;count:number;unit?:string;tone?:KpiTone;hint?:string}) {
  return <KpiCard label={title} value={count.toLocaleString("id-ID")} unit={unit} hint={hint} icon={icon} tone={tone} />;
}
function BacklogPage() {
  const search = Route.useSearch();
  // Explicitly anchor the loader response type while TanStack regenerates route generics.
  const { items, updates } = Route.useLoaderData() as unknown as Awaited<ReturnType<typeof listBacklogs>>;
  const data = useSnapshot();
  const site = useSiteKode();
  const admin = useIsAdmin();
  const router = useRouter();
  const [query,setQuery] = useState(search.unit ?? "");
  const [scope,setScope] = useState<"active" | "history" | "all">("active");
  const [lateOnly,setLateOnly] = useState(false);
  const [kind,setKind] = useState("all");
  const [page,setPage] = useState(1);
  const [perPage,setPerPage] = useState(10);
  const [creating,setCreating] = useState(Boolean(search.create));
  const [detail,setDetail] = useState<number|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [draft,setDraft] = useState<DraftCreate>({...blank, cn:search.unit ?? "", component:search.part ?? "", kind:search.part?"preventive":"corrective"});
  const current = items.find((item) => item.id === detail) || null;
  const today = data.today;
  const active = items.filter((x) => x.workStatus === "open" || x.workStatus === "scheduled");
  const overdue = active.filter((x) => x.targetDate && x.targetDate < today);
  const closed = items.filter(x => x.workStatus === "done" || x.workStatus === "cancelled");
  const completed = items.filter(x => x.workStatus === "done");
  const filtered = useMemo(() => items.filter((x) => {
    if (scope === "active" && (x.workStatus === "done" || x.workStatus === "cancelled")) return false;
    if (scope === "history" && x.workStatus !== "done" && x.workStatus !== "cancelled") return false;
    if (lateOnly && !(x.targetDate && x.targetDate < today && x.workStatus !== "done" && x.workStatus !== "cancelled")) return false;
    if (kind !== "all" && x.kind !== kind) return false;
    const q = query.trim().toLowerCase();
    return !q || [x.cn,x.component,x.problem,x.pic,x.model,x.section,x.poNumber,x.requestNumber].join(" ").toLowerCase().includes(q);
  }),[items,scope,lateOnly,kind,query,today]);
  const pageCount = Math.max(1,Math.ceil(filtered.length/perPage));
  const currentPage = Math.min(page,pageCount);
  const shown = filtered.slice((currentPage-1)*perPage,currentPage*perPage);
  const resetPage = () => setPage(1);
  const history = updates.filter((x) => x.backlogId === detail);
  async function create() {
    if (busy) return;
    setBusy(true);setError("");
    try {
      const result = await createBacklog({data:{site,...draft,targetDate:draft.targetDate || null,requiredDate:draft.requiredDate || null}});
      if (!result.ok) {setError(result.message);return;}
      showToast("Backlog Part berhasil dibuat.");setCreating(false);setDraft(blank);resetPage();await router.invalidate();
    } catch(e) {setError(adminErrorMessage(e));}
    finally {setBusy(false);}
  }
  return <div className="min-w-0 space-y-3 sm:space-y-4">
    <PageHeader icon={ClipboardList} eyebrow="Perawatan / Kebutuhan part" title="Backlog Part"
      description={<>Pantau kebutuhan part korektif dan preventif pada setiap unit, dari permintaan hingga pekerjaan selesai.</>}
      actions={<>
        {admin ? <button type="button" className={buttonClass("primary")} onClick={()=>{setDraft(blank);setError("");setCreating(true);}}><Plus className="h-4 w-4"/> Tambah Backlog</button> : null}
      </>} />
    <section className="grid grid-cols-2 items-stretch gap-3 xl:grid-cols-4" aria-label="Ringkasan backlog">
      <Summary title="Backlog Aktif" icon={ClipboardList} hint="Belum selesai" count={active.length}/>
      <Summary title="Menunggu Part" icon={Truck} tone="prepare" hint="Belum tersedia" count={active.filter(x=>x.procurementStatus!=="available").length}/>
      <Summary title="Part Tersedia" icon={PackageCheck} tone="ok" hint="Siap dikerjakan" count={active.filter(x=>x.procurementStatus==="available").length}/>
      <Summary title="Lewat Target" icon={AlertTriangle} tone="danger" hint="Perlu dikejar" count={overdue.length}/>
    </section>
    <section className="min-w-0 space-y-3">
      <Tabs value={scope} onValueChange={value=>{setScope(value as "active" | "history" | "all");setLateOnly(false);resetPage();}}>
        <TabsList className="grid w-full grid-cols-3" aria-label="Kelompok backlog">
          <TabsTrigger value="active">Aktif ({active.length})</TabsTrigger>
          <TabsTrigger value="history">Riwayat ({closed.length})</TabsTrigger>
          <TabsTrigger value="all">Semua ({items.length})</TabsTrigger>
        </TabsList>
      </Tabs>
      <p className="text-xs leading-relaxed text-muted">
        {scope==="history"
          ? `Riwayat: ${completed.length.toLocaleString("id-ID")} selesai dan ${(closed.length-completed.length).toLocaleString("id-ID")} dibatalkan. Data tetap tersimpan setelah ditutup.`
          : scope==="active"
            ? "Backlog yang belum selesai atau sedang dijadwalkan. Buka Riwayat untuk melihat pekerjaan yang sudah ditutup."
            : "Semua backlog, termasuk yang aktif, selesai, dan dibatalkan."}
      </p>
      <div className="min-w-0 rounded-2xl border border-line bg-card p-3 sm:p-4">
        <Toolbar
          search={
            <label className="relative block min-w-0">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true"/>
              <Input value={query} onChange={e=>{setQuery(e.target.value);resetPage();}} placeholder="Cari unit, part, PO, PIC..." aria-label="Cari backlog" className="pl-9"/>
            </label>
          }
          filters={<>
            {scope!=="history" ? <label className="flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-line px-3 text-xs font-medium text-muted">
              <input type="checkbox" className="size-5 shrink-0 accent-steel" checked={lateOnly} onChange={e=>{setLateOnly(e.target.checked);resetPage();}}/>
              Lewat target saja
            </label> : null}
            <div className="w-44 shrink-0">
              <DropField label="Jenis" value={kind} onChange={(v)=>{setKind(v);resetPage();}} options={[
                {value:"all",label:"Semua jenis"},{value:"corrective",label:"Korektif"},{value:"preventive",label:"Preventif"},
              ]}/>
            </div>
          </>}
        />
      </div>
      {shown.length ? <ul className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {shown.map((item)=><li key={item.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card">
          <div className="min-w-0 flex-1 p-3 sm:p-4">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono text-xs font-bold text-steel">{item.cn}</div>
              <div className="mt-1 break-words text-base font-semibold leading-snug" title={item.component}>{item.component}</div>
              <div className="mt-0.5 truncate text-xs text-muted">{item.model || "Unit"} · {item.section || "Tanpa section"}</div>
            </div>
            <Badge tone={priorityTone(item.priority)}>{priorityLabels[item.priority]}</Badge>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <Badge tone={workTone(item.workStatus)}>{workLabels[item.workStatus]}</Badge>
            <Badge tone={procurementTone(item.procurementStatus)}>{procurementLabels[item.procurementStatus]}</Badge>
            <Badge tone={item.kind==="corrective"?"warning":"info"}>{item.kind==="corrective"?"Korektif":"Preventif"}</Badge>
          </div>
          <dl className="mt-3 grid grid-cols-2 overflow-hidden rounded-xl border border-line text-xs [&>div]:min-w-0 [&>div]:border-line [&>div]:px-3 [&>div]:py-2.5 [&>div:nth-child(odd)]:border-r [&>div:nth-child(-n+2)]:border-b">
            <div><dt className="text-[11px] font-medium text-muted">Kebutuhan</dt><dd className="mt-0.5 text-sm font-bold tabular-nums">{item.qtyNeeded.toLocaleString("id-ID")} {item.unitName}</dd></div>
            <div><dt className="text-[11px] font-medium text-muted">Diterima</dt><dd className="mt-0.5 text-sm font-bold tabular-nums">{item.qtyReceived.toLocaleString("id-ID")} {item.unitName}</dd></div>
            <div><dt className="text-[11px] font-medium text-muted">Target</dt><dd className={item.targetDate&&item.targetDate<today&&item.workStatus!=="done"&&item.workStatus!=="cancelled"?"mt-0.5 font-semibold text-danger":"mt-0.5"}>{day(item.targetDate)}</dd></div>
            <div><dt className="text-[11px] font-medium text-muted">PO / Permintaan</dt><dd className="mt-0.5 truncate">{item.poNumber || item.requestNumber || "-"}</dd></div>
            {item.workStatus==="done" ? <div className="col-span-2 border-t border-line">
              <dt className="text-[11px] font-medium text-muted">Penyelesaian</dt>
              <dd className="mt-0.5 text-xs font-bold">Terhubung ke Catat Ganti Part {item.eventId ? `#${item.eventId}` : ""}</dd>
            </div> : null}
            {item.workStatus==="cancelled" ? <div className="col-span-2 border-t border-line text-xs text-muted">Ditutup sebagai backlog dibatalkan</div> : null}
          </dl>
          </div>
          <CardActions>
            <Link to="/unit/$cn" params={{cn:item.cn}} className={buttonClass("secondary", { size: "sm" })}>Detail unit</Link>
            <RowAction kind="view" aria-label={`Lihat detail backlog ${item.cn}`} onClick={()=>setDetail(item.id)} />
          </CardActions>
        </li>)}
      </ul>:<EmptyState message={scope==="history" && !query ? "Belum ada riwayat backlog selesai atau dibatalkan." : "Tidak ada backlog yang sesuai filter."} />}
      <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-line bg-card px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4">
        <span className="text-xs tabular-nums text-muted">{(filtered.length ? (currentPage-1)*perPage+1 : 0).toLocaleString("id-ID")}–{Math.min(currentPage*perPage,filtered.length).toLocaleString("id-ID")} dari {filtered.length.toLocaleString("id-ID")} backlog</span>
        <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} onPage={setPage} onPerPage={(value)=>{setPerPage(value);setPage(1);}}/>
      </div>
    </section>
    <Modal open={creating} title="Tambah backlog part" onClose={()=>setCreating(false)} size="lg" description="Catat kebutuhan part per unit; bukan catatan penggantian aktual.">
      <div className="min-w-0 space-y-3">
        {error?<p role="alert" className="rounded-xl border border-danger/40 bg-danger-bg p-3 text-xs text-danger">{error}</p>:null}
        <SectionCard title="Unit dan part">
        <FormGrid>
          <Picker label="Unit" value={draft.cn} options={data.units.filter(u=>u.status==="Aktif").map(u=>({value:u.cn,label:u.cn,hint:u.model}))}
            onChange={v=>setDraft({...draft,cn:v})} placeholder="Cari unit..."/>
          <Picker label="Part" value={draft.component} options={data.components.filter(c=>c.status==="Aktif").map(c=>({value:c.nama,label:c.nama}))}
            onChange={v=>setDraft({...draft,component:v})} placeholder="Cari part..."/>
          <DropField label="Jenis backlog" value={draft.kind} onChange={v=>setDraft({...draft,kind:v as DraftCreate["kind"]})}
            options={[{value:"corrective",label:"Korektif · Rusak"},{value:"preventive",label:"Preventif · Terencana"}]}/>
          <DropField label="Prioritas" value={draft.priority} onChange={v=>setDraft({...draft,priority:v as DraftCreate["priority"]})}
            options={[{value:"normal",label:"Normal"},{value:"high",label:"Tinggi"},{value:"critical",label:"Kritis"}]}/>
        </FormGrid>
        </SectionCard>
        <SectionCard title="Jumlah dan jadwal">
        <FormGrid>
          <FieldLabel label="Qty kebutuhan"><Input type="number" min={1} max={100000} value={draft.qtyNeeded} onChange={e=>setDraft({...draft,qtyNeeded:Number(e.target.value)})}/></FieldLabel>
          <FieldLabel label="Satuan"><Input value={draft.unitName} maxLength={20} onChange={e=>setDraft({...draft,unitName:e.target.value})}/></FieldLabel>
          <DateField label="Tanggal kebutuhan" value={draft.requiredDate} onChange={v=>setDraft({...draft,requiredDate:v})}/>
          <DateField label="Target penggantian" value={draft.targetDate} onChange={v=>setDraft({...draft,targetDate:v})}/>
        </FormGrid>
        </SectionCard>
        <SectionCard title="Keterangan">
        <div className="space-y-3">
        <FieldLabel label="Problem / alasan"><Input value={draft.problem} maxLength={500} placeholder="Contoh: AC tidak dingin" onChange={e=>setDraft({...draft,problem:e.target.value})}/></FieldLabel>
        <FieldLabel label="PIC"><Input value={draft.pic} maxLength={120} onChange={e=>setDraft({...draft,pic:e.target.value})}/></FieldLabel>
        <FieldLabel label="Keterangan"><textarea className={textareaClass} value={draft.note} maxLength={1500} onChange={e=>setDraft({...draft,note:e.target.value})}/></FieldLabel>
        </div>
        </SectionCard>
        <DialogFooter><button type="button" className={btnSecondary} onClick={()=>setCreating(false)}>Batal</button><button className={btnPrimary} disabled={busy||!draft.cn||!draft.component||draft.qtyNeeded<=0} onClick={()=>void create()}>{busy?"Menyimpan…":"Simpan backlog"}</button></DialogFooter>
      </div>
    </Modal>
    <Modal open={current!==null} onClose={()=>setDetail(null)} title={current?`Backlog #${current.id} · ${current.cn}`:"Detail Backlog"} description={current?.component} size="lg">
      {current?<BacklogDetail key={current.id} item={current} admin={admin} site={site} events={data.events} history={history} router={router} onClose={()=>setDetail(null)}/>:null}
    </Modal>
  </div>;
}
function BacklogDetail({item,admin,site,events,history,router,onClose}:{
  item:Item;admin:boolean;site:string;events:ReturnType<typeof useSnapshot>["events"];
  history:Awaited<ReturnType<typeof listBacklogs>>["updates"];router:ReturnType<typeof useRouter>;onClose:()=>void;
}) {
  const [procurementStatus,setProcurementStatus]=useState<Item["procurementStatus"]>(item.procurementStatus);
  const [workStatus,setWorkStatus]=useState<Item["workStatus"]>(item.workStatus);
  const [priority,setPriority]=useState<Item["priority"]>(item.priority);
  const [targetDate,setTargetDate]=useState(item.targetDate||"");
  const [etaDate,setEtaDate]=useState(item.etaDate||"");
  const [requestNumber,setRequestNumber]=useState(item.requestNumber);
  const [poNumber,setPoNumber]=useState(item.poNumber);
  const [pic,setPic]=useState(item.pic);
  const [note,setNote]=useState(item.note);
  const [delta,setDelta]=useState(0);
  const [receiptNote,setReceiptNote]=useState("");
  const [eventId,setEventId]=useState(item.eventId?.toString()||"");
  const [reopening,setReopening]=useState(false);
  const [reason,setReason]=useState("");
  const [deleting,setDeleting]=useState(false);
  const [deleteConfirm,setDeleteConfirm]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const matches = events.filter(x=>x.jenis==="GANTI KOMPONEN"&&x.cn===item.cn&&x.komponen===item.component)
    .slice().sort((a,b)=>b.tanggal.localeCompare(a.tanggal)||b.id-a.id);
  const selectedReplacement = matches.find(x=>String(x.id)===eventId) ?? null;
  const editable = admin&&item.workStatus!=="done"&&item.workStatus!=="cancelled";
  const totalReceived = item.qtyReceived + delta;
  const effectiveProcurementStatus: Item["procurementStatus"] =
    totalReceived >= item.qtyNeeded ? "available" : totalReceived > 0 ? "partial" : procurementStatus;
  async function save() {
    if (busy) return;setBusy(true);setError("");
    try {
      const result=await updateBacklog({data:{site,id:item.id,procurementStatus:effectiveProcurementStatus,workStatus,priority,targetDate:targetDate||null,etaDate:etaDate||null,
        requestNumber,poNumber,pic,note,receivedDelta:delta,receiptNote,eventId:eventId?Number(eventId):null}});
      if (!result.ok){setError(result.message);return;}
      showToast("Progres backlog diperbarui.");onClose();await router.invalidate();
    } catch(e){setError(adminErrorMessage(e));showErrorToast("Gagal memperbarui backlog.");}
    finally{setBusy(false);}
  }
  async function reopen() {
    if(busy||reason.trim().length<3)return;
    setBusy(true);setError("");
    try {
      const result=await reopenBacklog({data:{site,id:item.id,reason:reason.trim()}});
      if(!result.ok){setError(result.message);return;}
      showToast("Penyelesaian dibatalkan. Backlog kembali aktif.");onClose();await router.invalidate();
    }catch(e){setError(adminErrorMessage(e));}finally{setBusy(false);}
  }
  async function remove() {
    if (busy || deleteConfirm !== `HAPUS ${item.id}`) return;
    setBusy(true);setError("");
    try {
      const result=await deleteBacklog({data:{site,id:item.id,confirmation:deleteConfirm}});
      if (!result.ok){setError(result.message);return;}
      showToast(`Backlog #${item.id} berhasil dihapus.`);onClose();await router.invalidate();
    } catch(e) {setError(adminErrorMessage(e));showErrorToast("Gagal menghapus backlog.");}
    finally {setBusy(false);}
  }
  return <div className="min-w-0 w-full max-w-full space-y-3 overflow-x-clip">
    <div className="flex flex-wrap gap-2">
      <Badge tone={item.kind==="corrective"?"warning":"info"}>{item.kind==="corrective"?"Korektif":"Preventif"}</Badge>
      <Badge tone={item.workStatus==="done"?"ok":"neutral"}>{workLabels[item.workStatus]}</Badge>
      <Badge tone={item.procurementStatus==="available"?"ok":"info"}>{procurementLabels[item.procurementStatus]}</Badge>
    </div>
    <div className="grid min-w-0 grid-cols-2 overflow-hidden rounded-xl border border-line text-xs [&>div]:min-w-0 [&>div]:border-line [&>div]:bg-soft/35 [&>div]:px-3 [&>div]:py-2.5 [&>div:nth-child(odd)]:border-r [&>div:not(:nth-last-child(-n+2))]:border-b [&_b]:break-words">
      <div><span className="block text-muted">Kebutuhan</span><b className="tabular-nums">{item.qtyNeeded.toLocaleString("id-ID")} {item.unitName}</b></div>
      <div><span className="block text-muted">Diterima</span><b className="tabular-nums">{item.qtyReceived.toLocaleString("id-ID")} {item.unitName}</b></div>
      <div><span className="block text-muted">Problem</span><b className="break-words">{item.problem||"-"}</b></div>
      <div><span className="block text-muted">Section</span><b>{item.section||"-"}</b></div>
      <div><span className="block text-muted">Tanggal kebutuhan</span><b>{day(item.requiredDate)}</b></div>
      <div><span className="block text-muted">Dibuat</span><b>{day(item.createdAt)}</b></div>
    </div>
    {error?<p role="alert" className="rounded-xl border border-danger/40 bg-danger-bg p-3 text-xs text-danger">{error}</p>:null}
    {editable?<div className="border-t border-line pt-3"><FormGrid>
      {totalReceived > 0 ? <div className="min-w-0 space-y-1.5">
        <span className="block text-xs font-medium text-muted">Status pengadaan</span>
        <div className="flex min-h-10 min-w-0 items-center gap-2 rounded-lg border border-line bg-soft/40 px-3">
          <Badge tone={procurementTone(effectiveProcurementStatus)}>{procurementLabels[effectiveProcurementStatus]}</Badge>
          <span className="min-w-0 text-xs text-muted">{totalReceived} / {item.qtyNeeded} {item.unitName}</span>
        </div>
        <p className="text-xs leading-relaxed text-muted">Status ditentukan otomatis dari jumlah part yang diterima.</p>
      </div> : <DropField label="Status pengadaan" value={procurementStatus} onChange={v=>setProcurementStatus(v as Item["procurementStatus"])}
        options={Object.entries(procurementLabels).filter(([value])=>value!=="partial"&&value!=="available").map(([value,label])=>({value,label}))}/>}
      <DropField label="Status pekerjaan" value={workStatus} onChange={v=>setWorkStatus(v as Item["workStatus"])}
        options={Object.entries(workLabels).map(([value,label])=>({value,label}))}/>
      <DropField label="Prioritas" value={priority} onChange={v=>setPriority(v as Item["priority"])}
        options={Object.entries(priorityLabels).map(([value,label])=>({value,label}))}/>
      <DateField label="Target penggantian" value={targetDate} onChange={setTargetDate}/>
      <DateField label="ETA part" value={etaDate} onChange={setEtaDate}/>
      <FieldLabel label="PIC"><Input value={pic} maxLength={120} onChange={e=>setPic(e.target.value)}/></FieldLabel>
      <FieldLabel label="Nomor permintaan"><Input value={requestNumber} maxLength={100} onChange={e=>setRequestNumber(e.target.value)}/></FieldLabel>
      <FieldLabel label="Nomor PO"><Input value={poNumber} maxLength={100} onChange={e=>setPoNumber(e.target.value)}/></FieldLabel>
      <FieldLabel label={`Terima part baru (sisa ${item.qtyNeeded-item.qtyReceived} ${item.unitName})`}><Input type="number" min={0} max={item.qtyNeeded-item.qtyReceived} value={delta} onChange={e=>setDelta(Number(e.target.value))}/><span className="mt-1 block text-xs leading-relaxed text-muted">Isi jumlah part yang benar-benar diterima. Status akan diperbarui otomatis.</span></FieldLabel>
      <FieldLabel label="Catatan penerimaan"><Input value={receiptNote} maxLength={400} onChange={e=>setReceiptNote(e.target.value)}/></FieldLabel>
      <div className="sm:col-span-2"><FieldLabel label="Keterangan"><textarea className={textareaClass} value={note} maxLength={1500} onChange={e=>setNote(e.target.value)}/></FieldLabel></div>
      {workStatus==="done" ? <div className="sm:col-span-2 space-y-2 rounded-xl border border-line bg-soft/40 p-3">
        <div>
          <h4 className="text-xs font-semibold text-ink">Catatan Penggantian (wajib)</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Pilih aktivitas Ganti Part yang benar-benar menyelesaikan backlog ini.
            Ini adalah riwayat dari menu Catat, bukan foto atau dokumen.
          </p>
        </div>
        {matches.length ? <DropField label="Riwayat penggantian unit dan part yang sesuai" value={eventId} onChange={setEventId}
          options={[{value:"",label:"Pilih catatan penggantian"},...matches.map(e=>({value:String(e.id),label:`${formatDate(e.tanggal)} · HM ${formatHm(e.hm)} · ${(e.mechanicNameDisplay ?? e.mechanicName)||"Mekanik belum dicatat"} · #${e.id}`}))]}/>
         : <p role="status" className="rounded-xl border border-line bg-card p-3 text-xs text-muted">
          Belum ada catatan Ganti Part untuk {item.component} pada unit {item.cn}.
          Catat penggantian aktual terlebih dahulu agar backlog dapat diselesaikan.
        </p>}
        {selectedReplacement ? <div className="rounded-xl border border-line bg-card p-3 text-xs">
          <p className="font-semibold text-ink">Riwayat terpilih</p>
          <p className="mt-1 text-muted">{formatDate(selectedReplacement.tanggal)} · HM {formatHm(selectedReplacement.hm)} · {selectedReplacement.problem||"Tanpa kerusakan"}</p>
          <p className="mt-0.5 text-muted">Mekanik: {(selectedReplacement.mechanicNameDisplay ?? selectedReplacement.mechanicName)||"Belum dicatat"}</p>
          <Link to="/input" search={{edit:selectedReplacement.id}} className="mt-2 inline-flex min-h-10 items-center text-xs font-semibold text-steel hover:underline" onClick={onClose}>
            Lihat catatan di menu Catat
          </Link>
        </div> : null}
        {admin ? <Link to="/input" search={{edit:undefined}} className="inline-flex min-h-10 items-center text-xs font-semibold text-steel hover:underline" onClick={onClose}>
          Buka Catat untuk mencatat penggantian baru
        </Link> : null}
        <p className="text-xs text-muted">Pastikan tanggal, HM, dan mekanik sesuai pekerjaan aktual sebelum menutup backlog.</p>
      </div> : null}
      </FormGrid>
      <DialogFooter><button type="button" className={btnSecondary} disabled={busy} onClick={onClose}>Batal</button><button className={btnPrimary} disabled={busy||delta<0||delta>item.qtyNeeded-item.qtyReceived||(workStatus==="done"&&!eventId)} onClick={()=>void save()}>{busy?"Menyimpan...":"Simpan Progres"}</button></DialogFooter>
    </div>:<div className="space-y-2">
      <p className="rounded-xl bg-soft p-3 text-xs text-muted">{admin?"Backlog sudah ditutup; data dan histori hanya dapat dilihat.":"Hanya Admin Site yang dapat mengubah backlog."}</p>
      {item.workStatus==="done" ? <div className="rounded-xl border border-line p-3 text-xs">
        <p className="font-semibold text-ink">Catatan penggantian yang menyelesaikan backlog</p>
        {selectedReplacement ? <>
          <p className="mt-1 text-muted">{formatDate(selectedReplacement.tanggal)} · HM {formatHm(selectedReplacement.hm)} · {selectedReplacement.komponen}</p>
          <p className="mt-1 text-muted">Mekanik: {(selectedReplacement.mechanicNameDisplay ?? selectedReplacement.mechanicName)||"Belum dicatat"}</p>
          <Link to="/input" search={{edit:selectedReplacement.id}} className="mt-2 inline-flex min-h-10 items-center font-semibold text-steel hover:underline" onClick={onClose}>Lihat riwayat di Catat</Link>
        </> : <p className="mt-1 text-muted">Referensi catatan penggantian tidak tersedia pada data yang ditampilkan.</p>}
      </div> : null}
    </div>}
    {admin && item.workStatus==="done" ? <div className="border-t border-line pt-3">
      {reopening ? <div className="space-y-2 rounded-xl border border-line bg-soft/35 p-3">
        <p className="text-sm font-semibold">Batalkan penyelesaian backlog?</p>
        <p className="text-xs text-muted">Backlog kembali aktif dan bukti penggantian dilepas. PO, penerimaan part dan seluruh riwayat tetap tersimpan. Catatan penggantian tidak dihapus.</p>
        <FieldLabel label="Alasan pembatalan"><textarea className={textareaClass} value={reason} maxLength={500} onChange={e=>setReason(e.target.value)} placeholder="Contoh: salah memilih catatan penggantian"/></FieldLabel>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={btnSecondary} disabled={busy} onClick={()=>{setReopening(false);setReason("");}}>Batal</button>
          <button type="button" className={btnPrimary} disabled={busy||reason.trim().length<3} onClick={()=>void reopen()}>{busy?"Memproses...":"Ya, Batalkan Penyelesaian"}</button>
        </div>
      </div>:<button type="button" className={btnSecondary} onClick={()=>setReopening(true)}>Batalkan Penyelesaian</button>}
    </div>:null}
    {admin && item.workStatus!=="done" ? <div className="border-t border-line pt-3">
      {deleting ? <div className="space-y-2 rounded-xl border border-danger bg-danger-bg/35 p-3">
        <p className="text-sm font-semibold text-danger">Hapus permanen Backlog #{item.id}?</p>
        <p className="text-xs text-muted">Kebutuhan part, progres pengadaan, dan riwayat backlog ini akan dihapus. Riwayat Ganti Part / HM di Catat tetap aman. Tindakan dicatat di Audit Log.</p>
        <label className="block space-y-1"><span className="text-xs font-medium">Ketik HAPUS {item.id} untuk konfirmasi</span>
          <Input value={deleteConfirm} onChange={e=>setDeleteConfirm(e.target.value)} autoComplete="off" placeholder={`HAPUS ${item.id}`}/>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={btnSecondary} disabled={busy} onClick={()=>{setDeleting(false);setDeleteConfirm("");}}>Batal</button>
          <button type="button" className={buttonClass("danger")} disabled={busy || deleteConfirm !== `HAPUS ${item.id}`} onClick={()=>void remove()}>
            {busy ? "Menghapus..." : "Ya, Hapus Permanen"}
          </button>
        </div>
      </div> : <button type="button" className={buttonClass("dangerSoft",{size:"sm"})} onClick={()=>setDeleting(true)}>
        <Trash2 className="h-3.5 w-3.5"/> Hapus Backlog
      </button>}
    </div> : null}
    <div className="border-t border-line pt-3"><h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Clock3 className="h-4 w-4 text-steel"/>Riwayat Progres</h3>
      {history.length?<ul className="space-y-2">{history.map(x=><li key={x.id} className="rounded-xl border border-line p-3 text-xs"><div className="flex flex-wrap justify-between gap-2"><b className="capitalize">{x.action}</b><span className="text-muted">{formatDate(x.at)}</span></div><p className="mt-1 text-muted">{x.detail} · {x.actor}</p></li>)}</ul>:<p className="text-xs text-muted">Tidak ada histori.</p>}
    </div>
  </div>;
}
