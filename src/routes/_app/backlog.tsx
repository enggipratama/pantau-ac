import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { BacklogHistoricalConfirmation } from "@/components/backlog-historical-confirmation";
import { syncAfterMutation } from "@/lib/mutation-sync";
import { backlogDate as day, backlogDeleteConfirmed, requiredDateFields, backlogQuantity, backlogCreateIssue, backlogProgressIssue, backlogTargetIssue, backlogWitaDay, backlogEvidenceChronologyIssue, isBacklogHistoricalEvidence } from "@/lib/backlog-rules";
import { useCardPagination } from "@/lib/use-card-pagination";
import { CompactRecordGrid } from "@/components/compact-record-grid";
import { useMemo, useState } from "react";
import { RowAction } from "@/components/row-action";
import { DialogFooter } from "@/components/ui/dialog";
import { PageHeader } from "@/components/page-header";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ClipboardList, Plus, Search, PackageCheck, Truck, AlertTriangle, Clock3, Trash2 } from "lucide-react";
import { listBacklogs, createBacklog, updateBacklog, deleteBacklog, reopenBacklog } from "@/lib/backlog-api";
import { useIsAdmin, useSiteKode, useSnapshot, adminErrorMessage } from "@/lib/role";
import { pageTitle } from "@/lib/page-title";
import { Badge, BadgeGroup } from "@/components/ui/badge";
import { PRIORITY_BADGE_TONE, WORK_BADGE_TONE, PROCUREMENT_BADGE_TONE } from "@/lib/badge-semantics";
import { Modal, Picker, Toolbar, CardActions, FormGrid, Field } from "@/components/ui";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DatePicker } from "@/components/date-picker";

import { buttonClass } from "@/lib/button-style";
import { Input } from "@/components/ui/input";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { PageControls } from "@/components/ui/page-controls";
import { showErrorToast } from "@/lib/toast";
import { formatDate, formatHm } from "@/lib/format";
import { SectionMultiPicker, matchesSections, sectionOf, sectionOptions } from "@/components/section-filter";
import { EmptyState } from "@/components/empty-state";
import { displayPartName } from "@/components/part-card";

export const Route = createFileRoute("/_app/backlog")({
  validateSearch: (search: Record<string, unknown>) => ({
    unit: typeof search.unit === "string" && search.unit.length <= 40 ? search.unit : undefined,
    part: typeof search.part === "string" && search.part.length <= 120 ? search.part : undefined,
    section: typeof search.section === "string" && search.section.trim() ? search.section : undefined,
    create: search.create === "1" || search.create === 1 ? 1 as const : undefined,
    ...(search.source==="catat"?{source:"catat" as const}:{}),
  }),
  head: ({ matches }) => pageTitle(matches, "Backlog Part"),
  loader: {staleReloadMode:"blocking",handler:async ({ context }) => context.app.active ? listBacklogs({ data: { site: context.app.active.kode } }) : { siteCode:null,items: [], updates: [] }},
  component: BacklogPage,
});

type Item = Awaited<ReturnType<typeof listBacklogs>>["items"][number];
type DraftCreate = {
  cn: string; component: string; kind: "corrective" | "preventive"; problem: string;
  note: string; qtyNeeded: string; unitName: string; priority: "normal" | "high" | "critical";
  targetDate: string; requiredDate: string; pic: string;
};
const blank: DraftCreate = {cn:"",component:"",kind:"corrective",problem:"",note:"",qtyNeeded:"1",unitName:"pcs",priority:"normal",targetDate:"",requiredDate:"",pic:""};
const procurementLabels: Record<Item["procurementStatus"], string> = {
  new:"Belum diproses", requested:"Part diminta", ordered:"Part dipesan",
  shipping:"Dalam pengiriman", partial:"Diterima sebagian", available:"Part tersedia",
};
const procurementFull: Record<Item["procurementStatus"], string> = {
  new:"Belum diproses", requested:"Permintaan part sudah dicatat", ordered:"Part sudah dipesan",
  shipping:"Dalam pengiriman", partial:"Diterima sebagian", available:"Part tersedia",
};
const workLabels: Record<Item["workStatus"], string> = {
  open:"Belum dikerjakan",scheduled:"Terjadwal",done:"Selesai",cancelled:"Dibatalkan",
};
const priorityLabels: Record<Item["priority"], string> = {normal:"Normal",high:"Tinggi",critical:"Kritis"};

