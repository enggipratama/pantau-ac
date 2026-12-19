import { useMemo, useState, type ReactNode } from "react";
import { RowAction } from "@/components/row-action";
import { EmptyState } from "@/components/empty-state";
import { DialogFooter } from "@/components/ui/dialog";
import { PageHeader } from "@/components/page-header";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ClipboardList, Plus, Search, PackageCheck, Truck, AlertTriangle, Clock3, Trash2, RotateCcw } from "lucide-react";
import { listBacklogs, createBacklog, updateBacklog, deleteBacklog, reopenBacklog } from "@/lib/backlog-api";
import { useIsAdmin, useSiteKode, useSnapshot, adminErrorMessage } from "@/lib/role";
import { pageTitle } from "@/lib/page-title";
import { Badge } from "@/components/ui/badge";
import { Modal, PaginationBar, Picker, Toolbar, CardActions, FormGrid } from "@/components/ui";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DatePicker } from "@/components/date-picker";

import { buttonClass } from "@/lib/button-style";
import { Input } from "@/components/ui/input";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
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
  new:"Baru", requested:"Diminta", ordered:"Dipesan",
  shipping:"Dikirim", partial:"Sebagian", available:"Tersedia",
};
const procurementFull: Record<Item["procurementStatus"], string> = {
  new:"Belum diproses", requested:"Menunggu permintaan", ordered:"Menunggu part / PO",
  shipping:"Dalam pengiriman", partial:"Diterima sebagian", available:"Part tersedia",
};
const workLabels: Record<Item["workStatus"], string> = {
  open:"Belum kerja",scheduled:"Terjadwal",done:"Selesai",cancelled:"Dibatalkan",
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
  return <div className="relative min-w-0">
    <DatePicker label={label} value={value} onChange={onChange}/>
    {value ? <button type="button" onClick={()=>onChange("")} aria-label={`Kosongkan ${label.toLowerCase()}`} title={`Kosongkan ${label.toLowerCase()}`} className="absolute right-0 top-0 inline-flex min-h-8 items-center rounded-lg px-2 text-xs font-medium leading-snug text-steel hover:underline">Kosongkan</button> : null}
  </div>;
}
const textareaClass = "min-h-[4.5rem] w-full min-w-0 resize-y rounded-lg border border-field bg-card px-3 py-2 text-base text-ink md:text-[13px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel";
const priorityTone = (p: Item["priority"]) => p==="critical"?"danger" as const:p==="high"?"warning" as const:"info" as const;
const workTone = (p: Item["workStatus"]) => p==="done"?"ok" as const:p==="cancelled"?"danger" as const:p==="scheduled"?"info" as const:"warning" as const;
const procurementTone = (p: Item["procurementStatus"]) => p==="available"?"ok" as const:p==="partial"?"warning" as const:p==="shipping"?"steel" as const:p==="ordered"?"prepare" as const:p==="requested"?"warning" as const:"info" as const;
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
  return <div className="min-w-0 space-y-3">
    <PageHeader icon={ClipboardList} eyebrow="Perawatan" title="Backlog Part"
      description={<>Kebutuhan part korektif &amp; preventif, dari minta sampai selesai.</>}
      actions={admin ? <button type="button" className={buttonClass("primary")} aria-label="Tambah backlog" title="Tambah backlog" onClick={()=>{setDraft(blank);setError("");setCreating(true);}}><Plus className="size-4 shrink-0" aria-hidden="true"/> Tambah backlog</button> : undefined} />
    <section className="grid grid-cols-2 items-stretch gap-2.5 sm:gap-3 lg:grid-cols-4" aria-label="Ringkasan backlog">
      <Summary title="Aktif" icon={ClipboardList} hint={`${active.filter(x=>x.workStatus==="scheduled").length.toLocaleString("id-ID")} terjadwal`} count={active.length}/>
      <Summary title="Menunggu part" icon={Truck} tone="prepare" hint={`dari ${active.length.toLocaleString("id-ID")} backlog aktif`} count={active.filter(x=>x.procurementStatus!=="available").length}/>
      <Summary title="Tersedia" icon={PackageCheck} tone="ok" hint="Siap dikerjakan" count={active.filter(x=>x.procurementStatus==="available").length}/>
      <Summary title="Lewat target" icon={AlertTriangle} tone="danger" hint="Target ganti sebelum hari ini" count={overdue.length}/>
    </section>
    <section className="min-w-0 space-y-3">
      <Tabs value={scope} onValueChange={value=>{setScope(value as "active" | "history" | "all");setLateOnly(false);resetPage();}}>
        <TabsList className="grid w-full grid-cols-3" aria-label="Kelompok backlog">
          <TabsTrigger value="active" className="min-h-11 whitespace-normal break-words leading-tight md:min-h-10">Aktif ({active.length.toLocaleString("id-ID")})</TabsTrigger>
          <TabsTrigger value="history" className="min-h-11 whitespace-normal break-words leading-tight md:min-h-10">Riwayat ({closed.length.toLocaleString("id-ID")})</TabsTrigger>
          <TabsTrigger value="all" className="min-h-11 whitespace-normal break-words leading-tight md:min-h-10">Semua ({items.length.toLocaleString("id-ID")})</TabsTrigger>
        </TabsList>
      </Tabs>
      {scope === "history" ? (
        <p className="text-[13px] tabular-nums text-muted">
          <span className="font-semibold text-ink">{completed.length.toLocaleString("id-ID")} selesai</span> · {(closed.length - completed.length).toLocaleString("id-ID")} dibatalkan
        </p>
      ) : null}
      <div className="sticky top-16 z-30 min-w-0 rounded-2xl border border-line bg-card p-3 shadow-[0_10px_20px_-16px_rgb(0_0_0/0.45)] before:absolute before:inset-x-0 before:-top-8 before:h-8 before:bg-bg before:content-[''] lg:top-[65px]">
        <Toolbar className="lg:items-end lg:[&>div:last-child]:grid-flow-row lg:[&>div:last-child]:grid-cols-[minmax(0,12rem)_minmax(0,12rem)_minmax(0,9.5rem)] [&_button]:whitespace-nowrap"
          search={
            <div className="min-w-0">
              <label htmlFor="backlog-cari" className="mb-1 block text-[13px] font-medium leading-snug text-ink">Cari backlog</label>
              <span className="relative block min-w-0">
                <Search className="absolute left-3 top-1/2 size-4 shrink-0 -translate-y-1/2 text-muted" aria-hidden="true"/>
                <Input id="backlog-cari" value={query} onChange={e=>{setQuery(e.target.value);resetPage();}} placeholder="Cari unit, part, PO, atau PIC" className="pl-9"/>
              </span>
            </div>
          }
          filters={<>
            <div className="min-w-0">
              <DropField label="Jenis" value={kind} onChange={(v)=>{setKind(v);resetPage();}} options={[
                {value:"all",label:"Semua jenis"},{value:"corrective",label:"Korektif"},{value:"preventive",label:"Preventif"},
              ]}/>
            </div>
            {scope!=="history" ? <label className={`flex min-h-11 w-full min-w-0 cursor-pointer items-center justify-start gap-2 self-end rounded-lg border px-2.5 text-[13px] font-medium md:min-h-10 ${lateOnly ? "border-steel bg-soft text-steel" : "border-line text-muted"}`}>
              <input type="checkbox" className="size-5 shrink-0 accent-steel" checked={lateOnly} onChange={e=>{setLateOnly(e.target.checked);resetPage();}}/>
              <span className="min-w-0 break-words leading-snug">Hanya lewat target</span>
            </label> : null}
          </>}
          actions={
            <div className={scope!=="history" ? "col-span-2 min-w-0 self-end lg:col-span-1" : "min-w-0 self-end"}>
              <button type="button" className={btnSecondary+" min-w-0 w-full px-2"} aria-label="Atur ulang filter backlog" title="Atur ulang semua filter"
                onClick={()=>{setQuery("");setKind("all");setLateOnly(false);resetPage();}}>
                <RotateCcw className="size-4 shrink-0" aria-hidden="true"/> Atur ulang
              </button>
            </div>
          }
        />
      </div>
      {shown.length ? <ul className="grid min-w-0 grid-cols-1 items-stretch gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-4">
        {shown.map((item)=><li key={item.id} className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card">
          <div className="min-w-0 flex-1 p-3">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="break-all font-mono text-xs font-bold text-steel">{item.cn}</div>
              <div className="mt-1 break-words text-[15px] font-semibold leading-snug">{item.component}</div>
              <div className="mt-0.5 break-words text-xs leading-relaxed text-muted">{item.model || "Unit"} · {item.section || "Tanpa section"}</div>
            </div>
            <Badge className="shrink-0" tone={priorityTone(item.priority)} title={`Prioritas ${priorityLabels[item.priority]}`}><span className="whitespace-nowrap">{priorityLabels[item.priority]}</span></Badge>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <Badge className="shrink-0" tone={workTone(item.workStatus)} title={workLabels[item.workStatus]}><span className="whitespace-nowrap">{workLabels[item.workStatus]}</span></Badge>
            <Badge className="shrink-0" tone={procurementTone(item.procurementStatus)} title={procurementFull[item.procurementStatus]}><span className="whitespace-nowrap">{procurementLabels[item.procurementStatus]}</span></Badge>
            <Badge className="shrink-0" tone={item.kind==="corrective"?"warning":"info"}><span className="whitespace-nowrap">{item.kind==="corrective"?"Korektif":"Preventif"}</span></Badge>
          </div>
          <dl className="mt-2.5 grid grid-cols-2 overflow-hidden rounded-xl border border-line text-xs [&>div]:min-w-0 [&>div]:border-line [&>div]:px-2.5 [&>div]:py-2 sm:[&>div]:px-3 [&>div:nth-child(odd)]:border-r [&>div:nth-child(-n+2)]:border-b">
            <div><dt className="text-[11px] font-medium text-muted">Butuh</dt><dd className="mt-0.5 break-words text-sm font-bold tabular-nums" title={`${item.qtyNeeded.toLocaleString("id-ID")} ${item.unitName}`}>{item.qtyNeeded.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">{item.unitName}</span></dd></div>
            <div><dt className="text-[11px] font-medium text-muted">Diterima</dt><dd className={`mt-0.5 break-words text-sm font-bold tabular-nums ${item.qtyNeeded>0&&item.qtyReceived>=item.qtyNeeded?"text-ok":item.qtyReceived>0?"text-prepare":"text-ink"}`} title={`${item.qtyReceived.toLocaleString("id-ID")} ${item.unitName}`}>{item.qtyReceived.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">{item.unitName}</span></dd></div>
            <div><dt className="text-[11px] font-medium text-muted">Target</dt><dd className={item.targetDate&&item.targetDate<today&&item.workStatus!=="done"&&item.workStatus!=="cancelled"?"mt-0.5 break-words font-bold tabular-nums text-danger":"mt-0.5 break-words tabular-nums"}>{day(item.targetDate)}</dd></div>
            <div><dt className="text-[11px] font-medium text-muted">PO / Minta</dt><dd className="mt-0.5 break-all">{item.poNumber || item.requestNumber || "-"}</dd></div>
            {item.workStatus==="done" ? <div className=" border-t border-line">
              <dt className="text-[11px] font-medium text-muted">Penyelesaian</dt>
              <dd className="mt-0.5 break-words text-xs font-bold text-ok">Catat Ganti Part {item.eventId ? `#${item.eventId}` : ""}</dd>
            </div> : null}
            {item.workStatus==="cancelled" ? <div className=" border-t border-line text-xs font-medium text-danger">Dibatalkan</div> : null}
          </dl>
          {item.problem || item.pic ? <p className="mt-2.5 break-words text-xs leading-relaxed text-muted">{[item.problem, item.pic ? `PIC: ${item.pic}` : ""].filter(Boolean).join(" · ")}</p> : null}
          </div>
          <CardActions>
            <Link to="/unit/$cn" params={{cn:item.cn}} className={buttonClass("secondary")} aria-label={`Detail unit ${item.cn}`} title={`Detail unit ${item.cn}`}>Detail unit</Link>
            <RowAction kind="view" aria-label={`Lihat detail backlog ${item.cn}`} onClick={()=>setDetail(item.id)} />
          </CardActions>
        </li>)}
      </ul>:<div className="flex min-h-[38dvh] min-w-0 items-center [&>*]:w-full"><EmptyState message={query || kind!=="all" || lateOnly ? "Tidak ada backlog yang sesuai filter." : scope==="history" ? "Belum ada riwayat backlog selesai atau dibatalkan." : admin ? "Belum ada backlog. Gunakan tombol Tambah backlog di atas untuk membuat yang pertama." : "Belum ada backlog pada site ini."} action={query || kind!=="all" || lateOnly ? {label:"Atur ulang filter",onClick:()=>{setQuery("");setKind("all");setLateOnly(false);resetPage();}} : undefined} /></div>}
      <PaginationBar className="rounded-2xl border border-line bg-card" total={filtered.length} start={filtered.length ? (currentPage-1)*perPage+1 : 0} end={Math.min(currentPage*perPage,filtered.length)} noun="backlog" page={currentPage} pageCount={pageCount} perPage={perPage} sizes={[10,20,50]} onPage={setPage} onPerPage={(value)=>{setPerPage(value);setPage(1);}} />
    </section>
    <Modal open={creating} title="Tambah backlog" onClose={()=>setCreating(false)} size="lg" description="Kebutuhan part per unit, bukan catatan ganti aktual.">
      <div className="min-w-0 space-y-3">
        {error?<p role="alert" className="w-full rounded-xl border border-danger/40 bg-danger-bg px-3 py-2.5 text-xs text-danger">{error}</p>:null}
        <section aria-label="Unit dan part" className="min-w-0"><h3 className="mb-2.5 text-[15px] font-semibold leading-snug text-ink">Unit dan part</h3>
        <FormGrid>
          <Picker label="Unit" value={draft.cn} options={data.units.filter(u=>u.status==="Aktif").map(u=>({value:u.cn,label:u.cn,hint:u.model}))}
            onChange={v=>setDraft({...draft,cn:v})} placeholder="Cari unit..."/>
          <Picker label="Part" value={draft.component} options={data.components.filter(c=>c.status==="Aktif").map(c=>({value:c.nama,label:c.nama}))}
            onChange={v=>setDraft({...draft,component:v})} placeholder="Cari part..."/>
          <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:contents">
            <DropField label="Jenis" value={draft.kind} onChange={v=>setDraft({...draft,kind:v as DraftCreate["kind"]})}
              options={[{value:"corrective",label:"Korektif · Rusak"},{value:"preventive",label:"Preventif · Terencana"}]}/>
            <DropField label="Prioritas" value={draft.priority} onChange={v=>setDraft({...draft,priority:v as DraftCreate["priority"]})}
              options={[{value:"normal",label:"Normal"},{value:"high",label:"Tinggi"},{value:"critical",label:"Kritis"}]}/>
          </div>
        </FormGrid>
        </section>
        <section aria-label="Jumlah dan jadwal" className="min-w-0 border-t border-line pt-3"><h3 className="mb-2.5 text-[15px] font-semibold leading-snug text-ink">Jumlah dan jadwal</h3>
        <FormGrid className="grid-cols-2 gap-2.5">
          <FieldLabel label="Jumlah butuh"><Input type="number" min={1} max={100000} value={draft.qtyNeeded} onChange={e=>setDraft({...draft,qtyNeeded:Number(e.target.value)})}/></FieldLabel>
          <FieldLabel label="Satuan"><Input value={draft.unitName} maxLength={20} onChange={e=>setDraft({...draft,unitName:e.target.value})}/></FieldLabel>
          <DateField label="Tanggal butuh" value={draft.requiredDate} onChange={v=>setDraft({...draft,requiredDate:v})}/>
          <DateField label="Target ganti" value={draft.targetDate} onChange={v=>setDraft({...draft,targetDate:v})}/>
        </FormGrid>
        </section>
        <section aria-label="Keterangan" className="min-w-0 border-t border-line pt-3"><h3 className="mb-2.5 text-[15px] font-semibold leading-snug text-ink">Keterangan</h3>
        <div className="space-y-3">
        <FormGrid className="grid-cols-2 gap-2.5">
        <FieldLabel label="Problem"><Input value={draft.problem} maxLength={500} placeholder="Contoh: AC tidak dingin" onChange={e=>setDraft({...draft,problem:e.target.value})}/></FieldLabel>
        <FieldLabel label="PIC"><Input value={draft.pic} maxLength={120} onChange={e=>setDraft({...draft,pic:e.target.value})}/></FieldLabel>
        </FormGrid>
        <FieldLabel label="Keterangan"><textarea className={textareaClass} value={draft.note} maxLength={1500} onChange={e=>setDraft({...draft,note:e.target.value})}/></FieldLabel>
        </div>
        </section>
        {!busy && (!draft.cn || !draft.component || draft.qtyNeeded <= 0) ? (
          <p className="text-[13px] leading-relaxed text-muted" role="status">
            Lengkapi dulu: {[!draft.cn ? "unit" : null, !draft.component ? "part" : null, draft.qtyNeeded <= 0 ? "jumlah butuh lebih dari 0" : null].filter(Boolean).join(", ")}.
          </p>
        ) : null}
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
    <div className="flex flex-wrap gap-1.5">
      <Badge className="shrink-0" tone={item.kind==="corrective"?"warning":"info"}><span className="whitespace-nowrap">{item.kind==="corrective"?"Korektif":"Preventif"}</span></Badge>
      <Badge className="shrink-0" tone={workTone(item.workStatus)} title={workLabels[item.workStatus]}><span className="whitespace-nowrap">{workLabels[item.workStatus]}</span></Badge>
      <Badge className="shrink-0" tone={procurementTone(item.procurementStatus)} title={procurementFull[item.procurementStatus]}><span className="whitespace-nowrap">{procurementLabels[item.procurementStatus]}</span></Badge>
      <Badge className="shrink-0" tone={priorityTone(item.priority)} title={`Prioritas ${priorityLabels[item.priority]}`}><span className="whitespace-nowrap">{priorityLabels[item.priority]}</span></Badge>
    </div>
    <dl className="grid min-w-0 grid-cols-2 overflow-hidden rounded-xl border border-line text-xs [&>div]:min-w-0 [&>div]:border-line [&>div]:bg-soft/35 [&>div]:px-2.5 [&>div]:py-2 sm:[&>div]:px-3 [&>div:nth-child(odd)]:border-r [&>div:not(:nth-last-child(-n+2))]:border-b [&_dd]:break-words [&_dd]:font-semibold">
      <div><dt className="block text-[11px] font-medium text-muted">Butuh</dt><dd className="block break-words tabular-nums" title={`${item.qtyNeeded.toLocaleString("id-ID")} ${item.unitName}`}>{item.qtyNeeded.toLocaleString("id-ID")} {item.unitName}</dd></div>
      <div><dt className="block text-[11px] font-medium text-muted">Diterima</dt><dd className={`block break-words tabular-nums ${item.qtyNeeded>0&&item.qtyReceived>=item.qtyNeeded?"text-ok":item.qtyReceived>0?"text-prepare":""}`} title={`${item.qtyReceived.toLocaleString("id-ID")} ${item.unitName}`}>{item.qtyReceived.toLocaleString("id-ID")} {item.unitName}</dd></div>
      <div><dt className="block text-[11px] font-medium text-muted">Problem</dt><dd className="break-words">{item.problem||"-"}</dd></div>
      <div><dt className="block text-[11px] font-medium text-muted">Section</dt><dd className="block break-words">{item.section||"-"}</dd></div>
      <div><dt className="block text-[11px] font-medium text-muted">Tanggal butuh</dt><dd className="block break-words tabular-nums">{day(item.requiredDate)}</dd></div>
      <div><dt className="block text-[11px] font-medium text-muted">Dibuat</dt><dd className="block break-words tabular-nums">{day(item.createdAt)}</dd></div>
    </dl>
    {error?<p role="alert" className="w-full rounded-xl border border-danger/40 bg-danger-bg px-3 py-2.5 text-xs text-danger">{error}</p>:null}
    {editable?<div className="border-t border-line pt-3"><FormGrid>
      {totalReceived > 0 ? <div className="min-w-0 space-y-1.5">
        <span className="block text-[13px] font-medium text-ink">Pengadaan</span>
        <div className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-line bg-soft/40 px-3 md:min-h-10">
          <Badge className="shrink-0" tone={procurementTone(effectiveProcurementStatus)} title={procurementFull[effectiveProcurementStatus]}><span className="whitespace-nowrap">{procurementLabels[effectiveProcurementStatus]}</span></Badge>
          <span className="min-w-0 break-words text-xs font-semibold tabular-nums text-ink">{totalReceived} / {item.qtyNeeded} {item.unitName}</span>
        </div>
        <p className="text-xs leading-relaxed text-muted">Otomatis dari jumlah diterima.</p>
      </div> : <DropField label="Pengadaan" value={procurementStatus} onChange={v=>setProcurementStatus(v as Item["procurementStatus"])}
        options={Object.entries(procurementLabels).filter(([value])=>value!=="partial"&&value!=="available").map(([value,label])=>({value,label}))}/>}
      <DropField label="Pekerjaan" value={workStatus} onChange={v=>setWorkStatus(v as Item["workStatus"])}
        options={Object.entries(workLabels).map(([value,label])=>({value,label}))}/>
      <DropField label="Prioritas" value={priority} onChange={v=>setPriority(v as Item["priority"])}
        options={Object.entries(priorityLabels).map(([value,label])=>({value,label}))}/>
      <DateField label="Target ganti" value={targetDate} onChange={setTargetDate}/>
      <DateField label="ETA part" value={etaDate} onChange={setEtaDate}/>
      <FieldLabel label="PIC"><Input value={pic} maxLength={120} onChange={e=>setPic(e.target.value)}/></FieldLabel>
      <FieldLabel label="No. minta"><Input value={requestNumber} maxLength={100} onChange={e=>setRequestNumber(e.target.value)}/></FieldLabel>
      <FieldLabel label="No. PO"><Input value={poNumber} maxLength={100} onChange={e=>setPoNumber(e.target.value)}/></FieldLabel>
      <FieldLabel label={`Terima baru (sisa ${item.qtyNeeded-item.qtyReceived} ${item.unitName})`}><Input type="number" min={0} max={item.qtyNeeded-item.qtyReceived} value={delta} onChange={e=>setDelta(Number(e.target.value))}/><span className="mt-1 block text-xs leading-relaxed text-muted">Jumlah yang benar-benar diterima.</span></FieldLabel>
      <FieldLabel label="Catatan terima"><Input value={receiptNote} maxLength={400} onChange={e=>setReceiptNote(e.target.value)}/></FieldLabel>
      <div className="sm:"><FieldLabel label="Keterangan"><textarea className={textareaClass} value={note} maxLength={1500} onChange={e=>setNote(e.target.value)}/></FieldLabel></div>
      {workStatus==="done" ? <div className="space-y-2 border-y border-line py-2.5">
        <div>
          <h4 className="text-[13px] font-semibold text-ink">Catatan ganti (wajib)</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted">Pilih riwayat Ganti Part dari menu Catat yang menyelesaikan backlog ini.</p>
        </div>
        {matches.length ? <DropField label="Riwayat ganti" value={eventId} onChange={setEventId}
          options={[{value:"",label:"Pilih catatan ganti"},...matches.map(e=>({value:String(e.id),label:`${formatDate(e.tanggal)} · HM ${formatHm(e.hm)} · ${(e.mechanicNameDisplay ?? e.mechanicName)||"Mekanik belum dicatat"} · #${e.id}`}))]}/>
         : <p role="status" className="border-y border-line py-2.5 text-xs text-muted">
          Belum ada Ganti Part untuk {item.component} di {item.cn}. Catat dulu di menu Catat.
        </p>}
        {selectedReplacement ? <div className="border-y border-line py-2.5 text-xs">
          <p className="font-semibold text-ink">Terpilih</p>
          <p className="mt-1 text-muted">{formatDate(selectedReplacement.tanggal)} · HM {formatHm(selectedReplacement.hm)} · {selectedReplacement.problem||"Tanpa kerusakan"}</p>
          <p className="mt-0.5 text-muted">Mekanik: {(selectedReplacement.mechanicNameDisplay ?? selectedReplacement.mechanicName)||"Belum dicatat"}</p>
          <Link to="/input" search={{edit:selectedReplacement.id}} className="mt-1 inline-flex min-h-11 items-center text-[13px] font-semibold text-steel hover:underline md:min-h-10" onClick={onClose}>
            Lihat di Catat
          </Link>
        </div> : null}
        {admin ? <Link to="/input" search={{edit:undefined}} className="inline-flex min-h-11 items-center text-[13px] font-semibold text-steel hover:underline md:min-h-10" onClick={onClose}>
          Catat ganti baru
        </Link> : null}
        <p className="text-xs text-muted">Cek tanggal, HM, dan mekanik sebelum tutup backlog.</p>
      </div> : null}
      </FormGrid>
      {!busy && workStatus==="done" && !eventId ? <p className="mt-2 text-[13px] leading-relaxed text-muted" role="status">Pilih catatan ganti dulu sebelum menandai selesai.</p> : null}
      <DialogFooter><button type="button" className={btnSecondary} disabled={busy} onClick={onClose}>Batal</button><button className={btnPrimary} disabled={busy||delta<0||delta>item.qtyNeeded-item.qtyReceived||(workStatus==="done"&&!eventId)} onClick={()=>void save()}>{busy?"Menyimpan…":"Simpan"}</button></DialogFooter>
    </div>:<div className="space-y-2">
      <p className="border-y border-line py-2.5 text-xs text-muted">{admin?"Sudah ditutup. Hanya bisa dilihat.":"Hanya admin site yang bisa mengubah."}</p>
      {item.workStatus==="done" ? <div className="border-y border-line py-2.5 text-xs">
        <p className="font-semibold text-ink">Catatan ganti penyelesai</p>
        {selectedReplacement ? <>
          <p className="mt-1 text-muted">{formatDate(selectedReplacement.tanggal)} · HM {formatHm(selectedReplacement.hm)} · {selectedReplacement.komponen}</p>
          <p className="mt-1 text-muted">Mekanik: {(selectedReplacement.mechanicNameDisplay ?? selectedReplacement.mechanicName)||"Belum dicatat"}</p>
          <Link to="/input" search={{edit:selectedReplacement.id}} className="mt-1 inline-flex min-h-11 items-center font-semibold text-steel hover:underline md:min-h-10" onClick={onClose}>Lihat di Catat</Link>
        </> : <p className="mt-1 text-muted">Referensi catatan ganti tidak tersedia.</p>}
      </div> : null}
    </div>}
    {admin && item.workStatus==="done" ? <div className="border-t border-line pt-3">
      {reopening ? <div className="space-y-2 border-y border-line py-3">
        <p className="text-sm font-semibold">Batalkan penyelesaian?</p>
        <p className="text-xs leading-relaxed text-muted">Backlog aktif lagi, bukti ganti dilepas. PO, penerimaan, dan riwayat tetap tersimpan.</p>
        <FieldLabel label="Alasan"><textarea className={textareaClass} value={reason} maxLength={500} onChange={e=>setReason(e.target.value)} placeholder="Contoh: salah pilih catatan ganti"/></FieldLabel>
        <div className="grid grid-cols-2 gap-2 [&_button]:h-full [&_button]:min-h-11 [&_button]:w-full [&_button]:justify-center [&_button]:whitespace-normal md:[&_button]:min-h-10">
          <button type="button" className={btnSecondary} disabled={busy} onClick={()=>{setReopening(false);setReason("");}}>Batal</button>
          <button type="button" className={btnPrimary} aria-label="Ya, batalkan penyelesaian" title="Ya, batalkan penyelesaian" disabled={busy||reason.trim().length<3} onClick={()=>void reopen()}>{busy?"Memproses…":"Ya, batalkan penyelesaian"}</button>
        </div>
      </div>:<button type="button" className={btnSecondary+" justify-center"} onClick={()=>setReopening(true)}>Batalkan penyelesaian</button>}
    </div>:null}
    {admin && item.workStatus!=="done" ? <div className="border-t border-line pt-3">
      {deleting ? <div className="space-y-2 border-y border-danger py-3">
        <p className="text-sm font-semibold text-danger">Hapus Backlog #{item.id}?</p>
        <p className="text-xs leading-relaxed text-muted">Backlog dan riwayatnya dihapus permanen. Riwayat Catat tetap aman. Tercatat di audit log.</p>
        <label className="block space-y-1"><span className="text-xs font-medium">Ketik HAPUS {item.id} untuk konfirmasi</span>
          <Input value={deleteConfirm} onChange={e=>setDeleteConfirm(e.target.value)} autoComplete="off" placeholder={`HAPUS ${item.id}`}/>
        </label>
        <div className="grid grid-cols-2 gap-2 [&_button]:h-full [&_button]:min-h-11 [&_button]:w-full [&_button]:justify-center [&_button]:whitespace-normal md:[&_button]:min-h-10">
          <button type="button" className={btnSecondary} disabled={busy} onClick={()=>{setDeleting(false);setDeleteConfirm("");}}>Batal</button>
          <button type="button" className={buttonClass("danger")} aria-label="Ya, hapus permanen" title="Ya, hapus permanen" disabled={busy || deleteConfirm !== `HAPUS ${item.id}`} onClick={()=>void remove()}>
            {busy ? "Menghapus…" : "Ya, hapus permanen"}
          </button>
        </div>
      </div> : <button type="button" className={buttonClass("dangerSoft",{size:"sm"})+" justify-center"} aria-label={`Hapus backlog ${item.id}`} title={`Hapus backlog ${item.id}`} onClick={()=>setDeleting(true)}>
        <Trash2 className="size-4 shrink-0" aria-hidden="true"/> Hapus backlog
      </button>}
    </div> : null}
    <div className="border-t border-line pt-3"><h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Clock3 className="size-4 shrink-0 text-steel" aria-hidden="true"/>Riwayat</h3>
      {history.length?<ul className="space-y-2">{history.map(x=><li key={x.id} className="min-w-0 border-b border-line/70 py-2.5 text-xs"><div className="flex min-w-0 flex-wrap justify-between gap-2"><b className="min-w-0 break-words capitalize">{x.action}</b><span className="shrink-0 tabular-nums text-muted">{formatDate(x.at)}</span></div><p className="mt-1 break-words text-muted">{x.detail} · {x.actor}</p></li>)}</ul>:<p className="text-xs text-muted">Tidak ada riwayat.</p>}
    </div>
  </div>;
}
