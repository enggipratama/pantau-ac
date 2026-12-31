import { popupFactWide } from "@/lib/popup-facts";
import { syncAfterMutation } from "@/lib/mutation-sync";
import { matchesWorkName } from "@/lib/work-name-alias";
import { useCardPagination } from "@/lib/use-card-pagination";
import { WorkCategoryManager } from "@/components/work-category-manager";
import { inferBuiltinWorkCategory,WORK_BEHAVIOR_LABEL,type WorkCategory } from "@/lib/work-category";
import { CompactRecordGrid } from "@/components/compact-record-grid";
import { PageControls } from "@/components/ui/page-controls";
import { RowAction } from "@/components/row-action";
import { DialogFooter } from "@/components/ui/dialog";
import { HeaderChip, PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Database as PageIcon, Plus, ListFilter, Search, RotateCcw, Download, FileDown, Upload, ChevronRight, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Field, Modal, Toolbar, FormGrid, ListRow } from "@/components/ui";
import { Badge, BadgeGroup } from "@/components/ui/badge";
import { workCategoryBadgeTone } from "@/lib/badge-semantics";
import { Input } from "@/components/ui/input";
import { SectionMultiPicker, matchesSections, sectionOf, sectionOptions } from "@/components/section-filter";
import { SelectField } from "@/components/select-field";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { Alert } from "@/components/alert";
import { DeleteButton } from "@/components/confirm-dialog";
import { Popover, PopoverTrigger, ActionPopoverContent, ActionPopoverItem } from "@/components/ui/popover";
import { ImportReviewDialog } from "@/components/import-review-dialog";
import { Button } from "@/components/button";
import { showToast, showErrorToast } from "@/lib/toast";
import { downloadMasterTemplate, downloadMasterWorkbook, parseMasterWorkbook, type MasterUpload, type MasterSheet } from "@/lib/master-excel";
import type { MasterChangePreview, MasterGroup, MasterImportMode } from "@/lib/master-import-plan";
import { importMasters, previewMasters } from "@/lib/master-import-api";
import {
  deleteCategory,
  deleteComponent,
  deleteProblem,
  deleteUnit,
  saveCategory,
  saveComponent,
  saveProblem,
  saveUnit,
} from "@/lib/api";
import { formatAvg, formatHm } from "@/lib/format";
import { EmptyState } from "@/components/empty-state";
import { displayPartName } from "@/components/part-card";
import { UnitSpoHistory } from "@/components/unit-spo-history";
import { adminErrorMessage, useIsAdmin, useSiteKode, useSiteName, useSnapshot } from "@/lib/role";
import { kategoriFromEqType, type CategoryRec, type ComponentRec, type ProblemRec, type UnitRec } from "@/lib/engine";
import { resolveUnitCategory } from "@/lib/category-integrity";
import { correctedPartName, correctedWorkName } from "@/lib/master-spelling";
import { normalizeUnitSection, readUnitSection, SECTION_MAX_LENGTH } from "@/lib/unit-section";
import { auditMasterData, distinctEquipmentType, newWorkCategoryIssue, type MasterAuditFinding } from "@/lib/master-audit";
import { parseHmPerDay } from "@/lib/master-numeric";
import { parseStrictInteger } from "@/lib/strict-numbers";

type Tab = "unit" | "komponen" | "problem" | "kategori";

function focusMasterField(id: string) {
  requestAnimationFrame(() => {
    const input = document.getElementById(id) as HTMLInputElement | null;
    input?.focus();
    input?.select();
  });
}

const TAB_META: Record<Tab, { label: string; noun: string }> = {
  unit: { label: "Unit", noun: "unit" },
  komponen: { label: "Part", noun: "part" },
  problem: { label: "Jenis pekerjaan", noun: "jenis pekerjaan" },
  kategori: { label: "Kategori", noun: "kategori" },
};
/** Isi tab ini di banyak site adalah PS (servis berkala), bukan kerusakan. */



export const Route = createFileRoute("/_app/master")({
  validateSearch: (search: Record<string, unknown>): { catatan?: "belum"; section?: string; tab?: Tab; q?: string } => ({
    catatan: search.catatan === "belum" ? "belum" : undefined,
    tab: search.tab==="unit"||search.tab==="komponen"||search.tab==="problem"||search.tab==="kategori" ? search.tab : undefined,
    q: typeof search.q==="string" ? search.q.slice(0,200) : undefined,
    section: typeof search.section === "string" && search.section.trim() ? search.section : undefined,
  }),
  component: MasterPage,
});