type Option = { value: string; label: string };
/** All Backlog dropdowns use the same searchable menu, trigger, labels, and placeholder. */
function DropField({label,value,onChange,options}: {label:string;value:string;onChange:(next:string)=>void;options:Option[]}) {
  return <Picker label={label} value={value} onChange={onChange} options={options}
    placeholder={`Cari ${label.toLowerCase()}`}/>;
}
function DateField({label,value,onChange,min,invalid}: {label:string;value:string;onChange:(date:string)=>void;min?:string;invalid?:boolean}) {
  return <DatePicker label={label} value={value} onChange={onChange} min={min} invalid={invalid} clearable/>;
}
const priorityTone = (p: Item["priority"]) => PRIORITY_BADGE_TONE[p];
const workTone = (p: Item["workStatus"]) => WORK_BADGE_TONE[p];
const procurementTone = (p: Item["procurementStatus"]) => PROCUREMENT_BADGE_TONE[p];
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
  const navigate = useNavigate({from:"/backlog"});
  const selectedSections = useMemo(()=>search.section?.split(",").map(s=>s.trim()).filter(Boolean)??[],[search.section]);
  const setSelectedSections = (sections:string[]) => navigate({search:prev=>({...prev,section:sections.join(",")||undefined}),replace:true});
  const [page,setPage] = useState(1);
  const {gridRef,perPage,setPerPage,sizes} = useCardPagination([10,20,50],setPage);
  const [creating,setCreating] = useState(Boolean(admin&&search.create));
  const [detail,setDetail] = useState<number|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [draft,setDraft] = useState<DraftCreate>({...blank, cn:search.unit ?? "", component:search.part ?? "", kind:search.part&&search.source!=="catat"?"preventive":"corrective"});
  const current = items.find((item) => item.id === detail) || null;
  const today = data.today;
  const sectionItems = items.filter((x) => matchesSections(sectionOf(x), selectedSections));
  const active = sectionItems.filter((x) => x.workStatus === "open" || x.workStatus === "scheduled");
  const overdue = active.filter((x) => x.targetDate && x.targetDate < today);
  const closed = sectionItems.filter(x => x.workStatus === "done" || x.workStatus === "cancelled");
  const completed = sectionItems.filter(x => x.workStatus === "done");
  const filtered = useMemo(() => items.filter((x) => {
    if (scope === "active" && (x.workStatus === "done" || x.workStatus === "cancelled")) return false;
    if (scope === "history" && x.workStatus !== "done" && x.workStatus !== "cancelled") return false;
    if (lateOnly && !(x.targetDate && x.targetDate < today && x.workStatus !== "done" && x.workStatus !== "cancelled")) return false;
    if (kind !== "all" && x.kind !== kind) return false;
    if (!matchesSections(sectionOf(x), selectedSections)) return false;
    const q = query.trim().toLowerCase();
    return !q || [x.cn,x.component,x.problem,x.pic,x.model,x.section,x.poNumber,x.requestNumber].join(" ").toLowerCase().includes(q);
  }),[items,scope,lateOnly,kind,query,today,selectedSections]);
  const pageCount = Math.max(1,Math.ceil(filtered.length/perPage));
  const currentPage = Math.min(page,pageCount);
  const shown = filtered.slice((currentPage-1)*perPage,currentPage*perPage);
  const resetPage = () => setPage(1);
  const history = updates.filter((x) => x.backlogId === detail);
  const qtyNeeded=backlogQuantity(draft.qtyNeeded,1);
  const createIssue=backlogCreateIssue(draft,today);
  const createTargetIssue=backlogTargetIssue(draft.targetDate,today);
  async function create() {
    if (busy) return;
    if(createIssue||qtyNeeded===null){setError(createIssue??"Jumlah dibutuhkan tidak valid.");return;}
    setBusy(true);setError("");
    try {
      const result = await createBacklog({data:{site,...draft,qtyNeeded,targetDate:draft.targetDate || null,requiredDate:draft.requiredDate || null}});
      if (!result.ok) {setError(result.message);return;}
      setCreating(false);setDraft(blank);resetPage();await syncAfterMutation(router,"Backlog dibuat.");
    } catch(e) {setError(adminErrorMessage(e));}
    finally {setBusy(false);}
  }
  return <div className="min-w-0 space-y-2">
    <PageHeader icon={ClipboardList} title="Backlog Part"
      description={<>Site: <strong className="font-semibold text-ink">{data.site.nama}</strong> · Kebutuhan part hingga pekerjaan selesai.</>}
      actions={admin && items.length > 0 ? <button type="button" className={buttonClass("primary")} aria-label="Tambah backlog" title="Tambah backlog" onClick={()=>{setDraft(blank);setError("");setCreating(true);}}><Plus className="size-4 shrink-0" aria-hidden="true"/> Tambah backlog</button> : undefined} />
    {items.length ? <section className="equal-card-grid grid grid-cols-2 items-stretch gap-2 lg:grid-cols-4" aria-label="Ringkasan backlog">
      <Summary title="Backlog aktif" icon={ClipboardList} hint="Belum selesai · Section terpilih" count={active.length}/>
      <Summary title="Backlog menunggu part" icon={Truck} tone="prepare" hint="Status pengadaan belum lengkap" count={active.filter(x=>x.procurementStatus!=="available").length}/>
      <Summary title="Backlog dengan part tersedia" icon={PackageCheck} tone="ok" hint="Pengadaan ditandai tersedia" count={active.filter(x=>x.procurementStatus==="available").length}/>
      <Summary title="Backlog lewat tenggat" icon={AlertTriangle} tone="danger" hint="Tanggal target pekerjaan terlewat" count={overdue.length}/>
    </section> : null}
    <section className="min-w-0 space-y-2">
      {items.length ? <>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Tabs value={scope} onValueChange={value=>{setScope(value as "active" | "history" | "all");setLateOnly(false);resetPage();}} className="min-w-0 flex-1 basis-72">
        <TabsList className="grid w-full grid-cols-3" aria-label="Kelompok backlog">
          <TabsTrigger value="active">Belum selesai ({active.length})</TabsTrigger>
          <TabsTrigger value="history">Riwayat ({closed.length})</TabsTrigger>
          <TabsTrigger value="all">Semua ({sectionItems.length})</TabsTrigger>
        </TabsList>
      </Tabs>
      </div>
      <div className="sticky top-[6.75rem] shadow-[0_8px_16px_-12px_rgb(0_0_0/0.35)] z-30 min-w-0 rounded-2xl border border-line bg-card p-2.5 sm:p-3 md:top-[3.75rem] lg:static">
        <Toolbar
          search={
            <label className="relative block min-w-0">
              <Search className="absolute left-3 top-1/2 size-4 shrink-0 -translate-y-1/2 text-muted" aria-hidden="true"/>
              <Input value={query} onChange={e=>{setQuery(e.target.value);resetPage();}} placeholder="Cari unit, part, atau PIC…" aria-label="Cari backlog" className="pl-9"/>
            </label>
          }
          filters={<>
            {scope!=="history" ? <label className={`flex h-9 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-lg border px-2.5 text-[13px] font-medium md:h-8 ${lateOnly ? "border-steel bg-soft text-steel" : "border-line text-muted"}`}>
              <Checkbox checked={lateOnly} onChange={e=>{setLateOnly(e.target.checked);resetPage();}}/>
              <span className="whitespace-nowrap">Lewat tanggal target</span>
            </label> : null}
            <div className="min-w-0 [&_[data-slot=field]]:space-y-0 [&_[data-slot=field-label]]:sr-only [&_button]:w-full">
              <SectionMultiPicker value={selectedSections} options={sectionOptions([...items, ...data.units])} onChange={(v)=>{setSelectedSections(v);resetPage();}} />
            </div>
            <div className="min-w-0 [&_[data-slot=field]]:space-y-0 [&_[data-slot=field-label]]:sr-only [&_button]:w-full">
              <DropField label="Jenis" value={kind} onChange={(v)=>{setKind(v);resetPage();}} options={[
                {value:"all",label:"Semua jenis"},{value:"corrective",label:"Korektif"},{value:"preventive",label:"Preventif"},
              ]}/>
            </div>
          </>}
        />
      </div>
      </> : null}
      {shown.length ? <CompactRecordGrid as="ul" className="gap-2" gridRef={gridRef}>
        {shown.map((item)=>{const completion=item.eventId==null?undefined:data.events.find(e=>e.id===item.eventId);return <li key={item.id} className="relative flex h-auto min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl border border-line bg-card transition-colors ui-interactive focus-within:border-steel"><button type="button" aria-label={`Lihat detail backlog ${item.cn}`} onClick={()=>setDetail(item.id)} className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" />
          <div className="pointer-events-none relative z-[1] min-w-0 p-2.5 sm:p-3">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="truncate font-mono text-xs font-bold text-steel" title={item.cn}>{item.cn}</div>
              <div className="mt-1 truncate text-[15px] font-semibold leading-snug" title={item.component}>{displayPartName(item.component)}</div>
              <div className="mt-0.5 truncate text-xs text-muted" title={`${item.model || "Unit"} · ${item.section || "Tanpa Section"}`}>{item.model || "Unit"} · {item.section || "Tanpa Section"}</div>
            </div>
            <Badge className="shrink-0" tone={priorityTone(item.priority)} title={`Prioritas ${priorityLabels[item.priority]}`}><span className="truncate">{priorityLabels[item.priority]}</span></Badge>
          </div>
          <BadgeGroup className="mt-1.5">
            <Badge className="shrink-0" tone={workTone(item.workStatus)} title={workLabels[item.workStatus]}><span className="truncate">{workLabels[item.workStatus]}</span></Badge>
            <Badge className="shrink-0" tone={procurementTone(item.procurementStatus)} title={procurementFull[item.procurementStatus]}><span className="truncate">{procurementLabels[item.procurementStatus]}</span></Badge>
            <Badge className="shrink-0" tone={item.kind==="corrective"?"danger":"scheduled"}><span className="truncate">{item.kind==="corrective"?"Korektif":"Preventif"}</span></Badge>
          </BadgeGroup>
          <dl className="mt-1.5 grid grid-cols-2 gap-1.5">
            <div className="fact-tile"><dt>Jumlah dibutuhkan</dt><dd className="truncate" title={`${item.qtyNeeded.toLocaleString("id-ID")} ${item.unitName}`}>{item.qtyNeeded.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">{item.unitName}</span></dd></div>
            <div className="fact-tile"><dt>Sudah diterima</dt><dd className={`truncate ${item.qtyNeeded>0&&item.qtyReceived>=item.qtyNeeded?"text-ok":item.qtyReceived>0?"text-prepare":"text-ink"}`} title={`${item.qtyReceived.toLocaleString("id-ID")} ${item.unitName}`}>{item.qtyReceived.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">{item.unitName}</span></dd></div>
            <div className="fact-tile"><dt>Tanggal target ganti</dt><dd className={item.targetDate&&item.targetDate<today&&item.workStatus!=="done"&&item.workStatus!=="cancelled"?"truncate text-danger":"truncate"} title={day(item.targetDate)}>{day(item.targetDate)}</dd></div>
            <div className="fact-tile"><dt>Part dibutuhkan</dt><dd className="truncate tabular-nums">{day(item.requiredDate)}</dd></div>
            <div className="fact-tile"><dt>Perkiraan part tiba</dt><dd className="truncate tabular-nums">{day(item.etaDate)}</dd></div>
            <div className="fact-tile"><dt>Nomor PO / permintaan</dt><dd className="truncate" title={item.poNumber || item.requestNumber || "-"}>{item.poNumber || item.requestNumber || "-"}</dd></div>
            <div className="fact-tile"><dt>Dibuat</dt><dd className="truncate tabular-nums">{day(item.createdAt)}</dd></div>
            <div className="fact-tile"><dt>Jenis pekerjaan</dt><dd className="truncate" title={item.problem||"Belum diisi"}>{item.problem||"Belum diisi"}</dd></div>
            {item.workStatus==="done"||item.workStatus==="cancelled" ? <div className="fact-tile col-span-2"><dt>{item.workStatus==="done"?"Tanggal ganti aktual":"Penyelesaian"}</dt><dd className="break-words" title={item.eventId?`Catatan #${item.eventId}`:undefined}>{item.workStatus==="done"?(completion?`${formatDate(completion.tanggal)} · ${completion.hm==null?"HM kosong":formatHm(completion.hm)+" HM"}`:"Catatan ganti tidak tersedia"):"Dibatalkan"}</dd></div> : null}
          </dl>
          </div>
          <CardActions className="relative z-[2] mt-auto items-center justify-between [&_a]:!w-auto [&_button]:!w-auto">
            <span className="min-w-0 flex-1 truncate text-xs text-muted" title={`PIC: ${item.pic||"belum diisi"}`}>PIC: {item.pic || "belum diisi"}</span>
            <Link to="/unit/$cn" params={{cn:item.cn}} className={buttonClass("secondary", { size: "sm" })} aria-label={`Lihat unit ${item.cn}`} title={`Lihat unit ${item.cn}`}>Lihat unit</Link>
          </CardActions>
        </li>;})}
      </CompactRecordGrid>:
      <div className="rounded-2xl border border-line bg-card p-2.5 sm:p-3">
        {items.length === 0 ? (
          <EmptyState compact icon={ClipboardList} title="Belum ada backlog."
            message="Part dibutuhkan, dari diminta sampai selesai."
            action={admin ? { label: "Tambah backlog", onClick: () => { setDraft(blank); setError(""); setCreating(true); } } : undefined} />
        ) : scope === "history" && !query && kind === "all" && !selectedSections.length ? (
          <EmptyState compact icon={ClipboardList} title="Belum ada riwayat backlog."
            message="Yang selesai/dibatalkan muncul di sini." />
        ) : (
          <EmptyState compact icon={Search} title="0 backlog sesuai filter."
            message={`Dari ${items.length.toLocaleString("id-ID")} backlog tercatat.`}
            action={{ label: "Atur ulang filter", onClick: () => { setQuery(""); setKind("all"); setLateOnly(false); setSelectedSections([]); setScope("active"); resetPage(); } }} />
        )}
      </div>}
      {filtered.length ? <div className="grid min-w-0 grid-cols-1 sm:grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 p-2.5 sm:p-3 [&_[data-slot=page-controls]]:w-full [&_[data-slot=page-controls]]:justify-end rounded-2xl border border-line bg-card">
        <span className="text-xs tabular-nums text-muted">{((currentPage-1)*perPage+1).toLocaleString("id-ID")}–{Math.min(currentPage*perPage,filtered.length).toLocaleString("id-ID")} dari {filtered.length.toLocaleString("id-ID")} backlog</span>
        <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} sizes={sizes} noun="Kartu" onPage={setPage} onPerPage={(value)=>{setPerPage(value);setPage(1);}}/>
      </div> : null}
    </section>
    <Modal open={admin&&creating} title="Tambah backlog" dirty={JSON.stringify(draft)!==JSON.stringify({...blank,cn:search.unit??"",component:search.part??"",kind:search.part&&search.source!=="catat"?"preventive":"corrective"})} onClose={()=>setCreating(false)} size="lg" description="Kebutuhan part per unit, bukan catatan ganti.">
      <div className="min-w-0 space-y-2">
        {error?<p role="alert" className="w-full rounded-xl border border-danger/40 bg-danger-bg px-2.5 py-1.5 text-xs text-danger">{error}</p>:null}
        <section className="min-w-0"><h3 className="mb-1.5 text-[13px] font-semibold text-ink">Unit dan part</h3>
        <FormGrid>
          <Picker label="Unit *" value={draft.cn} options={data.units.filter(u=>u.status==="Aktif").map(u=>({value:u.cn,label:u.cn,hint:u.model}))}
            onChange={v=>setDraft({...draft,cn:v})} placeholder="Cari unit"/>
          <Picker label="Part *" value={draft.component} options={data.components.filter(c=>c.status==="Aktif").map(c=>({value:c.nama,label:c.nama}))}
            onChange={v=>setDraft({...draft,component:v})} placeholder="Cari part"/>
          <DropField label="Tipe backlog *" value={draft.kind} onChange={v=>setDraft({...draft,kind:v as DraftCreate["kind"]})}
            options={[{value:"corrective",label:"Korektif · Rusak"},{value:"preventive",label:"Preventif · Terencana"}]}/>
          <DropField label="Prioritas *" value={draft.priority} onChange={v=>setDraft({...draft,priority:v as DraftCreate["priority"]})}
            options={[{value:"normal",label:"Normal"},{value:"high",label:"Tinggi"},{value:"critical",label:"Kritis"}]}/>
        </FormGrid>
        </section>
        <section className="min-w-0"><h3 className="mb-1.5 text-[13px] font-semibold text-ink">Jumlah dan jadwal</h3>
        <FormGrid>
          <Field label="Jumlah dibutuhkan *"><Input type="text" inputMode="numeric" required aria-invalid={qtyNeeded===null||undefined} value={draft.qtyNeeded} onChange={e=>setDraft({...draft,qtyNeeded:e.target.value})}/><span className={`block text-xs ${qtyNeeded===null?"text-danger":"text-muted"}`}>Bilangan bulat 1–100.000.</span></Field>
          <Field label="Satuan *"><Input required aria-invalid={!draft.unitName.trim()||undefined} value={draft.unitName} maxLength={20} onChange={e=>setDraft({...draft,unitName:e.target.value})}/>{!draft.unitName.trim()?<span className="block text-xs text-danger">Satuan wajib diisi.</span>:null}</Field>
          <DateField label="Tanggal part dibutuhkan" value={draft.requiredDate} onChange={v=>setDraft(d=>({...d,...requiredDateFields(d.requiredDate,d.targetDate,v)}))}/>
          <div className="min-w-0 space-y-1"><DateField label="Tanggal target ganti" value={draft.targetDate} onChange={v=>setDraft({...draft,targetDate:v})} min={today} invalid={Boolean(createTargetIssue)}/>{createTargetIssue?<p role="alert" className="text-xs text-danger">{createTargetIssue}</p>:null}</div>
        </FormGrid>
        </section>
        <section className="min-w-0"><h3 className="mb-1.5 text-[13px] font-semibold text-ink">Keterangan</h3>
        <div className="space-y-2">
        <Field label="Jenis pekerjaan"><Input value={draft.problem} maxLength={500} placeholder="Contoh: PS 250 atau AC tidak dingin" onChange={e=>setDraft({...draft,problem:e.target.value})}/></Field>
        <Field label="PIC (penanggung jawab) *"><Input required aria-invalid={!draft.pic.trim()||undefined} value={draft.pic} maxLength={120} placeholder="Nama penanggung jawab" onChange={e=>setDraft({...draft,pic:e.target.value})}/><span className="block text-xs leading-relaxed text-muted">Wajib: yang mengurus backlog ini.</span></Field>
        <Field label="Keterangan"><Textarea value={draft.note} maxLength={1500} onChange={e=>setDraft({...draft,note:e.target.value})}/></Field>
        </div>
        </section>
        <DialogFooter><button type="button" className={btnSecondary} onClick={()=>setCreating(false)}>Batal</button><button className={btnPrimary} disabled={busy||Boolean(createIssue)} title={createIssue??undefined} onClick={()=>void create()}>{busy?"Menyimpan…":"Simpan backlog"}</button></DialogFooter>
      </div>
    </Modal>
    <Modal open={current!==null} onClose={()=>setDetail(null)} title={current?`Backlog #${current.id} · ${current.cn}`:"Detail Backlog"} description={current ? displayPartName(current.component) : undefined} size="lg">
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
  const [delta,setDelta]=useState("0");
  const [receiptNote,setReceiptNote]=useState("");
  const [completionReason,setCompletionReason]=useState("");
  const [historicalConfirmed,setHistoricalConfirmed]=useState(false);
  const [historicalReason,setHistoricalReason]=useState("");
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
  const remainingReceipt=item.qtyNeeded-item.qtyReceived;
  const receivedDelta=backlogQuantity(delta,0,remainingReceipt);
  const totalReceived = item.qtyReceived + (receivedDelta??0);
  const creationDay=backlogWitaDay(item.createdAt);
  const targetIssue=backlogTargetIssue(targetDate,creationDay,item.targetDate);
  const legacyTarget=Boolean(targetDate&&targetDate===item.targetDate&&targetDate<creationDay);
  const effectiveProcurementStatus: Item["procurementStatus"] =
    totalReceived >= item.qtyNeeded ? "available" : totalReceived > 0 ? "partial" : procurementStatus;
  const poRequired=effectiveProcurementStatus==="ordered";
  const explanationRequired=workStatus==="done"&&totalReceived<item.qtyNeeded;
  const progressIssue=backlogProgressIssue({pic,receivedDelta:delta,qtyNeeded:item.qtyNeeded,qtyReceived:item.qtyReceived,
    procurementStatus:effectiveProcurementStatus,poNumber,workStatus,completionReason,targetDate,creationDay,previousTarget:item.targetDate});
  const historicalEvidence=Boolean(selectedReplacement&&isBacklogHistoricalEvidence(selectedReplacement.tanggal,creationDay));
  const evidenceChronologyIssue=selectedReplacement?backlogEvidenceChronologyIssue(selectedReplacement.tanggal,creationDay,{confirmed:historicalConfirmed,reason:historicalReason}):null;
  const saveIssue=progressIssue??(workStatus==="done"?(!selectedReplacement?"Pilih catatan ganti untuk menyelesaikan backlog.":evidenceChronologyIssue):null);
  async function save() {
    if (busy) return;
    if(saveIssue||receivedDelta===null){setError(saveIssue??"Jumlah diterima tidak valid.");return;}
    setBusy(true);setError("");
    try {
      const result=await updateBacklog({data:{site,id:item.id,procurementStatus:effectiveProcurementStatus,workStatus,priority,targetDate:targetDate||null,etaDate:etaDate||null,
        requestNumber,poNumber,pic,note,receivedDelta,receiptNote,eventId:eventId?Number(eventId):null,completionReason:explanationRequired?completionReason:"",historicalConfirmed:workStatus==="done"&&historicalEvidence&&historicalConfirmed,historicalReason:workStatus==="done"&&historicalEvidence?historicalReason:""}});
      if (!result.ok){setError(result.message);return;}
      onClose();await syncAfterMutation(router,"Progres backlog diperbarui.");
    } catch(e){setError(adminErrorMessage(e));showErrorToast("Gagal memperbarui backlog.");}
    finally{setBusy(false);}
  }
  async function reopen() {
    if(busy||reason.trim().length<3)return;
    setBusy(true);setError("");
    try {
      const result=await reopenBacklog({data:{site,id:item.id,reason:reason.trim()}});
      if(!result.ok){setError(result.message);return;}
      onClose();await syncAfterMutation(router,"Backlog aktif lagi.");
    }catch(e){setError(adminErrorMessage(e));}finally{setBusy(false);}
  }
  async function remove() {
    if (busy || !backlogDeleteConfirmed(deleteConfirm)) return;
    setBusy(true);setError("");
    try {
      const result=await deleteBacklog({data:{site,id:item.id,confirmation:deleteConfirm}});
      if (!result.ok){setError(result.message);return;}
      onClose();await syncAfterMutation(router,`Backlog #${item.id} berhasil dihapus.`);
    } catch(e) {setError(adminErrorMessage(e));showErrorToast("Gagal menghapus backlog.");}
    finally {setBusy(false);}
  }
  return <div className="min-w-0 w-full max-w-full space-y-2 overflow-x-clip">
    <BadgeGroup>
      <Badge className="shrink-0" tone={item.kind==="corrective"?"danger":"scheduled"}><span className="truncate">{item.kind==="corrective"?"Korektif":"Preventif"}</span></Badge>
      <Badge className="shrink-0" tone={workTone(item.workStatus)} title={workLabels[item.workStatus]}><span className="truncate">{workLabels[item.workStatus]}</span></Badge>
      <Badge className="shrink-0" tone={procurementTone(item.procurementStatus)} title={procurementFull[item.procurementStatus]}><span className="truncate">{procurementLabels[item.procurementStatus]}</span></Badge>
      <Badge className="shrink-0" tone={priorityTone(item.priority)} title={`Prioritas ${priorityLabels[item.priority]}`}><span className="truncate">{priorityLabels[item.priority]}</span></Badge>
    </BadgeGroup>
    <dl className="summary-facts-grid gap-1.5">
      <div className="fact-tile"><dt>Jumlah dibutuhkan</dt><dd className="truncate tabular-nums" title={`${item.qtyNeeded.toLocaleString("id-ID")} ${item.unitName}`}>{item.qtyNeeded.toLocaleString("id-ID")} {item.unitName}</dd></div>
      <div className="fact-tile"><dt>Sudah diterima</dt><dd className={`truncate tabular-nums ${item.qtyNeeded>0&&item.qtyReceived>=item.qtyNeeded?"text-ok":item.qtyReceived>0?"text-prepare":""}`} title={`${item.qtyReceived.toLocaleString("id-ID")} ${item.unitName}`}>{item.qtyReceived.toLocaleString("id-ID")} {item.unitName}</dd></div>
      <div className="fact-tile" data-popup-wide><dt>Jenis pekerjaan</dt><dd className="line-clamp-2 break-words" title={item.problem||"-"}>{item.problem||"-"}</dd></div>
      <div className="fact-tile"><dt>Section</dt><dd className="truncate" title={item.section||"-"}>{item.section||"-"}</dd></div>
      <div className="fact-tile"><dt>Tanggal part dibutuhkan</dt><dd className="truncate tabular-nums">{day(item.requiredDate)}</dd></div>
      <div className="fact-tile"><dt>Dibuat</dt><dd className="truncate tabular-nums">{day(item.createdAt)}</dd></div>
      {!editable?<><div className="fact-tile"><dt>Tanggal target ganti</dt><dd>{day(item.targetDate)}</dd></div><div className="fact-tile"><dt>Perkiraan part tiba</dt><dd>{day(item.etaDate)}</dd></div><div className="fact-tile" data-popup-wide><dt>PIC</dt><dd className="detail-value">{item.pic||"Belum diisi"}</dd></div><div className="fact-tile" data-popup-wide><dt>PO / permintaan</dt><dd className="detail-value">{item.poNumber||item.requestNumber||"Belum diisi"}</dd></div></>:null}
    </dl>
    {error?<p role="alert" className="w-full rounded-xl border border-danger/40 bg-danger-bg px-2.5 py-1.5 text-xs text-danger">{error}</p>:null}
    {editable?<div className="border-t border-line pt-2"><FormGrid>
      {totalReceived > 0 ? <div className="min-w-0 space-y-1.5">
        <span className="block text-[13px] font-medium text-ink">Pengadaan</span>
        <div className="flex min-h-9 min-w-0 items-center gap-2 rounded-xl border border-line bg-soft/50 px-2.5 md:min-h-8">
          <Badge className="shrink-0" tone={procurementTone(effectiveProcurementStatus)} title={procurementFull[effectiveProcurementStatus]}><span className="truncate">{procurementLabels[effectiveProcurementStatus]}</span></Badge>
          <span className="min-w-0 truncate text-xs font-semibold tabular-nums text-ink">{totalReceived} / {item.qtyNeeded} {item.unitName}</span>
        </div>
        <p className="text-xs leading-relaxed text-muted">Dari jumlah diterima.</p>
      </div> : <DropField label="Pengadaan *" value={procurementStatus} onChange={v=>setProcurementStatus(v as Item["procurementStatus"])}
        options={Object.entries(procurementLabels).filter(([value])=>value!=="partial"&&value!=="available").map(([value,label])=>({value,label}))}/>}
      <DropField label="Pekerjaan *" value={workStatus} onChange={v=>setWorkStatus(v as Item["workStatus"])}
        options={Object.entries(workLabels).map(([value,label])=>({value,label}))}/>
      <DropField label="Prioritas *" value={priority} onChange={v=>setPriority(v as Item["priority"])}
        options={Object.entries(priorityLabels).map(([value,label])=>({value,label}))}/>
      <div className="min-w-0 space-y-1"><DateField label="Tanggal target ganti" value={targetDate} onChange={setTargetDate} min={creationDay} invalid={Boolean(targetIssue)}/>{targetIssue?<p role="alert" className="text-xs text-danger">{targetIssue}</p>:legacyTarget?<p className="text-xs text-prepare">Tanggal lama sebelum backlog dibuat; dapat dipertahankan atau diperbaiki.</p>:null}</div>
      <DateField label="Perkiraan part tiba" value={etaDate} onChange={setEtaDate}/>
      <Field label="PIC (penanggung jawab) *"><Input required aria-invalid={!pic.trim()||undefined} value={pic} maxLength={120} placeholder="Nama penanggung jawab" onChange={e=>setPic(e.target.value)}/>{pic.trim()?null:<span className="block text-xs leading-relaxed text-muted">Wajib diisi.</span>}</Field>
      <Field label="Nomor permintaan"><Input value={requestNumber} maxLength={100} onChange={e=>setRequestNumber(e.target.value)}/></Field>
      <Field label={poRequired?"Nomor PO *":"Nomor PO"}><Input required={poRequired} aria-invalid={poRequired&&!poNumber.trim()||undefined} value={poNumber} maxLength={100} onChange={e=>setPoNumber(e.target.value)}/>{poRequired&&!poNumber.trim()?<span className="block text-xs text-danger">Wajib saat part dipesan.</span>:null}</Field>
      <Field label={`Terima baru * (sisa ${remainingReceipt} ${item.unitName})`}><Input type="text" inputMode="numeric" required aria-invalid={receivedDelta===null||undefined} value={delta} onChange={e=>setDelta(e.target.value)}/><span className={`mt-1 block text-xs ${receivedDelta===null?"text-danger":"text-muted"}`}>Bilangan bulat 0–{remainingReceipt}. Total setelah diterima: {totalReceived}/{item.qtyNeeded} {item.unitName}.</span></Field>
      <Field label="Catatan terima"><Input value={receiptNote} maxLength={400} onChange={e=>setReceiptNote(e.target.value)}/></Field>
      <div className="sm:col-span-2"><Field label="Keterangan"><Textarea value={note} maxLength={1500} onChange={e=>setNote(e.target.value)}/></Field></div>
      {workStatus==="done" ? <div className="space-y-1.5 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 sm:col-span-2">
        <div>
          <h4 className="text-[13px] font-semibold text-ink">Bukti ganti part (wajib)</h4>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">Pilih catatan Ganti Part yang menyelesaikan kebutuhan ini.</p>
        </div>
        {matches.length ? <DropField label="Riwayat ganti *" value={eventId} onChange={v=>{setEventId(v);setHistoricalConfirmed(false);setHistoricalReason("");}}
          options={[{value:"",label:"Pilih catatan ganti"},...matches.map(e=>({value:String(e.id),label:`${formatDate(e.tanggal)}${isBacklogHistoricalEvidence(e.tanggal,creationDay)?" · Historis":""} · HM ${formatHm(e.hm)} · ${(e.mechanicNameDisplay ?? e.mechanicName)||"Mekanik belum dicatat"} · #${e.id}`}))]}/>
         : <p role="status" className="rounded-xl border border-line bg-card px-2.5 py-1.5 text-xs text-muted">
          0 Ganti Part untuk {item.component} di {item.cn} — catat di Catat dulu.
        </p>}
        {selectedReplacement ? <div className="rounded-xl border border-line bg-card px-2.5 py-1.5 text-xs">
          <p className="font-semibold text-ink">Terpilih</p>
          <p className="mt-1 text-muted">{formatDate(selectedReplacement.tanggal)} · HM {formatHm(selectedReplacement.hm)} · {selectedReplacement.problem||"Jenis pekerjaan belum diisi"}</p>
          <p className="mt-0.5 text-muted">Mekanik: {(selectedReplacement.mechanicNameDisplay ?? selectedReplacement.mechanicName)||"Belum dicatat"}</p>
          <Link to="/input" search={{edit:selectedReplacement.id}} className="mt-1 inline-flex min-h-9 items-center text-xs font-semibold text-steel hover:underline" onClick={onClose}>
            Lihat di Catat
          </Link>
        </div> : null}
        {admin ? <Link to="/input" search={{edit:undefined}} className="inline-flex min-h-9 items-center text-xs font-semibold text-steel hover:underline" onClick={onClose}>
          Catat ganti baru
        </Link> : null}
        {selectedReplacement&&historicalEvidence?<BacklogHistoricalConfirmation eventDate={selectedReplacement.tanggal} createdAt={item.createdAt} confirmed={historicalConfirmed} reason={historicalReason} onConfirmed={setHistoricalConfirmed} onReason={setHistoricalReason}/>:null}
        <p className="text-xs text-muted">Cek tanggal, HM, mekanik dulu.</p>
        {explanationRequired?<div className="space-y-1 rounded-lg border border-line bg-card p-2">
          <p className="text-xs text-prepare">Diterima {totalReceived}/{item.qtyNeeded} {item.unitName}. Penyelesaian tidak mengubah jumlah penerimaan.</p>
          <Field label="Alasan penyelesaian *"><Textarea required aria-invalid={completionReason.trim().length<3||undefined} maxLength={500} value={completionReason} onChange={e=>setCompletionReason(e.target.value)} placeholder="Contoh: part dari stok lain"/></Field>
        </div>:null}
      </div> : null}
      </FormGrid>
      <DialogFooter><button type="button" className={btnSecondary} disabled={busy} onClick={onClose}>Batal</button><button className={btnPrimary} disabled={busy||Boolean(saveIssue)} title={saveIssue??undefined} onClick={()=>void save()}>{busy?"Menyimpan…":"Simpan backlog"}</button></DialogFooter>
    </div>:<div className="space-y-2">
      <p className="rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 text-xs text-muted">{admin?"Sudah ditutup. Hanya bisa dilihat.":"Hanya admin site yang bisa mengubah."}</p>
      {item.workStatus==="done" ? <div className="rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 text-xs">
        <p className="font-semibold text-ink">Bukti ganti part</p>
        {selectedReplacement ? <>
          <p className="mt-1 text-muted">{formatDate(selectedReplacement.tanggal)} · HM {formatHm(selectedReplacement.hm)} · {selectedReplacement.komponen}</p>
          <p className="mt-1 text-muted">Mekanik: {(selectedReplacement.mechanicNameDisplay ?? selectedReplacement.mechanicName)||"Belum dicatat"}</p>
          {historicalEvidence?<p className="mt-1 text-prepare">Bukti sebelum backlog dibuat. Lihat alasan historis pada riwayat, jika tersedia.</p>:null}
          <Link to="/input" search={{edit:selectedReplacement.id}} className="mt-1 inline-flex min-h-9 items-center font-semibold text-steel hover:underline" onClick={onClose}>Lihat di Catat</Link>
        </> : <p className="mt-0.5 text-muted">Catatan ganti terkait tidak ditemukan.</p>}
      </div> : null}
    </div>}
    {admin && item.workStatus==="done" ? <div className="border-t border-line pt-2">
      {reopening ? <div className="space-y-1.5 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
        <p className="text-sm font-semibold">Batalkan penyelesaian?</p>
        <p className="text-xs leading-relaxed text-muted">Backlog aktif lagi; PO & riwayat tetap.</p>
        <Field label="Alasan"><Textarea value={reason} maxLength={500} onChange={e=>setReason(e.target.value)} placeholder="Contoh: salah pilih catatan ganti"/></Field>
        <div className="grid grid-cols-2 gap-1.5 [&_button]:min-h-9 [&_button]:w-full [&_button]:justify-center md:[&_button]:min-h-8">
          <button type="button" className={btnSecondary} disabled={busy} onClick={()=>{setReopening(false);setReason("");}}>Batal</button>
          <button type="button" className={btnPrimary} aria-label="Ya, batalkan penyelesaian" title="Ya, batalkan penyelesaian" disabled={busy||reason.trim().length<3} onClick={()=>void reopen()}>{busy?"Memproses…":"Ya, batalkan"}</button>
        </div>
      </div>:<button type="button" className={btnSecondary+" justify-center"} onClick={()=>setReopening(true)}>Batalkan penyelesaian</button>}
    </div>:null}
    {admin && item.workStatus!=="done" && item.workStatus!=="cancelled" ? <div className="border-t border-line pt-2">
      {deleting ? <div className="space-y-1.5 rounded-xl border border-danger bg-danger-bg/35 px-2.5 py-1.5">
        <p className="text-sm font-semibold text-danger">Hapus Backlog #{item.id}?</p>
        <p className="text-xs leading-relaxed text-muted">Dihapus permanen; riwayat Catat tetap aman.</p>
        <label className="block space-y-1"><span className="text-xs font-medium">Ketik HAPUS untuk menghapus backlog #{item.id}</span>
          <Input value={deleteConfirm} onChange={e=>setDeleteConfirm(e.target.value)} autoComplete="off" placeholder="HAPUS"/>
        </label>
        <div className="grid grid-cols-2 gap-1.5 [&_button]:min-h-9 [&_button]:w-full [&_button]:justify-center md:[&_button]:min-h-8">
          <button type="button" className={btnSecondary} disabled={busy} onClick={()=>{setDeleting(false);setDeleteConfirm("");}}>Batal</button>
          <button type="button" className={buttonClass("danger")} aria-label="Ya, hapus permanen" title="Ya, hapus permanen" disabled={busy || !backlogDeleteConfirmed(deleteConfirm)} onClick={()=>void remove()}>
            {busy ? "Menghapus…" : "Ya, hapus"}
          </button>
        </div>
      </div> : <button type="button" className={buttonClass("dangerSoft",{size:"sm"})+" justify-center"} aria-label={`Hapus backlog ${item.id}`} title={`Hapus backlog ${item.id}`} onClick={()=>setDeleting(true)}>
        <Trash2 className="size-4 shrink-0" aria-hidden="true"/> Hapus
      </button>}
    </div> : null}
    <div className="border-t border-line pt-2"><h3 className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold"><Clock3 className="size-4 shrink-0 text-steel" aria-hidden="true"/>Riwayat</h3>
      {history.length?<ul className="space-y-1.5">{history.map(x=><li key={x.id} className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 text-xs"><div className="flex min-w-0 flex-wrap justify-between gap-2"><b className="min-w-0 truncate capitalize" title={x.action}>{x.action}</b><span className="shrink-0 tabular-nums text-muted">{day(x.at,true)}</span></div><p className="mt-1 break-words text-muted" title={`${x.detail} · ${x.actor}`}>{x.detail} · {x.actor}</p></li>)}</ul>:<p className="text-xs text-muted">Belum ada riwayat.</p>}
    </div>
  </div>;
}