function MasterPage() {
  const data = useSnapshot();
  const site = useSiteKode();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/master" });
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(search.tab??"unit");
  const [query, setQuery] = useState(search.q??"");
  useEffect(()=>{if(search.tab)setTab(search.tab);if(search.q!==undefined)setQuery(search.q);},[search.tab,search.q]);
  const selectedSections = search.section ? search.section.split(",").map(s=>s.trim()).filter(Boolean) : [];
  const setSelectedSections = (sections:string[]) => navigate({ search: prev=>({...prev,section:sections.length?sections.join(","):undefined}), replace:true });
  const [notice, setNotice] = useState<string | null>(null);
  const [unit, setUnit] = useState<UnitRec | "new" | null>(null);
  const [component, setComponent] = useState<ComponentRec | "new" | null>(null);
  const [problem, setProblem] = useState<ProblemRec | "new" | null>(null);
  const [categoryManager,setCategoryManager]=useState(false);
  const [jobCategoryFilter,setJobCategoryFilter]=useState("all");
  const [category, setCategory] = useState<CategoryRec | "new" | null>(null);
  const [detail, setDetail] = useState<
    | { kind: "komponen"; item: ComponentRec }
    | { kind: "problem"; item: ProblemRec }
    | { kind: "kategori"; item: CategoryRec }
    | null
  >(null);
  // Viewers see the lists read-only; every change is checked per site on the server.
  const isAdmin = useIsAdmin();
  const [busy, setBusy] = useState(false);
  const masterFile = useRef<HTMLInputElement>(null);
  const [pendingMaster, setPendingMaster] = useState<{ fileName: string; data: MasterUpload; count: number; errors: string[]; sourceSite: string | null; targetSite: string } | null>(null);
  const [masterError, setMasterError] = useState<string | null>(null);
  const [masterBusy, setMasterBusy] = useState(false);
  const [masterMode,setMasterMode] = useState<MasterImportMode>("upsert");
  const [exportOpen,setExportOpen] = useState(false);
  const reviewSeq=useRef(0);
  type MasterReview={groups:MasterGroup[];changes:MasterChangePreview[];categoryNotes?:string[];errors:string[];canImport:boolean;reviewToken:string};
  const [masterReview,setMasterReview]=useState<MasterReview|null>(null);
  async function reviewMaster(pending: NonNullable<typeof pendingMaster>,mode:MasterImportMode) {
    const seq=++reviewSeq.current;
    setMasterReview(null);
    try {
      const result=await previewMasters({data:{site:pending.targetSite,sourceSite:pending.sourceSite,data:pending.data,mode}});
      if(seq===reviewSeq.current)setMasterReview(result);
    } catch(error) {
      if(seq===reviewSeq.current)setMasterReview({groups:[],changes:[],errors:[adminErrorMessage(error)||"Tinjau ulang gagal."],canImport:false,reviewToken:""});
    }
  }
  async function pickMaster(list: FileList | null) {
    const f=list?.[0];if(!f)return;
    setMasterError(null);setMasterReview(null);setMasterMode("upsert");setMasterBusy(true);
    try {
      if(f.size>20_000_000)throw new Error("File Excel terlalu besar (maksimal 20 MB).");
      const parsed=await parseMasterWorkbook(await f.arrayBuffer());
      const pending={...parsed,fileName:f.name,targetSite:site};
      if(parsed.sourceSite&&parsed.sourceSite!==site)pending.errors.push(`File berasal dari site ${parsed.sourceSite}, bukan ${site}.`);
      setPendingMaster(pending);
      if(!pending.errors.length&&pending.count)await reviewMaster(pending,"upsert");
    } catch(error) {
      setPendingMaster({fileName:f.name,data:{units:[],components:[],problems:[],categories:[]},count:0,sourceSite:null,targetSite:site,errors:[error instanceof Error?error.message:"File Excel tidak bisa dibaca."]});
    } finally {setMasterBusy(false);if(masterFile.current)masterFile.current.value="";}
  }
  async function submitMaster() {
    if(!pendingMaster || pendingMaster.errors.length || !masterReview?.canImport || masterBusy || !masterReview.reviewToken)return;
    if(pendingMaster.targetSite!==site){setMasterError("Site tujuan berubah. Pilih file lagi.");setPendingMaster(null);return;}
    setMasterBusy(true);
    try {
      const result=await importMasters({data:{site,sourceSite:pendingMaster.sourceSite,data:pendingMaster.data,mode:masterMode,reviewToken:masterReview.reviewToken}});
      setPendingMaster(null);
      if(!result.ok){setMasterError(result.message);return;}
      setMasterError(null);await syncAfterMutation(router,result.message);
    } catch(error){setPendingMaster(null);setMasterError(adminErrorMessage(error));}
    finally{setMasterBusy(false);}
  }
  const run = (call: Promise<{ ok: boolean; message?: string }>, okText = "Tersimpan.") => {
    setBusy(true);
    void call.then(
      (result) => done(result, okText),
      (err: unknown) => done({ ok: false, message: adminErrorMessage(err) }, okText),
    ).finally(() => setBusy(false));
  };

  async function done(result: { ok: boolean; message?: string }, okText: string) {
    if (!result.ok) {
      setNotice(result.message ?? "Gagal tersimpan, coba lagi.");
      return;
    }
    setNotice(null);
    setUnit(null);
    setComponent(null);
    setProblem(null);
    setCategory(null);
    await syncAfterMutation(router,okText);
  }

  const q = query.trim().toLowerCase();
  const noted = new Set(data.events.map((event) => event.cn));
  const units = data.units.filter((item) => {
    if (!matchesSections(sectionOf(item), selectedSections)) return false;
    const matches = `${item.cn} ${item.model} ${item.eqType} ${item.kategori} ${item.site} ${item.section}`.toLowerCase().includes(q);
    if (!matches) return false;
    // Match the dashboard: only active units without any input record are "belum dicatat".
    if (search.catatan === "belum" && (item.status !== "Aktif" || noted.has(item.cn))) return false;
    return true;
  });
  const components = data.components.filter((item) => (item.nama+" "+correctedPartName(item.nama)).toLowerCase().includes(q));
  const problems = data.problems.filter(item=>(matchesWorkName(item.nama,q)||matchesWorkName(correctedWorkName(item.nama),q)||matchesWorkName(item.workCategory?.label??"",q))&&(jobCategoryFilter==="all"||(jobCategoryFilter==="none"?!item.workCategory:item.workCategory?.code===jobCategoryFilter)));
  const categories = data.categories.filter((item) => item.nama.toLowerCase().includes(q));

  const masterData: MasterUpload = {
    units: data.units.map((v) => ({ cn: v.cn, model: v.model, eqType: v.eqType, kategori: v.kategori, section: v.section, status: v.status === "Nonaktif" ? "Nonaktif" : "Aktif", avgOverride: v.avgOverride })),
    components: data.components.map((v) => ({ nama: v.nama, spoHm: v.spoHm, brand: v.brand, status: v.status === "Nonaktif" ? "Nonaktif" : "Aktif" })),
    problems: data.problems.map((v) => ({ nama: v.nama,workCategoryName:v.workCategory?.label??"" })),
    categories: data.categories.map((v) => ({ nama: v.nama, avgHmHari: v.avgHmHari })),
  };
  const counts: Record<Tab, number> = { unit: data.units.length, komponen: data.components.length, problem: data.problems.length, kategori: data.categories.length };
  const tabMeta = TAB_META;
  const belumDicatat = data.units.filter((item) => matchesSections(sectionOf(item),selectedSections) && item.status === "Aktif" && !noted.has(item.cn)).length;
  const currentCount = tab === "unit" ? units.length : tab === "komponen" ? components.length : tab === "problem" ? problems.length : categories.length;
  const filteredKeys=new Set(tab==="unit"?units.map(v=>v.cn):tab==="komponen"?components.map(v=>v.nama):tab==="problem"?problems.map(v=>v.nama):categories.map(v=>v.nama));
  const filteredMaster: MasterUpload = {
    units:tab==="unit"?masterData.units.filter(v=>filteredKeys.has(v.cn)):[],
    components:tab==="komponen"?masterData.components.filter(v=>filteredKeys.has(v.nama)):[],
    problems:tab==="problem"?masterData.problems.filter(v=>filteredKeys.has(v.nama)):[],
    categories:tab==="kategori"?masterData.categories.filter(v=>filteredKeys.has(v.nama)):[],
  };
  const sheet:MasterSheet=tab==="unit"?"UNIT":tab==="komponen"?"KOMPONEN":tab==="problem"?"JENIS_PEKERJAAN":"KATEGORI";
  function exportMaster(filtered:boolean){
    setExportOpen(false);setMasterError(null);
    void downloadMasterWorkbook(filtered?filteredMaster:masterData,site,filtered?sheet:undefined,filtered?`${tabMeta[tab].label} · ${currentCount} data`:undefined)
      .then(()=>showToast("Unduhan Data Master dimulai.")).catch(()=>{setMasterError("Unduhan Data Master gagal dibuat.");showErrorToast("Unduhan Data Master gagal dibuat.");});
  }


  return (
    <div className="min-w-0 space-y-2">
      <PageHeader icon={PageIcon} title="Data Master"
        description={<><strong className="font-semibold text-ink">Site: {data.site.nama}</strong> · Master site ini, bukan global.</>}
        actions={<>
          <HeaderChip><span className="font-semibold tabular-nums text-ink">{currentCount.toLocaleString("id-ID")}</span> {tabMeta[tab].noun}{currentCount!==counts[tab]? ` dari ${counts[tab].toLocaleString("id-ID")} di site` : ""}</HeaderChip>
          {isAdmin ? (
            <button type="button" aria-label={`Tambah ${tabMeta[tab].noun}`} title={`Tambah ${tabMeta[tab].noun}`} className={`${btnPrimary} min-w-0 flex-1 sm:flex-none`} onClick={() => {
              setNotice(null);
              if (tab === "unit") setUnit("new");
              if (tab === "komponen") setComponent("new");
              if (tab === "problem") setProblem("new");
              if (tab === "kategori") setCategory("new");
            }}>
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" /> Tambah {tab==="problem"?"pekerjaan":tabMeta[tab].noun}
            </button>
          ) : null}
        </>} />

      <MasterAuditPanel key={site} siteName={data.site.nama} findings={auditMasterData({units:data.units,components:data.components,problems:data.problems,categories:data.categories,workCategoryAvailable:data.workCategoryAvailable})}
        onReview={(finding)=>{
          setNotice(null);
          if(isAdmin){
            if(finding.tab==="unit"){const item=data.units.find(u=>u.cn===finding.identity);if(item){setUnit(item);return;}}
            if(finding.tab==="komponen"){const item=data.components.find(p=>p.nama===finding.identity);if(item){setComponent(item);return;}}
            if(finding.tab==="problem"){const item=data.problems.find(p=>p.nama===finding.identity);if(item){setProblem(item);return;}}
          }
          setTab(finding.tab);setQuery(finding.identity);setJobCategoryFilter("all");void navigate({search:{tab:finding.tab,q:finding.identity,catatan:undefined,section:undefined},replace:true});
        }} />
      <section aria-label="Pilihan data master dan pencarian" className="min-w-0">
        <div className="master-toolbar grid min-w-0 items-start gap-1.5 rounded-2xl border border-line bg-card p-2 xl:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
          <Tabs value={tab} onValueChange={(value) => { setTab(value as Tab); setQuery("");setJobCategoryFilter("all"); }}>
            <TabsList aria-label="Jenis data master" className="master-tabs grid w-full grid-cols-4 gap-1 overflow-visible">
              {(["unit", "komponen", "problem", "kategori"] as const).map((id) => (
                <TabsTrigger key={id} value={id} title={`${tabMeta[id].label}: ${counts[id].toLocaleString("id-ID")}`} className="flex min-h-9 min-w-0 flex-col items-center justify-center gap-0 px-0.5 text-center text-xs leading-tight sm:flex-row sm:gap-1 sm:px-2 sm:text-[13px] md:min-h-8">{id==="problem" ? "Pekerjaan" : tabMeta[id].label} <span className="tabular-nums text-muted">({counts[id].toLocaleString("id-ID")})</span></TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <Toolbar
            search={
              <label className="relative block min-w-0">
                <span className="sr-only">Cari {tabMeta[tab].noun}</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <Input className="w-full pl-9" type="search" placeholder={tab === "unit" ? "Cari unit, model, kategori" : `Cari ${tabMeta[tab].noun}`} value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
            }
            filters={<>
            {tab === "unit" ? (
              <div className="min-w-0 [&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0">
                <SectionMultiPicker value={selectedSections} options={sectionOptions(data.units)} onChange={setSelectedSections} />
              </div>
            ) : null}
            {tab === "unit" ? (
              <button type="button" aria-pressed={search.catatan === "belum"} title="Tampilkan unit status aktif yang belum pernah dicatat"
                className={`${btnSecondary} w-auto min-w-0 shrink-0 justify-center justify-self-start ${search.catatan === "belum" ? "border-steel bg-soft font-semibold" : ""}`}
                onClick={() => navigate({ search: prev=>({...prev,catatan: search.catatan === "belum" ? undefined : "belum" }), replace: true })}>
                <ListFilter className="hidden min-[380px]:block h-4 w-4 shrink-0" aria-hidden="true" /> Belum dicatat ({belumDicatat.toLocaleString("id-ID")})
              </button>
            ) : null}
            {tab==="problem"?<>
              <div className="min-w-0"><SelectField label="Kategori pekerjaan" hideLabel value={jobCategoryFilter} onChange={setJobCategoryFilter} options={[{value:"all",label:"Semua kategori pekerjaan"},{value:"none",label:"Belum berkategori"},...data.workCategories.map(c=>({value:c.code,label:c.label}))]}/></div>
              <Button variant="secondary" onClick={()=>setCategoryManager(true)}>Kelola kategori</Button>
            </>:null}
            {(q || (tab==="problem"&&jobCategoryFilter!=="all") || selectedSections.length > 0 || (tab === "unit" && search.catatan === "belum")) ? (
              <button type="button" className={`${btnSecondary} min-w-0 justify-center`} aria-label="Atur ulang filter" title="Atur ulang filter"
                onClick={() => { setQuery("");setJobCategoryFilter("all"); navigate({search:prev=>({...prev,catatan:undefined,section:undefined}),replace:true}); }}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Atur ulang
              </button>
            ) : null}
            </>}
          />
        </div>
      </section>
      <details className="group w-full max-w-full rounded-2xl border border-line bg-card" aria-label="Kelola Excel Data Master">
        <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 md:min-h-9">
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold text-ink">Excel master</span>
            <span className="ml-2 hidden text-xs text-muted sm:inline">Unit, part, {tabMeta.problem.noun}, kategori.</span>
          </span>
          <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs text-muted">Impor maks. 2.000 baris <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span></span>
        </summary>
        <p role="note" className="border-t border-line bg-soft/50 px-2.5 py-2 text-xs text-muted">Unduh hasil filter atau seluruh master. Periksa perubahan dan site sebelum impor.</p>
        <div className={`grid min-w-0 items-stretch gap-1.5 border-t border-line p-2 [&_button]:h-full [&_button]:w-full [&_button]:justify-center [&_button]:whitespace-normal [&_button]:leading-tight [&_button]:px-1 [&_button]:text-xs sm:[&_button]:text-[13px] ${isAdmin ? "grid-cols-3" : "grid-cols-2"}`}>
          <Popover open={exportOpen} onOpenChange={setExportOpen}>
            <PopoverTrigger className={`${btnSecondary} min-w-0 justify-center gap-1.5`} aria-label="Unduh Excel data master">
              <Download className="size-4 shrink-0" aria-hidden="true"/> Unduh Excel <ChevronDown className="size-3 shrink-0"/>
            </PopoverTrigger>
            <ActionPopoverContent>
              <ActionPopoverItem icon={<Download/>} disabled={!currentCount} onClick={()=>exportMaster(true)}>Unduh hasil filter · {currentCount.toLocaleString("id-ID")} {tabMeta[tab].noun}</ActionPopoverItem>
              <ActionPopoverItem icon={<Download/>} onClick={()=>exportMaster(false)}>Unduh semua master</ActionPopoverItem>
            </ActionPopoverContent>
          </Popover>
          <button type="button" aria-label="Template Excel data master" title="Template Excel data master" className={`${btnSecondary} min-w-0 justify-center gap-1.5`}
            onClick={() => {setMasterError(null);void downloadMasterTemplate().then(()=>showToast("Unduhan template Excel dimulai.")).catch(()=>{setMasterError("Template Master Data gagal dibuat.");showErrorToast("Template Master Data gagal dibuat.");});}}>
            <FileDown className="size-4 shrink-0" aria-hidden="true" /> Template Excel
          </button>
          {isAdmin ? <button type="button" aria-label="Impor Excel master" title="Impor Excel master" className={`${btnSecondary} min-w-0 justify-center gap-1.5`}
            disabled={masterBusy} onClick={() => masterFile.current?.click()}>
            <Upload className="size-4 shrink-0" aria-hidden="true" /> {masterBusy ? "Memproses…" : "Impor Excel"}
          </button> : null}
          <input ref={masterFile} type="file" accept=".xlsx,.xls" className="hidden"
            onChange={(event) => void pickMaster(event.target.files)}/>
        </div>
      </details>
      {masterError ? <Alert tone="danger" title="Impor data master belum berhasil">{masterError}</Alert> : null}
      <ImportReviewDialog key={pendingMaster?.fileName ?? "master-review"}
        open={pendingMaster !== null}
        title="Tinjau impor data master"
        fileName={pendingMaster?.fileName ?? ""}
        siteName={pendingMaster?.targetSite===site ? data.site.nama : pendingMaster?.targetSite??data.site.nama}
        masterMode={masterMode}
        onMasterMode={(mode)=>{if(pendingMaster&&!masterBusy&&!pendingMaster.errors.length){setMasterMode(mode);void reviewMaster(pendingMaster,mode);}}}
        masterChanges={masterReview?.changes ?? []}
        reviewNotes={masterReview?.categoryNotes ?? []}
        sourceSite={pendingMaster?.sourceSite}
        groups={masterReview?.groups ?? []}
        samples={pendingMaster ? [
          ...pendingMaster.data.units.slice(0, 3).map((v) => `Unit: ${[v.cn,v.model,v.section].filter(Boolean).join(" · ")}`),
          ...pendingMaster.data.components.slice(0, 3).map((v) => `Part: ${v.nama} · target ${v.spoHm==null?"(tidak diubah)":formatHm(v.spoHm)+" HM"}`),
          ...pendingMaster.data.problems.slice(0, 2).map((v) => `Jenis pekerjaan: ${v.nama}`),
          ...pendingMaster.data.categories.slice(0, 2).map((v) => `Kategori: ${v.nama} · ${v.avgHmHari==null?"(tidak diubah)":formatAvg(v.avgHmHari)+" HM/hari"}`),
        ] : []}
        errors={[...(pendingMaster?.errors ?? []), ...(masterReview?.errors ?? [])]}
        busy={masterBusy}
        reviewing={Boolean(pendingMaster?.count) && !pendingMaster?.errors.length && masterReview === null}
        onClose={() => { ++reviewSeq.current; setPendingMaster(null); setMasterReview(null); }}
        onConfirm={() => void submitMaster()}
      />
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h2 className="min-w-0 text-[15px] font-semibold text-ink sm:text-base">Daftar {tabMeta[tab].noun}</h2>
        <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted">{currentCount === counts[tab] ? `${counts[tab].toLocaleString("id-ID")} ${tabMeta[tab].noun}` : `${currentCount.toLocaleString("id-ID")} dari ${counts[tab].toLocaleString("id-ID")} ${tabMeta[tab].noun}`}</span>
      </div>

      {notice && !unit && !component && !problem && !category ? (
        <Alert tone="danger" title="Tidak tersimpan">
          {notice}
        </Alert>
      ) : null}

      {tab === "unit" ? (
        units.length === 0 ? (
          <MasterEmpty tab="unit" filtered={Boolean(q) || selectedSections.length>0 || search.catatan === "belum"} rawEmpty={data.units.length === 0} isAdmin={isAdmin} onReset={() => { setQuery(""); navigate({search:prev=>({...prev,catatan:undefined,section:undefined}),replace:true}); }} />
        ) : (
          <UnitTable units={units} noted={noted} isAdmin={isAdmin} onEdit={setUnit} key={`${q}|${search.catatan ?? ""}|${search.section??""}`} />
        )
      ) : null}

      {tab === "komponen" ? (
        components.length === 0 ? (
          <MasterEmpty tab="komponen" filtered={Boolean(q)} rawEmpty={data.components.length === 0} isAdmin={isAdmin} onReset={() => setQuery("")} />
        ) : (
          <PagedMasterList key="komponen" items={components} noun="part" onOpen={(item) => setDetail({ kind: "komponen", item })} openLabel={(item) => `Lihat detail part ${item.nama}`} render={(item) => (
            <>
              <div className="min-w-0 p-2.5">
                <div className="flex min-w-0 items-start justify-between gap-2 pr-6">
                  <p title={item.nama} className="master-record-title min-w-0 line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{displayPartName(item.nama)}</p>
                  <Badge tone={item.status==="Aktif"?"ok":"history"} className="shrink-0 whitespace-nowrap">{item.status}</Badge>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                  <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="truncate text-[11px] font-medium text-muted" title="Target umur part">Target umur</dt><dd className="mt-0.5 truncate text-sm font-bold tabular-nums text-steel" title={item.spoHm>0?`${formatHm(item.spoHm)} HM`:"Target HM belum diisi"}>{item.spoHm>0?`${formatHm(item.spoHm)} HM`:"Belum diisi"}</dd></div>
                  <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="truncate text-[11px] font-medium text-muted">Merek</dt><dd className="mt-0.5 truncate" title={item.brand || undefined}>{item.brand || "-"}</dd></div>
                </dl>
              </div>
            </>
          )} />
        )
      ) : null}

      {tab === "problem" ? (
        problems.length === 0 ? (
          <MasterEmpty tab="problem" noun={tabMeta.problem.noun} filtered={Boolean(q)||jobCategoryFilter!=="all"} rawEmpty={data.problems.length === 0} isAdmin={isAdmin} onReset={()=>{setQuery("");setJobCategoryFilter("all");}} />
        ) : (
          <PagedMasterList key="problem" items={problems} noun={tabMeta.problem.noun} onOpen={(item) => setDetail({ kind: "problem", item })} openLabel={(item) => `Lihat detail ${tabMeta.problem.noun} ${item.nama}`} render={(item) => (
            <>
              <div className="min-w-0 p-2.5">
                <p title={item.nama} className="master-record-title min-w-0 line-clamp-2 pr-5 text-[15px] font-semibold leading-snug text-ink">{item.nama}</p>
                <div className="mt-1"><Badge tone={workCategoryBadgeTone(item.workCategory)}>{item.workCategory?.label??"Belum berkategori"}</Badge></div>
                <dl className="mt-1 grid grid-cols-2 gap-1.5 text-xs">
                  <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="truncate text-[11px] font-medium text-muted" title="Jumlah catatan dengan jenis pekerjaan ini">Catatan terkait</dt><dd className="mt-0.5 truncate text-sm font-bold tabular-nums text-steel">{data.events.filter((event) => event.problem === item.nama).length.toLocaleString("id-ID")} catatan</dd></div><div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="truncate text-[11px] font-medium text-muted" title="Unit pernah tercatat">Unit tercatat</dt><dd className="mt-0.5 truncate text-sm font-bold tabular-nums text-steel">{new Set(data.events.filter((event) => event.problem === item.nama).map((event) => event.cn)).size.toLocaleString("id-ID")} unit</dd></div>
                </dl>
              </div>
            </>
          )} />
        )
      ) : null}

      {tab === "kategori" ? (
        categories.length === 0 ? (
          <MasterEmpty tab="kategori" filtered={Boolean(q)} rawEmpty={data.categories.length === 0} isAdmin={isAdmin} onReset={() => setQuery("")} />
        ) : (
          <PagedMasterList key="kategori" items={categories} noun="kategori" onOpen={(item) => setDetail({ kind: "kategori", item })} openLabel={(item) => `Lihat detail kategori ${item.nama}`} render={(item) => (
            <>
              <div className="min-w-0 p-2.5">
                <p title={item.nama} className="master-record-title min-w-0 line-clamp-2 pr-5 text-[15px] font-semibold leading-snug text-ink">{item.nama}</p>
                <dl className="mt-1 grid grid-cols-2 gap-1.5 text-xs">
                  <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="truncate text-[11px] font-medium text-muted">HM/hari | Acuan</dt><dd className="mt-0.5 truncate text-sm font-bold tabular-nums text-steel" title={`${formatAvg(item.avgHmHari)} HM/hari`}>{item.avgHmHari>0?`${formatAvg(item.avgHmHari)} HM/hari`:"Acuan belum diisi"}</dd></div><div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="truncate text-[11px] font-medium text-muted" title="Unit terdaftar dalam kategori ini">Unit dalam kategori</dt><dd className="mt-0.5 truncate text-sm font-bold tabular-nums text-steel">{data.units.filter((unit) => unit.kategori === item.nama).length.toLocaleString("id-ID")} unit</dd></div>
                </dl>
              </div>
            </>
          )} />
        )
      ) : null}

      <Modal open={detail !== null}
        title={detail ? `Detail ${detail.kind === "komponen" ? "part" : detail.kind === "problem" ? tabMeta.problem.noun : "kategori"} · ${detail.item.nama}` : "Detail data master"}
        onClose={() => setDetail(null)}>
        {detail ? (
          <div className="space-y-2">
            <dl className="summary-facts-grid gap-1.5 text-sm">
              {(detail.kind === "komponen"
                ? [["Nama part", detail.item.nama], ["Target umur part", detail.item.spoHm>0?`${formatHm(detail.item.spoHm)} HM`:"Belum diisi"], ["Merek", detail.item.brand || "-"], ["Status di master", detail.item.status]]
                : detail.kind === "problem"
                  ? [["Nama jenis pekerjaan", detail.item.nama], ["Kategori pekerjaan",detail.item.workCategory?.label??"Belum berkategori"], ["Catatan pekerjaan", `${data.events.filter((event) => event.problem === detail.item.nama).length.toLocaleString("id-ID")} catatan`]]
                  : [["Nama kategori", detail.item.nama], ["HM/hari | Acuan kategori", detail.item.avgHmHari>0?`${formatAvg(detail.item.avgHmHari)} HM/hari`:"Acuan belum diisi"], ["Unit dalam kategori", `${data.units.filter((unit) => unit.kategori === detail.item.nama).length.toLocaleString("id-ID")} unit`]]
              ).map(([label, value]) => (
                <div key={label} data-popup-wide={popupFactWide(label, value) || undefined} className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
                  <dt className="truncate text-[11px] text-muted">{label}</dt>
                  <dd className="detail-value mt-0.5 break-words font-semibold leading-snug" title={value} tabIndex={value.length>60?0:undefined}>{value}</dd>
                </div>
              ))}
            </dl>
            <DialogFooter className={isAdmin?undefined:"hidden"}>
              {isAdmin ? (
                <RowAction kind="edit" aria-haspopup="dialog"
                  aria-label={`Ubah ${detail.kind === "komponen" ? "part" : detail.kind === "problem" ? tabMeta.problem.noun : "kategori"} ${detail.item.nama}`}
                  onClick={() => {
                    const current = detail;
                    setDetail(null);
                    setNotice(null);
                    if (current.kind === "komponen") setComponent(current.item);
                    if (current.kind === "problem") setProblem(current.item);
                    if (current.kind === "kategori") setCategory(current.item);
                  }} />
              ) : null}
            </DialogFooter>
          </div>
        ) : null}
      </Modal>
      {unit && (
        <UnitModal
          key={unit === "new" ? "new-unit" : unit.cn}
          draft={unit}
          categories={data.categories}
          measured={data.measured}
          error={notice}
          busy={busy}
          onClose={() => { setUnit(null); setNotice(null); }}
          onSave={(input) => run(saveUnit({ data: { ...input, site } }))}
          onDelete={(cn) => run(deleteUnit({ data: { site, cn } }), "Dihapus.")}
        />
      )}
      {component && (
        <ComponentModal
          key={component === "new" ? "new-comp" : component.id}
          draft={component}
          error={notice}
          busy={busy}
          onClose={() => { setComponent(null); setNotice(null); }}
          onSave={(input) => run(saveComponent({ data: { ...input, site } }))}
          onDelete={(id) => run(deleteComponent({ data: { site, id } }), "Dihapus.")}
        />
      )}
      {problem && (
        <NameModal
          key={problem === "new" ? "new-problem" : problem.id}
          title={"Jenis pekerjaan"}
          draft={problem}
          workCategories={data.workCategories}
          workCategoryAvailable={data.workCategoryAvailable}
          error={notice}
          busy={busy}
          onClose={() => { setProblem(null); setNotice(null); }}
          onSave={(input) => run(saveProblem({ data: { ...input, site } }))}
          onDelete={(id) => run(deleteProblem({ data: { site, id } }), "Dihapus.")}
        />
      )}
      {categoryManager&&<WorkCategoryManager onClose={()=>setCategoryManager(false)}/>}
      {category && (
        <CategoryModal
          key={category === "new" ? "new-cat" : category.id}
          draft={category}
          error={notice}
          busy={busy}
          onClose={() => { setCategory(null); setNotice(null); }}
          onSave={(input) => run(saveCategory({ data: { ...input, site } }))}
          onDelete={(id) => run(deleteCategory({ data: { site, id } }), "Dihapus.")}
        />
      )}
    </div>
  );
}


function MasterEmpty({
  tab,
  noun: nounProp,
  filtered,
  rawEmpty,
  isAdmin,
  onReset,
}: {
  tab: Tab;
  noun?: string;
  filtered: boolean;
  rawEmpty: boolean;
  isAdmin: boolean;
  onReset: () => void;
}) {
  const noun = nounProp ?? TAB_META[tab].noun;
  if (rawEmpty && !filtered) {
    return <EmptyState compact title={`Belum ada ${noun} di site ini`}
      message={isAdmin ? `Tambah ${noun} pertama lewat tombol Tambah ${noun} di atas, atau impor Excel master.` : `Admin site belum menambahkan ${noun}.`} />;
  }
  return <EmptyState compact message={`0 ${noun} sesuai filter.`}
    action={{ label: "Atur ulang filter", onClick: onReset }} />;
}

function PaginationBar({ total, start, end, page, pageCount, perPage, onPage, onPerPage, noun, sizes }: {
  total: number; start: number; end: number; page: number; pageCount: number; perPage: number;
  onPage: (page: number) => void; onPerPage: (size: number) => void; noun: string; sizes?: number[];
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 sm:px-4">
      <p className="min-w-0 text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {total.toLocaleString("id-ID")} {noun}</p>
      <PageControls page={page} pageCount={pageCount} perPage={perPage} sizes={sizes??[10,20,50]} noun={sizes?"Kartu":"Baris"} onPage={onPage} onPerPage={onPerPage} />
    </div>
  );
}

function PagedMasterList<T>({ items, noun, render, onOpen, openLabel }: { items: T[]; noun: string; render: (item: T) => ReactNode; onOpen: (item: T) => void; openLabel: (item: T) => string }) {
  const [page, setPage] = useState(1);
  const {gridRef,perPage,setPerPage,sizes} = useCardPagination([10,20,50],setPage);
  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = items.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, items.length);
  const visible = items.slice(start ? start - 1 : 0, end);
  return (
    <div className="min-w-0 space-y-2">
      <CompactRecordGrid as="ul" className="gap-2" gridRef={gridRef}>
        {visible.map((item, index) => (
          <li key={start + index} className="min-w-0">
            <Card data-card-kind="master-record" className="relative flex h-auto min-w-0 cursor-pointer flex-col overflow-hidden p-0 transition-colors ui-interactive focus-within:border-steel">
              <button type="button" aria-haspopup="dialog" aria-label={openLabel(item)} onClick={() => onOpen(item)}
                className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" />
              <ChevronRight className="pointer-events-none absolute right-2 top-2.5 z-[1] size-4 text-muted" aria-hidden="true" />
              <div className="pointer-events-none relative z-[1] flex min-w-0 flex-col">{render(item)}</div>
            </Card>
          </li>
        ))}
      </CompactRecordGrid>
      <div className="overflow-hidden rounded-2xl border border-line bg-card">
        <PaginationBar total={items.length} start={start} end={end} page={currentPage} pageCount={pageCount} perPage={perPage}
          noun={noun} sizes={sizes} onPage={setPage} onPerPage={(value) => { setPerPage(value); setPage(1); }} />
      </div>
    </div>
  );
}

function MasterAuditPanel({siteName,findings,onReview}:{siteName:string;findings:MasterAuditFinding[];onReview:(finding:MasterAuditFinding)=>void}){
  const [page,setPage]=useState(1);
  const perPage=8,pages=Math.max(1,Math.ceil(findings.length/perPage)),currentPage=Math.min(page,pages);
  return (
    <details className="group rounded-2xl border border-line bg-card" aria-label="Tinjau Master">
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-2.5 py-2">
        <span className="text-sm font-semibold">Tinjau Master</span>
        <span className="flex items-center gap-1.5"><Badge tone={findings.length?"warning":"ok"}>{findings.length} temuan</Badge><ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true"/></span>
      </summary>
      <div className="border-t border-line p-2">
        <p className="mb-1.5 text-xs text-muted">Site: {siteName} · Temuan hanya saran pemeriksaan, bukan perubahan otomatis.</p>
        {findings.length?<ul className="divide-y divide-line">{findings.slice((currentPage-1)*perPage,currentPage*perPage).map(f=><li key={f.key} className="flex min-w-0 items-start justify-between gap-2 py-2">
          <div className="min-w-0 flex-1"><p className="break-words text-[13px] font-semibold">{f.identity} · {f.label}</p><p className="break-words text-xs text-muted">{f.detail}</p></div>
          <Button variant="secondary" className="shrink-0" onClick={()=>onReview(f)} aria-label={`Tinjau ${f.identity}: ${f.label}`}>Tinjau</Button>
        </li>)}</ul>:<p className="text-xs text-muted">Tidak ada temuan dari pemeriksaan Master ini.</p>}
        {pages>1?<div className="flex justify-end gap-1.5 items-center pt-2 text-xs"><Button variant="secondary" size="sm" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>‹</Button><span>{currentPage}/{pages}</span><Button variant="secondary" size="sm" disabled={currentPage>=pages} onClick={()=>setPage(currentPage+1)}>›</Button></div>:null}
      </div>
    </details>
  );
}

function UnitTable({ units, noted, isAdmin, onEdit }: {
  units: UnitRec[]; noted: Set<string>; isAdmin: boolean; onEdit: (unit: UnitRec) => void;
}) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [selected, setSelected] = useState<UnitRec | null>(null);
  const pageCount = Math.max(1, Math.ceil(units.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = units.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, units.length);
  const visible = units.slice(start ? start - 1 : 0, end);
  const catatan = (item: UnitRec) => noted.has(item.cn) ? "Sudah dicatat" : "Belum dicatat";
  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
        <div className="mobile-record-list bg-soft/50 p-2 md:hidden" aria-label="Daftar unit mobile">
          {visible.map((item) => (
            <ListRow key={item.cn}
              title={<span className="font-mono">{item.cn}</span>}
              meta={[item.model,item.kategori].filter(Boolean).join(" · ")||"Model/kategori kosong"}
              metaDetail={<div className="space-y-0.5 text-[11px]"><p className="break-words">Section | {item.section?.trim()||"Belum diisi"}</p><p>Acuan unit | {item.avgOverride==null||item.avgOverride<=0||item.avgOverride>24?"Ikuti kategori":formatAvg(item.avgOverride)+" HM/hari"}</p></div>}
              badge={<span className="record-status-with-icon"><BadgeGroup align="end">{catatan(item) === "Belum dicatat" ? <Badge tone="warning" className="shrink-0 whitespace-nowrap">Belum dicatat</Badge> : null}<Badge tone={item.status==="Aktif"?"ok":"history"} className="shrink-0 whitespace-nowrap">{item.status}</Badge></BadgeGroup><ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" /></span>}
              onOpen={() => setSelected(item)} openLabel={`Lihat detail unit ${item.cn}`}
            />
          ))}
        </div>
        <div className="hidden min-w-0 overflow-x-auto md:block" role="region" aria-label="Tabel data master unit" tabIndex={0}>
          <table className="readable-data-table w-full min-w-[37rem] table-auto text-left text-[13px] lg:min-w-[51rem] xl:min-w-[60rem]"><colgroup><col className="hidden w-12 lg:table-column"/><col className="w-32"/><col className="w-40"/><col className="hidden lg:table-column"/><col className="hidden xl:table-column"/><col className="w-24"/><col className="hidden w-32 lg:table-column"/><col className="w-10"/></colgroup>
            <thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted">
              <tr>
                <th scope="col" className="hidden h-10 w-12 whitespace-nowrap px-3 py-2 font-semibold lg:table-cell">No</th>
                <th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">Kode unit</th>
                <th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">Model</th>
                <th scope="col" className="hidden h-10 whitespace-nowrap px-3 py-2 font-semibold lg:table-cell">Kategori</th>
                <th scope="col" className="hidden h-10 whitespace-nowrap px-3 py-2 font-semibold xl:table-cell">Section</th>
                <th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">Status</th>
                <th scope="col" className="hidden h-10 whitespace-nowrap px-3 py-2 font-semibold lg:table-cell" title="Catatan unit">Catatan</th>
                <th scope="col" className="h-10 w-10 whitespace-nowrap px-2 py-2 font-semibold"><span className="sr-only">Detail</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item, index) => (
                <tr key={item.cn} onClick={() => setSelected(item)} className="cursor-pointer border-t border-line/70 even:bg-soft/50 hover:bg-soft">
                  <td className="hidden px-3 py-2 tabular-nums text-muted lg:table-cell">{start + index}</td>
                  <td className="min-w-0 px-3 py-2 font-mono font-bold text-steel"><button type="button" aria-haspopup="dialog" aria-label={`Lihat detail unit ${item.cn}`} title={item.cn} onClick={(event) => { event.stopPropagation(); setSelected(item); }} className="block min-h-8 w-full min-w-0 truncate text-left underline-offset-2 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-steel">{item.cn}</button></td>
                  <td className="truncate px-3 py-2" title={item.model || distinctEquipmentType(item.eqType,item.kategori) || undefined}>{item.model || distinctEquipmentType(item.eqType,item.kategori) || "-"}<span className="block truncate text-[11px] text-muted lg:hidden" title={item.kategori||"Kategori belum diisi"}>{item.kategori||"Kategori belum diisi"}</span><span className="block truncate text-[11px] text-muted xl:hidden" title={item.section||"Section belum diisi"}>{item.section||"Section belum diisi"}</span></td>
                  <td className="hidden truncate px-3 py-2 text-muted lg:table-cell" title={item.kategori || undefined}>{item.kategori || "-"}<span className="block text-[11px] tabular-nums text-muted">Acuan unit | {item.avgOverride==null||item.avgOverride<=0||item.avgOverride>24?"Ikuti kategori":formatAvg(item.avgOverride)+" HM/hari"}</span></td>
                  <td className="hidden truncate px-3 py-2 text-muted xl:table-cell" title={item.section?.trim() || "Section belum diisi"}>{item.section?.trim() || "Section belum diisi"}</td>
                  <td className="px-3 py-2">{item.status === "Aktif" ? <Badge tone="ok">Aktif</Badge> : <Badge tone="history" className="whitespace-nowrap">{item.status}</Badge>}</td>
                  <td className="hidden px-3 py-2 lg:table-cell">{catatan(item) === "Belum dicatat" ? <Badge tone="warning" className="whitespace-nowrap">Belum dicatat</Badge> : <Badge tone="ok">Sudah dicatat</Badge>}</td>
                  <td className="px-2 py-2 text-muted"><ChevronRight className="size-4" aria-hidden="true" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar total={units.length} start={start} end={end} page={currentPage} pageCount={pageCount} perPage={perPage}
          noun="unit" onPage={setPage} onPerPage={(value) => { setPerPage(value); setPage(1); }} />
      </div>
      <Modal open={selected !== null} size="lg" title={selected ? `Detail unit · ${selected.cn}` : "Detail unit"}
        description={selected ? [selected.model, selected.kategori].filter(Boolean).join(" · ") : undefined} onClose={() => setSelected(null)}>
        {selected ? (
          <dl className="summary-facts-grid gap-2 text-sm">
            {([
              ["Kode unit", selected.cn],
              ["Model", selected.model || "-"],
              ...(distinctEquipmentType(selected.eqType,selected.kategori) ? [["Tipe alat", selected.eqType] as [string,string]] : []),
              ["Kategori", selected.kategori || "-"],
              ["Lokasi", selected.site || "-"],
              ["Section", selected.section || "-"],
              ["HM/hari | Acuan unit", selected.avgOverride == null ? "-" : formatAvg(selected.avgOverride)+" HM/hari"],
              ["Status", selected.status],
              ["Catatan unit", catatan(selected)],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label} data-popup-wide={popupFactWide(label, value) || undefined} className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
                <dt className="text-[11px] leading-tight text-muted">{label}</dt>
                <dd className="detail-value mt-0.5 break-words text-sm font-semibold leading-snug text-ink" title={value} tabIndex={value.length>60?0:undefined}>{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {selected ? <div className="mt-2.5"><UnitSpoHistory cn={selected.cn} /></div> : null}
        {selected ? (
          <DialogFooter>
            <Link to="/unit/$cn" params={{cn:selected.cn}} className={btnSecondary} onClick={()=>setSelected(null)}>Riwayat lengkap unit</Link>
            {isAdmin ? (
              <RowAction kind="edit" aria-haspopup="dialog" aria-label={`Ubah unit ${selected.cn}`}
                onClick={() => { const item = selected; setSelected(null); onEdit(item); }} />
            ) : null}
          </DialogFooter>
        ) : null}
      </Modal>
    </>
  );
}

function UnitModal({
  draft,
  categories,
  measured,
  onClose,
  onSave,
  onDelete,
  error,
  busy,
}: {
  draft: UnitRec | "new" | null;
  categories: CategoryRec[];
  measured: { cn: string; avg: number | null }[];
  onClose: () => void;
  onSave: (input: {
    originalCn: string;
    cn: string;
    model: string;
    eqType: string;
    kategori: string;
    section: string;
    status: string;
    avgOverride: number | null;
  }) => void;
  onDelete: (cn: string) => void;
  error?: string | null;
  busy?: boolean;
}) {
  const source = draft && draft !== "new" ? draft : null;
  const [cn, setCn] = useState(source?.cn ?? "");
  const [model, setModel] = useState(source?.model ?? "");
  const eqType = source?.eqType ?? "";
  const [kategori, setKategori] = useState(source?.kategori ?? "");
  // Excel MASTER_UNIT!D: category follows the equipment type until picked by hand.
  const [kategoriManual, setKategoriManual] = useState(Boolean(source?.kategori) && source?.kategori !== kategoriFromEqType(source?.eqType ?? "", categories));
  // The native input owns the value so a rapid submit cannot capture an
  // earlier React render. State is used only for dirty-state and the preview.
  const [section, setSection] = useState(source?.section ?? "");
  const sectionPreview=normalizeUnitSection(section);
  const siteName=useSiteName();
  const [status, setStatus] = useState(source?.status ?? "Aktif");
  const [avg, setAvg] = useState(source?.avgOverride == null ? "" : String(source.avgOverride));
  const [fieldErrors, setFieldErrors] = useState<{ cn?: string; avg?: string; kategori?: string; section?:string }>({});
  const categoryMatch=resolveUnitCategory(kategori,categories);
  const measuredAvg = source ? measured.find((item) => item.cn === source.cn)?.avg : null;
  return (
    <Modal key={source?.cn ?? "new-unit"} open={draft != null} title={source ? "Ubah unit" : "Unit baru"} description={`Site: ${siteName} · Hanya site ini.`} dirty={cn!==(source?.cn??"")||model!==(source?.model??"")||eqType!==(source?.eqType??"")||kategori!==(source?.kategori??"")||section!==(source?.section??"")||status!==(source?.status??"Aktif")||avg!==(source?.avgOverride==null?"":String(source.avgOverride))} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          const values=new FormData(event.currentTarget);
          const rawAvg=String(values.get("avgOverride")??"");
          const avgValue = rawAvg.trim() === "" ? null : parseHmPerDay(rawAvg);
          const submittedSection=readUnitSection(values);
          const errors: { cn?: string; avg?: string; kategori?: string; section?:string } = {};
          if(!submittedSection.ok)errors.section=submittedSection.message;
          if (!cn.trim()) errors.cn = "Kode unit (CN) wajib diisi.";
          if (!source&&!categoryMatch.name) errors.kategori = "Kategori wajib untuk unit baru. Pilih Master Kategori.";
          else if (kategori.trim()&&!categoryMatch.name) errors.kategori = "Pilih kategori yang ada di Master Kategori.";
          if (avgValue != null && (!Number.isFinite(avgValue) || avgValue < 0 || avgValue > 24)) errors.avg = "HM per hari harus 0–24. Kosongkan atau isi 0 untuk ikut kategori.";
          setFieldErrors(errors);
          if (errors.cn) { focusMasterField("master-unit-cn"); return; }
          if (errors.avg) { focusMasterField("master-unit-avg"); return; }
          if (errors.kategori) return;
          if(!submittedSection.ok){focusMasterField("master-unit-section");return;}
          onSave({
            originalCn: source?.cn ?? "",
            cn: cn.trim(),
            model,
            // Preserve the original equipment type; selecting a category
            // must not replace EQ_TYPE (e.g. DUMP TRUCK HINO).
            eqType,
            kategori: categoryMatch.name || kategori,
            section:submittedSection.value,
            status,
            avgOverride: avgValue,
          });
        }}
      >
        <FormGrid>
        <Field label="Kode unit (CN)" error={fieldErrors.cn}>
          <Input className="h-9 min-h-9 md:h-8 md:min-h-8" id="master-unit-cn" aria-required="true" value={cn} onChange={(event) => { setCn(event.target.value); setFieldErrors((e) => ({ ...e, cn: undefined })); }} />
        </Field>
        <Field label="Model">
          <Input className="h-9 min-h-9 md:h-8 md:min-h-8" value={model} onChange={(event) => setModel(event.target.value)} />
        </Field>
        <SelectField triggerClassName="h-9 min-h-9 md:h-8 md:min-h-8"
          label="Kategori"
          value={kategori}
          onChange={(next) => {
            setKategori(next);
            setKategoriManual(true);
            setFieldErrors(e=>({...e,kategori:undefined}));
          }}
          options={[
            { value: "", label: source ? "Pertahankan kategori lama" : "Pilih kategori (wajib)" },
            ...(kategori && !categories.some((item) => item.nama === kategori) ? [{ value: kategori, label: `${kategori} · ${categoryMatch.name?`alias → ${categoryMatch.name}`:"tidak terdaftar"}` }] : []),
            ...categories.map((item) => ({ value: item.nama, label: `${item.nama} · ${item.avgHmHari>0?formatAvg(item.avgHmHari)+" HM/hari":"Acuan belum diisi"}` })),
          ]}
        />
        <div className="space-y-1 min-w-0">
          {fieldErrors.kategori?<p role="alert" className="text-xs text-danger">{fieldErrors.kategori}</p>:null}
          {categoryMatch.name&&kategori!==categoryMatch.name?<p className="text-xs text-muted">Pakai nama Master: <strong>{categoryMatch.name}</strong>.</p>:<KategoriHint eqType={eqType} kategori={kategori} manual={kategoriManual} categories={categories} onUse={(nama) => {
            setKategori(nama);
            setKategoriManual(false);
            setFieldErrors(e=>({...e,kategori:undefined}));
          }} />}
        </div>
        <Field label="Section" error={fieldErrors.section}>
          <Input className="h-9 min-h-9 md:h-8 md:min-h-8" id="master-unit-section" name="section" defaultValue={source?.section??""}
            maxLength={SECTION_MAX_LENGTH} onInput={event=>{setSection(event.currentTarget.value);setFieldErrors(e=>({...e,section:undefined}));}}/>
          {sectionPreview?<p className="mt-1 min-w-0 truncate text-xs text-muted" title={sectionPreview}>Disimpan: {sectionPreview}</p>:null}
        </Field>
        <SelectField triggerClassName="h-9 min-h-9 md:h-8 md:min-h-8"
          label="Status pakai"
          value={status}
          onChange={setStatus}
          options={[
            { value: "Aktif", label: "Aktif" },
            { value: "Nonaktif", label: "Nonaktif" },
          ]}
        />
        <Field label="HM/hari | Acuan unit (opsional)" error={fieldErrors.avg}>
          <Input className="h-9 min-h-9 md:h-8 md:min-h-8" id="master-unit-avg" name="avgOverride" inputMode="decimal" placeholder="Kosongkan/0 = pakai kategori" value={avg} onChange={(event) => { setAvg(event.target.value); setFieldErrors((e) => ({ ...e, avg: undefined })); }} />
        </Field>
        {measuredAvg != null && (
          <p className="text-xs text-muted">
            Dari catatan: {measuredAvg.toFixed(1)} HM/hari.
          </p>
        )}
        </FormGrid>
        <DialogFooter>
          {source ? <DeleteButton showLabel label="Hapus" title={`Hapus unit ${source.cn}?`} description="Hanya bisa jika unit belum punya catatan." onConfirm={() => onDelete(source.cn)} /> : null}
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" className="px-3" loading={busy}>Simpan unit</Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}

function ComponentModal({
  draft,
  onClose,
  onSave,
  onDelete,
  error,
  busy,
}: {
  draft: ComponentRec | "new" | null;
  onClose: () => void;
  onSave: (input: { id: number | null; nama: string; spoHm: number; brand: string; status: string }) => void;
  onDelete: (id: number) => void;
  error?: string | null;
  busy?: boolean;
}) {
  const source = draft && draft !== "new" ? draft : null;
  const [nama, setNama] = useState(source?.nama ?? "");
  const siteName=useSiteName();
  const [spo, setSpo] = useState(source ? String(source.spoHm) : "");
  const [brand, setBrand] = useState(source?.brand ?? "");
  const [status, setStatus] = useState(source?.status ?? "Aktif");
  const [fieldErrors, setFieldErrors] = useState<{ nama?: string; spo?: string }>({});
  return (
    <Modal key={source?.id ?? "new-comp"} open={draft != null} title={source ? "Ubah part" : "Part baru"} description={`Site: ${siteName} · Hanya site ini.`} dirty={nama!==(source?.nama??"")||spo!==(source?String(source.spoHm):"")||brand!==(source?.brand??"")||status!==(source?.status??"Aktif")} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          const target = parseStrictInteger(new FormData(event.currentTarget).get("spoHm"),{min:1,max:1_000_000});
          const errors: { nama?: string; spo?: string } = {};
          if (!nama.trim()) errors.nama = "Nama part wajib diisi.";
          if (target.kind !== "valid") errors.spo = "Target HM harus bilangan bulat 1–1.000.000. Tanpa tanda minus atau desimal.";
          setFieldErrors(errors);
          if (errors.nama) { focusMasterField("master-part-nama"); return; }
          if (target.kind !== "valid") { focusMasterField("master-part-target"); return; }
          onSave({ id: source?.id ?? null, nama: nama.trim(), spoHm: target.value, brand, status });
        }}
      >
        <FormGrid>
        <Field label="Nama part" error={fieldErrors.nama}>
          <Input className="h-9 min-h-9 md:h-8 md:min-h-8" id="master-part-nama" aria-required="true" value={nama} onChange={(event) => { setNama(event.target.value); setFieldErrors((e) => ({ ...e, nama: undefined })); }} />
        {correctedPartName(nama)!==nama&&correctedPartName(nama).toUpperCase()!==nama.toUpperCase()?<button type="button" className="text-xs font-semibold text-steel underline underline-offset-2" onClick={()=>{setNama(correctedPartName(nama));setFieldErrors(e=>({...e,nama:undefined}));}}>Gunakan ejaan: {correctedPartName(nama)}</button>:null}
        </Field>
        <Field label="Target HM" error={fieldErrors.spo}>
          <Input className="h-9 min-h-9 md:h-8 md:min-h-8" id="master-part-target" name="spoHm" aria-required="true" inputMode="numeric" value={spo} onChange={(event) => { setSpo(event.target.value); setFieldErrors((e) => ({ ...e, spo: undefined })); }} />
        </Field>
        <Field label="Merek">
          <Input className="h-9 min-h-9 md:h-8 md:min-h-8" value={brand} onChange={(event) => setBrand(event.target.value)} />
        </Field>
        <SelectField triggerClassName="h-9 min-h-9 md:h-8 md:min-h-8"
          label="Status part"
          value={status}
          onChange={setStatus}
          options={[
            { value: "Aktif", label: "Aktif" },
            { value: "Nonaktif", label: "Nonaktif" },
          ]}
        />
        <p className="text-xs text-pretty text-muted sm:col-span-2">Target HM: batas jam pakai. Ubah nama tetap terhubung ke catatan dan backlog; bukti evaluasi lama mungkin perlu ditinjau.</p>
        </FormGrid>
        <DialogFooter>
          {source ? <DeleteButton showLabel label="Hapus" title={`Hapus part ${source.nama}?`} description="Hanya bisa jika part belum pernah dicatat." onConfirm={() => onDelete(source.id)} /> : null}
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" className="px-3" loading={busy}>Simpan part</Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}

function NameModal({
  title,
  draft,
  workCategories,
  workCategoryAvailable,
  onClose,
  onSave,
  onDelete,
  error,
  busy,
}: {
  title: string;
  draft: ProblemRec | "new" | null;
  workCategories:WorkCategory[];
  workCategoryAvailable:boolean;
  onClose: () => void;
  onSave: (input: { id: number | null; nama: string;workCategoryCode?:string|null }) => void;
  onDelete: (id: number) => void;
  error?: string | null;
  busy?: boolean;
}) {
  const source = draft && draft !== "new" ? draft : null;
  const [nama, setNama] = useState(source?.nama ?? "");
  const siteName=useSiteName();
  const initialCode=source?.workCategory?.code??"";
  const [code,setChoice]=useState(initialCode);
  const selectedCategory=workCategories.find(c=>c.code===code);
  const suggestedCategory=workCategories.find(c=>c.code===inferBuiltinWorkCategory(nama)?.code);
  const [namaError, setNamaError] = useState<string | null>(null);
  const [categoryError,setCategoryError]=useState<string|null>(null);
  return (
    <Modal key={source?.id ?? "new-problem"} open={draft != null} title={source ? `Ubah ${title.toLowerCase()}` : `${title} baru`} description={`Site: ${siteName} · Hanya site ini.`} dirty={nama!==(source?.nama??"")||code!==initialCode} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!nama.trim()) {
            setNamaError(`Nama ${title.toLowerCase()} wajib diisi.`);
            focusMasterField("master-nama");
            return;
          }
          const issue=newWorkCategoryIssue(workCategoryAvailable,!source,code);
          setCategoryError(issue);
          if(issue)return;
          onSave({ id: source?.id ?? null, nama: nama.trim(),...(workCategoryAvailable?{workCategoryCode:code||null}:{}) });
        }}
      >
        <FormGrid>
        <Field label={`Nama ${title.toLowerCase()}`} error={namaError}>
          <Input className="h-9 min-h-9 md:h-8 md:min-h-8" id="master-nama" aria-required="true" value={nama} onChange={(event) => { setNama(event.target.value); setNamaError(null); }} />
        {correctedWorkName(nama)!==nama&&correctedWorkName(nama).toUpperCase()!==nama.toUpperCase()?<button type="button" className="text-xs font-semibold text-steel underline underline-offset-2" onClick={()=>{setNama(correctedWorkName(nama));setNamaError(null);}}>Gunakan ejaan: {correctedWorkName(nama)}</button>:null}
        </Field>
        {workCategoryAvailable?<div className="min-w-0"><SelectField label="Kategori pekerjaan" value={code} onChange={value=>{setChoice(value);setCategoryError(null);}} options={[{value:"",label:source?"Belum berkategori (perlu ditinjau)":"Pilih kategori (wajib)"},...workCategories.map(c=>({value:c.code,label:c.label}))]}/>
          {!code&&suggestedCategory?<button type="button" className="mt-1 text-xs font-semibold text-steel underline underline-offset-2" onClick={()=>{setChoice(suggestedCategory.code);setCategoryError(null);}}>Pakai kategori saran: {suggestedCategory.label}</button>:null}
          {categoryError?<p role="alert" className="mt-1 text-xs text-danger">{categoryError}</p>:null}
        </div>:null}
        </FormGrid>
        {selectedCategory?<p className="text-xs text-muted">{WORK_BEHAVIOR_LABEL[selectedCategory.behavior]}{source&&selectedCategory.code!==initialCode?" · Berlaku untuk seluruh riwayat":""}</p>:source&&workCategoryAvailable?<p className="text-xs text-muted">Pekerjaan lama belum berkategori. Lengkapi kategori sesuai aturan site; riwayat tetap aman.</p>:null}
        {source&&nama.trim()!==source.nama?<p className="text-xs text-muted">Nama baru tetap terhubung ke catatan lama; bukti evaluasi dapat perlu ditinjau.</p>:null}
        <DialogFooter>
          {source ? <DeleteButton showLabel label="Hapus" title={`Hapus ${title.toLowerCase()} ${source.nama}?`} description={`Hanya bisa jika ${title.toLowerCase()} ini tidak dipakai catatan.`} onConfirm={() => onDelete(source.id)} /> : null}
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" className="px-3" loading={busy}>Simpan</Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}

function CategoryModal({
  draft,
  onClose,
  onSave,
  onDelete,
  error,
  busy,
}: {
  draft: CategoryRec | "new" | null;
  onClose: () => void;
  onSave: (input: { id: number | null; nama: string; avgHmHari: number }) => void;
  onDelete: (id: number) => void;
  error?: string | null;
  busy?: boolean;
}) {
  const source = draft && draft !== "new" ? draft : null;
  const [nama, setNama] = useState(source?.nama ?? "");
  const siteName=useSiteName();
  const [avg, setAvg] = useState(source ? String(source.avgHmHari) : "");
  const [fieldErrors, setFieldErrors] = useState<{ nama?: string; avg?: string }>({});
  return (
    <Modal key={source?.id ?? "new-cat"} open={draft != null} title={source ? "Ubah kategori" : "Kategori baru"} description={`Site: ${siteName} · Hanya site ini.`} dirty={nama!==(source?.nama??"")||avg!==(source?String(source.avgHmHari):"")} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          const avgValue = parseHmPerDay(String(new FormData(event.currentTarget).get("avgHmHari")??""));
          const errors: { nama?: string; avg?: string } = {};
          if (!nama.trim()) errors.nama = "Nama kategori wajib diisi.";
          if (!Number.isFinite(avgValue) || avgValue < 0 || avgValue > 24) errors.avg = "HM/hari harus 0–24. Isi 0 bila acuan belum tersedia.";
          setFieldErrors(errors);
          if (errors.nama) { focusMasterField("master-kategori-nama"); return; }
          if (errors.avg) { focusMasterField("master-kategori-avg"); return; }
          onSave({ id: source?.id ?? null, nama: nama.trim(), avgHmHari: avgValue });
        }}
      >
        <FormGrid>
        <Field label="Nama kategori" error={fieldErrors.nama}>
          <Input className="h-9 min-h-9 md:h-8 md:min-h-8" id="master-kategori-nama" aria-required="true" value={nama} onChange={(event) => { setNama(event.target.value); setFieldErrors((e) => ({ ...e, nama: undefined })); }} />
        </Field>
        <Field label="HM/hari | Acuan kategori" error={fieldErrors.avg}>
          <Input className="h-9 min-h-9 md:h-8 md:min-h-8" id="master-kategori-avg" name="avgHmHari" aria-required="true" inputMode="decimal" value={avg} onChange={(event) => { setAvg(event.target.value); setFieldErrors((e) => ({ ...e, avg: undefined })); }} />
        </Field>
        <p className="text-xs text-pretty text-muted sm:col-span-2">Untuk jadwal ganti bila unit tanpa HM/hari sendiri. 0 = acuan belum tersedia.</p>
        </FormGrid>
        <DialogFooter>
          {source ? <DeleteButton showLabel label="Hapus" title={`Hapus kategori ${source.nama}?`} description="Hanya bisa jika kategori tidak dipakai unit." onConfirm={() => onDelete(source.id)} /> : null}
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" className="px-3" loading={busy}>Simpan kategori</Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}

function KategoriHint({
  eqType,
  kategori,
  manual,
  categories,
  onUse,
}: {
  eqType: string;
  kategori: string;
  manual: boolean;
  categories: CategoryRec[];
  onUse: (nama: string) => void;
}) {
  const saran = kategoriFromEqType(eqType, categories);
  if (!eqType.trim()) return <p className="-mt-1 text-xs text-muted">Pilih kategori unit.</p>;
  if (!saran) return <p className="-mt-1 text-xs text-muted">Tidak ada saran kategori. Pilih sendiri.</p>;
  if (saran === kategori) return <p className="-mt-1 text-xs text-muted">Otomatis dari tipe alat: {saran}.</p>;
  return (
    <p className="-mt-1 text-xs text-muted">
      Saran dari tipe alat: {saran}.{" "}
      {manual ? (
        <button type="button" className="inline-flex min-h-9 items-center text-steel underline underline-offset-4" onClick={() => onUse(saran)}>
          Pakai saran
        </button>
      ) : null}
    </p>
  );
}
