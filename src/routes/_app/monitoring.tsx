import { syncAfterMutation } from "@/lib/mutation-sync";
import { useCardPagination } from "@/lib/use-card-pagination";
import { PartChangeStamp } from "@/components/part-change-stamp";
import { CompactRecordGrid } from "@/components/compact-record-grid";
import { STATUS_LABEL } from "@/lib/status-label";
import { useMediaQuery } from "@/lib/use-media";
import { missingPartDataText, partDataAction, DATA_INCOMPLETE_HELP, partPlanRateText, absolutePartTarget, partTargetDateLabel } from "@/lib/part-data-label";
import { filterTriggerLabel } from "@/lib/filter-label";
import { RemainingHm } from "@/components/remaining-hm";
import { Popover, ActionPopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DatePicker } from "@/components/date-picker";
import { Badge } from "@/components/ui/badge";
import { PageControls } from "@/components/ui/page-controls";
import { DialogFooter } from "@/components/ui/dialog";
import { PageHeader } from "@/components/page-header";
import { BentoGrid } from "@/components/ui/bento-grid";
import { KpiCard } from "@/components/ui/kpi-card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { LayoutGrid, ListFilter, TableProperties, RotateCcw, SlidersHorizontal, Search, AlertTriangle, ShieldCheck, Layers3, Wrench, CalendarCog, Clock, Gauge, Download, ChevronRight } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useIsAdmin, useSnapshot, useSiteKode, adminErrorMessage } from "@/lib/role";
import { savePlanThresholds } from "@/lib/plan-settings-api";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { FormGrid, ListRow, Modal, Picker, SectionCard, StatusBadge, Toolbar } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/empty-state";
import { btnPrimary, btnSecondary, buttonClass, inlineTouchLinkClass } from "@/lib/button-style";
import { PartCard, PartDetailContent } from "@/components/part-card";
import { EditEvent } from "@/components/edit-event";
import { SectionMultiPicker, matchesSections, sectionFilterLabel, sectionOf, sectionOptions } from "@/components/section-filter";

import { ExcelBar } from "@/components/excel-bar";
import { barFraction } from "@/components/viz";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { eventDetailRows } from "@/lib/chart-detail";


import { avgChecksByUnit, cardNumbers, displaySisaEstimasiHm, displaySisaHm, signedDays } from "@/lib/part-display";

import { formatAvg, formatDate, formatHm } from "@/lib/format";
import { countStatus } from "@/lib/insights";
import { monthKey, monthLabel, type EventRec, type PartRow, type StatusName } from "@/lib/engine";


/** Batas jadwal dari setting admin site ini (default: siapkan 2 bulan, segera 1 bulan). */
function prepareBand(prepareMonths: number, urgentMonths: number): string {
  return urgentMonths < prepareMonths
    ? `jadwal >${urgentMonths} hingga ${prepareMonths} bulan lagi`
    : "Tidak ada rentang terpisah";
}
function urgentBand(urgentMonths: number): string {
  return urgentMonths === 0 ? "jatuh tempo atau lewat" : `perkiraan ≤${urgentMonths} bulan atau lewat`;
}

const STATUS_RANK: Record<StatusName, number> = {
  OVERDUE: 0,
  "CEK HM": 1,
  "URGENT PREPARE": 2,
  "PREPARE PART": 3,
  AMAN: 4,
};

type MonitoringSearch = {
  status?: "aksi" | "non-prioritas" | "perawatan" | "hm" | "belum" | "data" | StatusName;
  section?: string;
  komponen?: string;
  month?: string;
  pasang?: string;
  scope?: "terpasang-berstatus";
};

function validateSearch(search: Record<string, unknown>): MonitoringSearch {
  const out: MonitoringSearch = {};
  const status = search.status;
  if (status === "aksi" || status === "non-prioritas" || status === "perawatan" || status === "hm" || status === "belum" || status === "data" || status === "AMAN" || status === "PREPARE PART" || status === "URGENT PREPARE" || status === "CEK HM" || status === "OVERDUE") {
    out.status = status;
  }
  if (typeof search.section === "string" && search.section.trim() && search.section.length < 300) out.section = search.section;
  if (typeof search.komponen === "string" && search.komponen.trim() && search.komponen.length < 120) out.komponen = search.komponen;
  if (typeof search.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(search.month)) out.month = search.month;
  if (typeof search.pasang === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(search.pasang)) out.pasang = search.pasang;
  if(search.scope==="terpasang-berstatus")out.scope="terpasang-berstatus";
  return out;
}

export const Route = createFileRoute("/_app/monitoring")({
  validateSearch,
  component: MonitoringPage,
});

function MonitoringPage() {
  const [tab, setTab] = useState<"parts" | "history">("parts");
  return <div className="min-w-0 space-y-2"><div role="group" aria-label="Menu monitoring" className="grid w-full grid-cols-2 gap-1 rounded-xl border border-line bg-soft p-1 sm:w-96">{([["parts","Daftar Part","Daftar part"],["history","Riwayat pergantian","Riwayat pergantian"]] as const).map(([key,label,full]) => <button key={key} type="button" aria-pressed={tab === key} aria-label={full} onClick={() => setTab(key)} className={`min-h-9 min-w-0 truncate rounded-lg px-2 text-[13px] font-semibold ${tab === key ? "bg-card text-steel" : "text-muted"}`}>{label}</button>)}</div>{tab === "parts" ? <MonitoringParts /> : <ReplacementHistory />}</div>;
}

function MonitoringParts() {
  const { parts, components, events, today, thresholds } = useSnapshot();
  const site = useSiteKode();
  const isAdmin = useIsAdmin();
  const router = useRouter();
  const [planOpen, setPlanOpen] = useState(false);
  const [prepareMonths, setPrepareMonths] = useState(String(thresholds.prepareMonths));
  const [urgentMonths, setUrgentMonths] = useState(String(thresholds.urgentMonths));
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  async function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prepare = Number(prepareMonths), urgent = Number(urgentMonths);
    if (!Number.isInteger(prepare) || prepare < 1 || prepare > 12 || !Number.isInteger(urgent) || urgent < 0 || urgent > prepare) { setPlanError("Batas segera harus lebih kecil atau sama dengan batas persiapan."); return; }
    setPlanBusy(true); setPlanError(null);
    try {
      await savePlanThresholds({ data: { site, prepareMonths: prepare, urgentMonths: urgent } });
      setPlanOpen(false);await syncAfterMutation(router,"Batas rencana disimpan.");
    } catch (error) { setPlanError(adminErrorMessage(error)); }
    finally { setPlanBusy(false); }
  }
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/monitoring" });
  const [query, setQuery] = useState("");
  const [aktifOnly, setAktifOnly] = useState(true);
  const wideView = useMediaQuery("(min-width: 768px)");
  const [viewChoice, setView] = useState<"kartu" | "tabel" | "ringkas" | null>(null);
  const view = wideView ? (viewChoice==="kartu"?"kartu":"tabel") : (viewChoice??"ringkas");
  const resetFilters=()=>{patch({status:undefined,komponen:undefined,section:undefined,month:undefined,pasang:undefined,scope:undefined});setQuery("");setSort("jadwal");setAktifOnly(true);};
  const [sort, setSort] = useState<"jadwal" | "sisa" | "unit">("jadwal");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState({ komponen: "", sections: [] as string[], sort: "jadwal" as "jadwal" | "sisa" | "unit", aktifOnly: true, month:"", pasang:"", scope:"" as ""|"terpasang-berstatus" });
  const sections = useMemo(() => sectionOptions(parts), [parts]);
  const selectedSections = useMemo(() => (search.section ? search.section.split(",").map((v) => v.trim()).filter(Boolean) : []), [search.section]);

  function openAdvancedFilters() {
    setDraft({ komponen: search.komponen ?? "", sections: selectedSections, sort, aktifOnly, month:search.month??"", pasang:search.pasang??"", scope:search.scope??"" });
    setFiltersOpen(true);
  }

  function applyAdvancedFilters() {
    patch({ komponen: draft.komponen || undefined, section: draft.sections.length ? draft.sections.join(",") : undefined, month:draft.month||undefined, pasang:draft.pasang||undefined, scope:draft.scope||undefined });
    setSort(draft.sort);
    setAktifOnly(draft.aktifOnly);
    setFiltersOpen(false);
  }

  function patch(partial: Partial<MonitoringSearch>) {
    navigate({
      replace: true,
      search: (prev) => {
        const next = { ...prev, ...partial };
        return validateSearch(next);
      },
    });
  }

  const avgChecks = useMemo(() => avgChecksByUnit(events, parts), [events, parts]);
  const scoped = parts.filter((part) => {
    if (search.scope === "terpasang-berstatus" && (!part.aktif || !part.status)) return false;
    if (aktifOnly && !part.aktif) return false;
    if (search.komponen && part.komponen !== search.komponen) return false;
    if (!matchesSections(sectionOf(part), selectedSections)) return false;
    if (search.month && (!part.tglPlan || monthKey(part.tglPlan) !== search.month)) return false;
    if (search.pasang && monthKey(part.tglGanti) !== search.pasang) return false;
    if (query.trim()) {
      const hay = `${part.cn} ${part.komponen} ${part.section} ${part.site} ${part.mechanicName ?? ""}`.toLowerCase();
      if (!hay.includes(query.trim().toLowerCase())) return false;
    }
    return true;
  });
  const scopedInstalled = scoped.filter((part) => part.aktif);
  const counts = countStatus(scopedInstalled);
  const berstatus = counts.AMAN + counts["PREPARE PART"] + counts["URGENT PREPARE"] + counts["CEK HM"] + counts.OVERDUE;
  const tanpaStatus = scopedInstalled.length - berstatus;
  const rows = scoped.filter((part) => {
    if (!search.status) return true;
    if (!part.aktif) return false;
    if (search.status === "data") return part.status == null;
    if (search.status === "aksi") return part.status === "URGENT PREPARE" || part.status === "OVERDUE";
    if (search.status === "non-prioritas") return part.status !== "URGENT PREPARE" && part.status !== "OVERDUE";
    if (search.status === "perawatan") return part.status === "URGENT PREPARE" || part.status === "PREPARE PART";
    if (search.status === "hm") return part.hmGanti == null;
    if (search.status === "belum") return part.hmGanti != null && !part.tglPlan && part.status!=="OVERDUE";
    return part.status === search.status;
  });
  const ordered = [...rows].sort((a, b) => {
    if (sort === "unit") return a.cn.localeCompare(b.cn, "id") || a.komponen.localeCompare(b.komponen, "id");
    if (sort === "sisa") return (displaySisaHm(a,today) ?? Number.POSITIVE_INFINITY) - (displaySisaHm(b,today) ?? Number.POSITIVE_INFINITY) || a.cn.localeCompare(b.cn, "id");
    const rank = (part: PartRow) => (part.status ? STATUS_RANK[part.status] : 5);
    return rank(a) - rank(b) || (a.tglPlan ?? "9999").localeCompare(b.tglPlan ?? "9999") || a.cn.localeCompare(b.cn, "id");
  });
  const shownUnits = new Set(ordered.map((part) => part.cn));
  const activeFilters = [
    search.status ? { key: "status" as const, label: ({
      aksi: "Prioritas segera (siapkan/ganti)",
      "non-prioritas":"Selain prioritas segera",
      perawatan: "Siapkan + segera siapkan part",
      hm: "HM saat ganti belum diisi",
      belum: "Jadwal belum tersedia (HM ganti ada)",
      data: "Data belum lengkap",
      OVERDUE: STATUS_LABEL.OVERDUE,
      "CEK HM": "Update HM",
      "URGENT PREPARE": STATUS_LABEL["URGENT PREPARE"],
      "PREPARE PART": STATUS_LABEL["PREPARE PART"],
      AMAN: STATUS_LABEL.AMAN,
    } satisfies Record<NonNullable<MonitoringSearch["status"]>, string>)[search.status] } : null,
    search.komponen ? { key: "komponen" as const, label: `Part: ${search.komponen}` } : null,
    selectedSections.length ? { key: "section" as const, label: sectionFilterLabel(selectedSections) } : null,
    search.month ? { key: "month" as const, label: `Jadwal: ${monthLabel(search.month)}` } : null,
    search.pasang ? { key: "pasang" as const, label: `Dipasang: ${monthLabel(search.pasang)}` } : null,
    search.scope ? { key:"scope" as const,label:"Masih terpasang, status terhitung" } : null,
    query.trim() ? { key: "query" as const, label: `Cari: ${query.trim()}` } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);
  const advancedLabels=[...activeFilters.filter(item=>item.key!=="status"&&item.key!=="query").map(item=>item.label),...(sort!=="jadwal"?["Urutan khusus"]:[]),...(!aktifOnly?["Termasuk riwayat"]:[])];

  return (
    <div className="min-w-0 space-y-2">
      <PageHeader className="monitor-header" icon={ListFilter} title="Daftar Part"
        description={<>{ordered.length.toLocaleString("id-ID")} part · {new Set(ordered.map(part=>part.cn)).size.toLocaleString("id-ID")} unit
            {search.month ? ` · Jadwal ${monthLabel(search.month)}` : ""}
            {search.pasang ? ` · Dipasang ${monthLabel(search.pasang)}` : ""}</>}
        actions={<div className="flex min-w-0 items-center gap-1.5">
          {isAdmin ? <button type="button" className={buttonClass("secondary", { size: "sm" })+" min-w-0 w-full whitespace-nowrap sm:w-auto sm:flex-none"} aria-label="Atur batas status" title="Atur batas jadwal Siapkan part dan Segera siapkan" onClick={() => { setPrepareMonths(String(thresholds.prepareMonths)); setUrgentMonths(String(thresholds.urgentMonths)); setPlanError(null); setPlanOpen(true); }}><CalendarCog className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="hidden sm:inline">Atur batas status</span><span className="sm:hidden">Jadwal</span></button> : null}
        </div>} />

      <Modal open={planOpen} size="md" title="Atur batas status" description="Atur kapan part perlu disiapkan. Ini tidak mengubah HM atau tanggal penggantian." onClose={() => { if (!planBusy) setPlanOpen(false); }}>
        <form className="space-y-2" onSubmit={(event) => { void savePlan(event); }}>
          <FormGrid>
          <Picker label="Siapkan part: jadwal dalam" value={prepareMonths} options={[1,2,3,4,5,6,9,12].map(n => ({value:String(n),label:`${n} bulan`}))} onChange={v=>{setPrepareMonths(v); if(Number(urgentMonths)>Number(v))setUrgentMonths(v);}} />
          <Picker label="Segera siapkan: jadwal dalam" value={urgentMonths} options={Array.from({length:Number(prepareMonths)+1},(_,n)=>({value:String(n),label:n===0?"0 bulan (jatuh tempo)":`${n} bulan`}))} onChange={setUrgentMonths} />
          </FormGrid>
          <p className="text-xs leading-relaxed text-muted">Siapkan part: {prepareBand(Number(prepareMonths), Number(urgentMonths))}. Segera siapkan: {urgentBand(Number(urgentMonths))}. HM lama perlu diperbarui. Status part dihitung ulang.</p>
          {planError ? <p role="alert" className="text-xs text-danger">{planError}</p> : null}
          <DialogFooter><button type="button" disabled={planBusy} className={btnSecondary} onClick={()=>setPlanOpen(false)}>Batal</button><button type="submit" disabled={planBusy} className={btnPrimary}>{planBusy?"Menyimpan…":"Simpan batas status"}</button></DialogFooter>
        </form>
      </Modal>



      {/* Sticky di bawah header HP (tinggi header ±6,5rem); z-30 di bawah header z-40 dan dialog z-50. */}
      <section aria-label="Pencarian dan filter monitoring" className="min-w-0">
        <div className="rounded-2xl border border-line bg-card p-2.5">
          <Toolbar className="monitor-toolbar [&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0"
            search={<label className="relative block min-w-0">
              <span className="sr-only">Cari unit, part, Section, atau mekanik</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input className="w-full pl-9" type="search" placeholder="Cari unit, part, mekanik…" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>}
            filters={<Picker label="Status part terpasang" value={search.status ?? ""} placeholder="Semua status" options={[{value:"",label:"Semua status"},{value:"AMAN",label:STATUS_LABEL.AMAN},{value:"PREPARE PART",label:STATUS_LABEL["PREPARE PART"]},{value:"URGENT PREPARE",label:STATUS_LABEL["URGENT PREPARE"]},{value:"CEK HM",label:"Update HM"},{value:"OVERDUE",label:STATUS_LABEL.OVERDUE},{value:"aksi",label:"Prioritas segera (siapkan/ganti)"},{value:"non-prioritas",label:"Selain prioritas segera"},{value:"perawatan",label:"Siapkan part + segera siapkan part"},{value:"hm",label:"HM saat ganti belum diisi"},{value:"belum",label:"Jadwal belum tersedia (HM ganti ada)"},{value:"data",label:"Data belum lengkap"}]} onChange={(value) => patch({ status: value ? value as MonitoringSearch["status"] : undefined, ...(value==="data"||value==="hm"||value==="belum"?{scope:undefined,month:undefined}:{}) })} />}
            actions={<>
              {(activeFilters.length > 0 || query.trim() || sort !== "jadwal" || !aktifOnly) && <button type="button" className={btnSecondary+" monitor-reset"} aria-label="Atur ulang filter monitoring" title="Atur ulang semua filter"
                onClick={resetFilters}>
                <RotateCcw className="size-4 shrink-0" aria-hidden="true" /><span className="hidden md:inline">Atur ulang</span>
              </button>}
              <button type="button" className={`${btnSecondary} min-w-0 gap-1 px-2 ${filtersOpen ? "border-steel bg-soft" : ""}`} aria-haspopup="dialog" aria-label="Filter lainnya monitoring" title={advancedLabels.join(" · ")||"Filter lainnya"} onClick={openAdvancedFilters}>
                <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="min-w-0 max-w-[12rem] truncate">{filterTriggerLabel(advancedLabels)}</span>
              </button>
            </>}
          />
        </div>
      </section>

      <section aria-label="Ringkasan status part" className="min-w-0 space-y-1.5">
        <BentoGrid layout="status" className="compact-filter-grid" role="group" aria-label="Status cepat, ketuk untuk menyaring">
          {([
            { id: "AMAN", title: STATUS_LABEL.AMAN, value: counts.AMAN, icon: ShieldCheck, tone: "ok" },
            { id: "PREPARE PART", title: STATUS_LABEL["PREPARE PART"], value: counts["PREPARE PART"], icon: Clock, tone: "prepare" },
            { id: "URGENT PREPARE", title: STATUS_LABEL["URGENT PREPARE"], value: counts["URGENT PREPARE"], icon: AlertTriangle, tone: "urgent" },
            { id: "CEK HM", title: STATUS_LABEL["CEK HM"], value: counts["CEK HM"], icon: Gauge, tone: "hm" },
            { id: "OVERDUE", title: STATUS_LABEL.OVERDUE, value: counts.OVERDUE, icon: Wrench, tone: "danger" },
          ] as const).map((card) => {
            const active = search.status === card.id;
            return (
              <KpiCard key={card.id} pressed={active} onClick={() => patch({ status: active ? undefined : card.id })}
                className="compact-filter-kpi" icon={card.icon} tone={card.tone} label={card.title} value={card.value.toLocaleString("id-ID")} unit="part" />
            );
          })}
        </BentoGrid>
        <p className="text-[11px] tabular-nums text-muted">{berstatus.toLocaleString("id-ID")}/{scopedInstalled.length.toLocaleString("id-ID")} part terpasang berstatus{tanpaStatus > 0 ? <> · <button type="button" className="font-semibold text-steel underline-offset-2 hover:underline" title={DATA_INCOMPLETE_HELP} onClick={()=>patch({status:"data",scope:undefined,month:undefined})}>{tanpaStatus.toLocaleString("id-ID")} part datanya belum lengkap</button></> : null}</p>
      </section>



      <Modal open={filtersOpen} size="md" title="Filter lanjutan" description="" onClose={() => setFiltersOpen(false)}>
        <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); applyAdvancedFilters(); }}>
          <FormGrid className="grid-cols-2 gap-2">
            <Picker label="Part" value={draft.komponen} placeholder="Semua part" options={[{ value: "", label: "Semua part" }, ...components.map((item) => ({ value: item.nama, label: item.nama }))]} onChange={(value) => setDraft((prev) => ({ ...prev, komponen: value }))} />
            <SectionMultiPicker value={draft.sections} options={sections} onChange={(value) => setDraft((prev) => ({ ...prev, sections: value }))} />
            <Picker label="Bulan rencana ganti" value={draft.month} options={[{value:"",label:"Semua bulan"},...[...new Set([...parts.flatMap(p=>p.tglPlan?[monthKey(p.tglPlan)]:[]),...(draft.month?[draft.month]:[])])].sort().map(value=>({value,label:monthLabel(value)}))]} onChange={value=>setDraft(prev=>({...prev,month:value}))}/>
            <Picker label="Bulan pemasangan" value={draft.pasang} options={[{value:"",label:"Semua bulan"},...[...new Set([...parts.map(p=>monthKey(p.tglGanti)),...(draft.pasang?[draft.pasang]:[])])].sort().reverse().map(value=>({value,label:monthLabel(value)}))]} onChange={value=>setDraft(prev=>({...prev,pasang:value}))}/>
            <div className="col-span-2"><Picker label="Cakupan data" value={draft.scope} options={[{value:"",label:"Semua sesuai filter"},{value:"terpasang-berstatus",label:"Masih terpasang, status terhitung"}]} onChange={value=>setDraft(prev=>({...prev,scope:value==="terpasang-berstatus"?value:""}))}/></div>
            <div className="col-span-2">
              <Picker label="Urutkan" value={draft.sort} placeholder="Prioritas status, lalu jadwal" options={[{ value: "jadwal", label: "Prioritas status, lalu jadwal" }, { value: "sisa", label: "Sisa HM terkecil" }, { value: "unit", label: "Nomor unit" }]} onChange={(value) => setDraft((prev) => ({ ...prev, sort: value as "jadwal" | "sisa" | "unit" }))} />
            </div>
          </FormGrid>
          <label className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-xl border border-line bg-soft/50 px-3 py-2">
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">Hanya terpasang</span>
              <span className="block break-words text-xs text-muted">{draft.scope?"Cakupan grafik hanya mencakup part terpasang berstatus.":"Sembunyikan yang sudah diganti"}</span>
            </span>
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-steel" checked={draft.scope ? true : draft.aktifOnly} disabled={Boolean(draft.scope)} onChange={(event) => setDraft((prev) => ({ ...prev, aktifOnly: event.target.checked }))} />
          </label>
          <DialogFooter>
            <button type="button" className={btnSecondary} onClick={() => setDraft({ komponen: "", sections: [], sort: "jadwal", aktifOnly: true, month:"", pasang:"", scope:"" })}>Atur ulang</button>
            <button type="submit" className={btnPrimary} aria-label="Terapkan filter monitoring">Terapkan</button>
          </DialogFooter>
        </form>
      </Modal>

      <section aria-label="Hasil pencarian part" className="min-w-0 space-y-2">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="hidden min-w-0 md:block">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base">
              {view === "kartu" ? <LayoutGrid className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /> : <TableProperties className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" />}
              Hasil pencarian
            </h2>

          </div>
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:shrink-0">
            <div className="grid min-w-0 flex-1 grid-cols-3 md:grid-cols-2 items-center gap-0.5 rounded-xl border border-line bg-soft p-1 sm:w-64 md:w-44 sm:flex-none" role="group" aria-label="Tampilan data">
              <button type="button" onClick={() => setView("ringkas")} aria-pressed={view === "ringkas"} className={`md:hidden inline-flex min-h-9 min-w-0 items-center justify-center rounded-lg px-1 text-[12px] font-semibold ${view === "ringkas" ? "bg-card text-steel" : "text-muted"}`}>Ringkas</button>
              <button type="button" onClick={() => setView("kartu")} aria-pressed={view === "kartu"} className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 truncate rounded-lg px-1 text-[12px] md:px-2.5 md:text-[13px] font-semibold ${view === "kartu" ? "bg-card text-steel" : "text-muted"}`}><LayoutGrid className="hidden h-4 w-4 shrink-0 md:block" aria-hidden="true" /> Kartu</button>
              <button type="button" onClick={() => setView("tabel")} aria-pressed={view === "tabel"} className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 truncate rounded-lg px-1 text-[12px] md:px-2.5 md:text-[13px] font-semibold ${view !== "kartu" ? "md:bg-card md:text-steel" : "text-muted"} ${view === "tabel" ? "bg-card text-steel" : "text-muted"}`}><TableProperties className="hidden h-4 w-4 shrink-0 md:block" aria-hidden="true" /> Tabel</button>
            </div>
            <Popover><PopoverTrigger asChild><button type="button" aria-label="Unduh Excel" className={btnSecondary+" shrink-0"}><Download size={16} aria-hidden="true"/> Excel</button></PopoverTrigger><ActionPopoverContent align="end">
            <ExcelBar
              mode="monitoring"
              quiet
              compactRow
              parts={ordered}
              events={events.filter((event) => shownUnits.has(event.cn))}
              all={{ parts, events }}
              today={today}
            />
            </ActionPopoverContent></Popover>
          </div>
        </div>
        {!ordered.length ? <EmptyState compact message="0 part sesuai filter." action={{label:"Atur ulang",onClick:resetFilters}}/> : view === "kartu" ? (
          <CardPages key={`${query}|${JSON.stringify(search)}|${aktifOnly}|${sort}`} rows={ordered} today={today} avgChecks={avgChecks} />
        ) : (
          <FullTable mobileTable={view==="tabel"} key={`${query}|${JSON.stringify(search)}|${aktifOnly}|${sort}`} rows={ordered} today={today} />
        )}
      </section>
    </div>
  );
}

/** Paginated card layout. Matches table pagination while preserving compact cards. */
function CardPages({ rows, today, avgChecks }: { rows: PartRow[]; today: string; avgChecks: ReturnType<typeof avgChecksByUnit> }) {
  const [page, setPage] = useState(1);
  const {gridRef,perPage,setPerPage,sizes} = useCardPagination([12,24,48],setPage);
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const visible = rows.slice((currentPage - 1) * perPage, currentPage * perPage);
  const start = rows.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, rows.length);
  const seen = new Set<string>();

  if (!rows.length) return <EmptyState compact message="0 part sesuai filter." />;

  return (
    <div className="min-w-0 space-y-2">
      <CompactRecordGrid className="gap-2" gridRef={gridRef}>
        {visible.map((part) => {
          const firstOfUnit = !seen.has(part.cn);
          seen.add(part.cn);
          return (
            <PartCard key={part.id} part={part} today={today} compact avgCheck={firstOfUnit ? (avgChecks.get(part.cn) ?? null) : null} />
          );
        })}
      </CompactRecordGrid>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-card px-3 py-2 sm:px-4">
        <p className="text-xs tabular-nums text-muted" aria-live="polite">
          {start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {rows.length.toLocaleString("id-ID")} part
        </p>
        <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} sizes={sizes} onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} noun="Kartu" />
      </div>
    </div>
  );
}

/** Full comparison columns on wide screens, readable three-column table on phones.
 * "Lihat" uses the same shared Modal as other MEKTEK pages, never an expanding table row.
 */
function FullTable({ rows, today, mobileTable }: { rows: PartRow[]; today: string; mobileTable: boolean }) {
  const snapshot = useSnapshot();
  const isAdmin = useIsAdmin();
  const router = useRouter();
  const [selected, setSelected] = useState<PartRow | null>(null);
  const [editing, setEditing] = useState<PartRow | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const visible = rows.slice((currentPage - 1) * perPage, currentPage * perPage);
  const start = rows.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, rows.length);
  const editRecord = editing ? snapshot.events.find((event) => event.id === editing.id) : null;
  const head = "whitespace-nowrap";
  const cell = "text-[13px]";
  const desktop = "hidden lg:table-cell";
  const wide = "hidden xl:table-cell";

  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
        {!mobileTable?<div className="mobile-record-list bg-soft/50 p-2 md:hidden" aria-label="Daftar monitoring part">
          {visible.map((part) => {
            const sisaHm = displaySisaHm(part, today);
            const sisaEst = displaySisaEstimasiHm(part, today);
            const sisaHari = cardNumbers(part, today).sisaHari;
            return (
            <ListRow key={part.id}
              title={part.komponen}
              className="monitoring-record"
              meta={<><Link to="/unit/$cn" params={{ cn: part.cn }} className={`${inlineTouchLinkClass} break-all font-mono font-bold text-steel hover:underline`}>{part.cn}</Link> · {sectionOf(part)}</>}
              metaDetail={<div className="min-w-0 space-y-0.5 leading-snug">
                <PartChangeStamp part={part}/>
                {part.aktif?<><p className="break-words text-[11px] tabular-nums">HM terakhir | {part.hmTerakhir==null?"—":formatHm(part.hmTerakhir)+" HM"} · Target umur {part.spoHm==null||part.spoHm<=0?"—":formatHm(part.spoHm)+" HM"}</p>
                <p className="break-words text-[11px] tabular-nums">{partTargetDateLabel(part)} | {part.tglPlan?formatDate(part.tglPlan):"Belum tersedia"}{sisaHari!=null?" · "+signedDays(sisaHari):""}</p>
                <p>Umur aktual | {part.aktual==null?"—":formatHm(part.aktual)+" HM"}</p><p>HM target ganti | {absolutePartTarget(part)==null?"—":formatHm(absolutePartTarget(part))+" HM"}</p><p className="break-words">HM/hari | Acuan: {partPlanRateText(part)}</p>{!part.tglPlan?<p className="break-words text-[11px] text-muted">{missingPartDataText(part)}</p>:null}</>:<p className="text-[11px]">Umur hingga diganti | {part.lifetimeRiwayat==null?"—":formatHm(part.lifetimeRiwayat)+" HM"}</p>}
              </div>}
              value={part.aktif?<RemainingHm actual={sisaHm} estimate={sisaEst} status={part.status} date={part.tglDasar ? formatDate(part.tglDasar) : undefined}/>:<span className="text-muted">Riwayat</span>}
              badge={part.aktif ? <StatusBadge status={part.status} reason={part.status==null?missingPartDataText(part):undefined} /> : <Badge tone="history" title="Sudah diganti"><span className="truncate">Sudah diganti</span></Badge>}
              onOpen={() => setSelected(part)} openLabel={`Lihat detail ${part.cn} ${part.komponen}`}
            />
            );
          })}
          {!visible.length ? <EmptyState compact message="0 part sesuai filter." /> : null}
        </div>:null}
        {mobileTable?<p className="px-3 py-1 text-xs text-muted md:hidden">Geser tabel untuk kolom lainnya.</p>:null}
        <div className={`min-w-0 overflow-x-auto md:block ${mobileTable?"block":"hidden"}`} role="region" aria-label="Tabel monitoring part" tabIndex={0}>
          <Table className="w-full min-w-[54rem] table-fixed text-left xl:min-w-[75rem]"><colgroup><col className="hidden w-10 lg:table-column"/><col/><col/><col className="hidden xl:table-column"/><col className="hidden xl:table-column"/><col className="w-[8rem]"/><col className="w-[8rem]"/><col className="hidden w-24 xl:table-column"/><col className="w-48"/><col className="w-36"/><col className="w-28"/><col className="w-8"/></colgroup>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className={`${head} hidden lg:table-cell`}>No</TableHead>
                <TableHead scope="col" className={head}>Kode unit</TableHead>
                <TableHead scope="col" className={head}>Part</TableHead>
                <TableHead scope="col" className={`${head} ${wide}`}>Model</TableHead>
                <TableHead scope="col" className={`${head} ${wide}`}>Section</TableHead>
                <TableHead scope="col" className={head} title="Tanggal dan angka HM saat penggantian/pemasangan part ini">Tanggal ganti</TableHead>
                <TableHead scope="col" className={`${head} text-right`}>HM terakhir</TableHead>
                <TableHead scope="col" className={`${head} ${wide} text-right`}>Target umur</TableHead>
                <TableHead scope="col" className={`${head} text-right`} title="Sisa HM aktual">Sisa HM | Aktual</TableHead>
                <TableHead scope="col" className={head}>Status</TableHead>
                <TableHead scope="col" className={head} title="Perkiraan ganti atau tanggal target HM tercapai">Tanggal target</TableHead>
                <TableHead scope="col" className={`${head} w-10 px-2`}><span className="sr-only">Detail</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((part, index) => (
                <TableRow key={part.id} className="cursor-pointer" onClick={() => setSelected(part)} title={`Lihat detail ${part.cn} ${part.komponen}`}>
                  <TableCell className={`${cell} ${desktop} tabular-nums text-muted`}>{start + index}</TableCell>
                  <TableCell className={`${cell} min-w-0 font-mono font-bold text-steel`}><Link to="/unit/$cn" params={{ cn: part.cn }} className="block truncate leading-snug hover:underline" title={part.cn} onClick={(event) => event.stopPropagation()}>{part.cn}</Link><span className="block truncate font-sans text-[11px] font-normal text-muted xl:hidden" title={sectionOf(part)}>{sectionOf(part)}</span></TableCell>
                  <TableCell className={`${cell} min-w-0`}><span className="block truncate font-semibold text-ink" title={part.komponen}>{part.komponen}</span><span className="block truncate text-[11px] text-muted" title={part.problem||"Jenis pekerjaan belum diisi"}>{part.problem||"Jenis pekerjaan belum diisi"}</span>{part.aktif?<span className="block truncate text-[11px] text-muted" title={partPlanRateText(part)}>{partPlanRateText(part)}</span>:null}{part.aktif&&!part.tglPlan?<span className="block break-words text-[11px] text-muted" title={partDataAction(part)}>{missingPartDataText(part)}</span>:null}</TableCell>
                  <TableCell className={`${cell} ${wide} truncate text-muted`} title={part.model || part.eqType || part.kategori || undefined}>{part.model || part.eqType || part.kategori || "-"}</TableCell>
                  <TableCell className={`${cell} ${wide} truncate text-muted`} title={sectionOf(part)}>{sectionOf(part)}</TableCell>
                  <TableCell className={`${cell} whitespace-nowrap`}><PartChangeStamp part={part} stacked/></TableCell>
                  <TableCell className={`${cell} whitespace-nowrap text-right font-medium tabular-nums`}><span className="block">{part.hmTerakhir == null ? "—" : <>{formatHm(part.hmTerakhir)} <span className="font-normal text-muted">HM</span></>}</span><span className="block text-[11px] text-muted">{part.hmTerakhir==null?"Belum ada HM":formatDate(part.tglHm)}</span><span className="block text-[11px] text-muted xl:hidden">Target umur {part.spoHm==null||part.spoHm<=0?"—":formatHm(part.spoHm)+" HM"}</span><span className="block text-[11px] text-muted">Umur aktual {part.aktual==null?"—":formatHm(part.aktual)+" HM"}</span><span className="block text-[11px] text-muted">HM target {absolutePartTarget(part)==null?"—":formatHm(absolutePartTarget(part))+" HM"}</span></TableCell>
                  <TableCell className={`${cell} ${wide} whitespace-nowrap text-right tabular-nums`}>{part.spoHm == null || part.spoHm<=0 ? "—" : <>{formatHm(part.spoHm)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                  <TableCell className={`${cell} text-right font-semibold tabular-nums`}>{part.aktif?<RemainingHm actual={displaySisaHm(part,today)} estimate={displaySisaEstimasiHm(part,today)} status={part.status} date={part.tglDasar ? formatDate(part.tglDasar) : undefined}/>:<span className="text-muted">—</span>}</TableCell>
                  <TableCell className={`${cell} min-w-0`}>{part.aktif ? <StatusBadge status={part.status} reason={part.status==null?missingPartDataText(part):undefined} /> : <Badge tone="history" className="whitespace-nowrap" title="Sudah diganti">Sudah diganti</Badge>}</TableCell>
                  <TableCell className={`${cell} tabular-nums`}><span className="block text-[11px] text-muted">{part.aktif&&part.status==="OVERDUE"?partTargetDateLabel(part):""}</span><span className="block whitespace-nowrap">{part.aktif ? part.tglPlan ? formatDate(part.tglPlan) : "—" : "—"}</span><span className={`block whitespace-nowrap text-[11px] font-medium ${cardNumbers(part, today).sisaHari != null && (cardNumbers(part, today).sisaHari as number) < 0 ? "text-danger" : part.status === "URGENT PREPARE" ? "text-s-urgent" : part.status === "PREPARE PART" ? "text-s-prepare-ink" : "text-muted"}`}>{!part.aktif || cardNumbers(part, today).sisaHari == null ? "-" : (cardNumbers(part, today).sisaHari as number) < 0 ? `lewat ${Math.abs(cardNumbers(part, today).sisaHari as number).toLocaleString("id-ID")} hari` : (cardNumbers(part, today).sisaHari as number) === 0 ? "hari ini" : `dalam ${(cardNumbers(part, today).sisaHari as number).toLocaleString("id-ID")} hari`}</span></TableCell>
                  <TableCell className={`${cell} px-1 text-muted`}><button type="button" className="inline-flex min-h-8 w-full items-center justify-center" aria-label={`Lihat detail ${part.cn} ${part.komponen}`} onClick={e=>{e.stopPropagation();setSelected(part);}}><ChevronRight className="size-4" aria-hidden="true" /></button></TableCell>
                </TableRow>
              ))}
              {!visible.length ? <TableRow><TableCell colSpan={12} className="p-2.5"><EmptyState compact message="0 part sesuai filter." /></TableCell></TableRow> : null}
            </TableBody>
          </Table>
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 sm:px-4">
          <p className="min-w-0 text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {rows.length.toLocaleString("id-ID")} part</p>
          <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} sizes={[10, 20, 50]} noun="Baris" onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
        </div>
      </div>
      <Modal open={selected !== null} size="lg" title={selected ? `${selected.cn} · ${selected.komponen}` : "Detail part"}
        description={selected ? [selected.problem, sectionOf(selected)].filter(Boolean).join(" · ") || undefined : undefined}
        onClose={() => setSelected(null)}
      >
        {selected ? <PartDetailContent part={selected} today={today} isAdmin={isAdmin} canEdit={snapshot.events.some((event) => event.id === selected.id)} onEdit={() => { setEditing(selected); setSelected(null); }} /> : null}
      </Modal>
      {editing && editRecord ? <EditEvent key={editRecord.id} event={editRecord}
        components={snapshot.components.map((component) => component.nama)}
        problems={snapshot.problems.map((problem) => problem.nama)}
        today={snapshot.today}
        onClose={() => setEditing(null)}
        onSaved={async () => { setEditing(null); return syncAfterMutation(router); }}
      /> : null}
    </>
  );
}

function ReplacementHistory() {
  const { events, today, components, units } = useSnapshot();
  const site = useSiteKode();
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState("");
  const [part, setPart] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [mechanic, setMechanic] = useState("");
  const [filtersOpen,setFiltersOpen] = useState(false);
  const [draft,setDraft] = useState({month:"",part:"",problems:[] as string[],dateFrom:"",dateTo:"",mechanic:"",quality:"",sections:[] as string[]});
  const [quality, setQuality] = useState("");
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [sequence, setSequence] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const resetHistory=()=>{setQuery("");setMonth("");setPart("");setProblems([]);setDateFrom("");setDateTo("");setMechanic("");setSequence("");setQuality("");setSelectedSections([]);setPage(1);};
  const [selected, setSelected] = useState<(EventRec & { sequence: number; lifetime: number | null; spo: number | null; achievement: number | null; issues: string[] }) | null>(null);
  const [analysisPart,setAnalysisPart] = useState<string|null>(null);
  const [trendMonth,setTrendMonth] = useState<string|null>(null);
  const [showAllSpo,setShowAllSpo]=useState(false);
  const [showAllRanking,setShowAllRanking]=useState(false);
  const [unitQuery,setUnitQuery] = useState("");
  const [unitStatus,setUnitStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const unitSection = useMemo(() => new Map(units.map((u) => [u.cn, sectionOf(u)])), [units]);
  const history = useMemo(() => {
    const standards = new Map(components.map(c=>[c.nama,c.spoHm]));
    const seen = new Set<string>();
    const previous = new Map<string, { sequence: number; hm: number | null; tanggal: string }>();
    return events.filter(e => e.jenis === "GANTI KOMPONEN").sort((a,b)=>a.tanggal.localeCompare(b.tanggal)||a.id-b.id).map(e=>{
      const key = JSON.stringify([e.cn,e.komponen]);
      const prev = previous.get(key);
      const sequence = (prev?.sequence ?? 0)+1;
      const lifetime = prev && prev.tanggal !== e.tanggal && prev.hm != null && e.hm != null && e.hm >= prev.hm ? e.hm-prev.hm : null;
      const issues: string[] = [];
      const signature = JSON.stringify([e.cn,e.komponen,e.tanggal,e.hm]);
      if(seen.has(signature)) issues.push("Potensi duplikasi");
      seen.add(signature);
      if(!((e.mechanicNameDisplay ?? e.mechanicName)?.trim())) issues.push("Mekanik kosong");
      if(e.hm == null || !Number.isFinite(e.hm) || e.hm < 0 || (prev?.hm != null && e.hm < prev.hm)) issues.push("HM tidak wajar");
      if(!e.komponen || !standards.has(e.komponen)) issues.push("Part tidak ada di master");
      previous.set(key,{sequence,hm:e.hm,tanggal:e.tanggal});
      const spo = standards.get(e.komponen ?? "") ?? null;
      return {...e,section: unitSection.get(e.cn) ?? "Section belum diisi",sequence,lifetime,spo,issues,achievement: lifetime != null && spo != null && spo > 0 ? lifetime/spo*100 : null};
    }).reverse();
  }, [events, components, unitSection]);
  const options = (values: string[], label: string) => [{value:"",label}, ...[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,"id")).map(value=>({value,label:value}))];
  const problemOptions = [...new Set(history.map(e=>e.problem?.trim()).filter(Boolean) as string[])].sort((a,b)=>a.localeCompare(b,"id"));
  const scoped = history.filter(e => matchesSections(e.section, selectedSections) && (!month || monthKey(e.tanggal) === month) && (!dateFrom || e.tanggal >= dateFrom) && (!dateTo || e.tanggal <= dateTo) && (!part || e.komponen === part) && (!problems.length || problems.includes(e.problem?.trim() || "__none")) && (!mechanic || (mechanic === "__empty" ? !((e.mechanicNameDisplay ?? e.mechanicName)?.trim()) : (e.mechanicNameDisplay ?? e.mechanicName) === mechanic)) && [e.cn,e.komponen,e.problem,e.mechanicNameDisplay ?? e.mechanicName].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const summaryScope = scoped.filter(e=>!quality || e.issues.includes(quality));
  const rows = summaryScope.filter(e => (!sequence || (sequence === "repeat" ? e.sequence >= 2 : e.sequence === Number(sequence))));
  type Analysis = {cn:string;part:string;count:number;sum:number;valid:number;spo:number|null;achievementSum:number;hit:number;critical:number;units:Set<string>;repeatUnits:Set<string>};
  function aggregate(byUnit:boolean) {
    const groups = new Map<string,Analysis>();
    for(const e of rows) {
      if(!e.komponen) continue;
      const key=JSON.stringify([byUnit?e.cn:"",e.komponen]);
      const g=groups.get(key) ?? {cn:byUnit?e.cn:"",part:e.komponen,count:0,sum:0,valid:0,spo:e.spo,achievementSum:0,hit:0,critical:0,units:new Set<string>(),repeatUnits:new Set<string>()};
      g.units.add(e.cn);
      if(e.sequence>=2) {g.count++;g.repeatUnits.add(e.cn);}
      if(e.lifetime != null && e.achievement != null && Number.isFinite(e.achievement) && !e.issues.includes("HM tidak wajar") && !e.issues.includes("Potensi duplikasi")) {
        g.sum+=e.lifetime; g.valid++; g.achievementSum+=e.achievement;
        if(e.achievement>=100) g.hit++;
        if(e.achievement<50) g.critical++;
      }
      groups.set(key,g);
    }
    return [...groups.values()];
  }
  const pct=(g:Analysis)=>g.valid?g.achievementSum/g.valid:null;
  const sortSpo=(a:Analysis,b:Analysis)=>(pct(a)??Infinity)-(pct(b)??Infinity)||a.part.localeCompare(b.part)||a.cn.localeCompare(b.cn);
  const partAnalysis=aggregate(false).sort(sortSpo);
  const unitAnalysis=aggregate(true).sort(sortSpo);
  const ranking=[...partAnalysis].filter(g=>g.count>0).sort((a,b)=>b.count-a.count||a.part.localeCompare(b.part));
  const activeAnalysis=partAnalysis.find(g=>g.part===analysisPart);
  const openAnalysis=(name:string)=>{setAnalysisPart(name);setUnitQuery("");setUnitStatus("");};
  function analysisBar(g:Analysis) {
    const p=pct(g);
    return <div className="min-w-0 space-y-1">
      <div className="flex min-w-0 justify-between gap-2 text-xs">
        <span className="min-w-0 truncate font-semibold" title={g.cn||g.part}>{g.cn||g.part}</span>
        <span className={"shrink-0 whitespace-nowrap font-semibold tabular-nums "+(p==null?"text-muted":p<50?"text-danger":p<100?"text-amber":"text-ok")}>{p==null?"Belum ada umur valid":p.toLocaleString("id-ID",{maximumFractionDigits:1})+"% dari target"}</span>
      </div>
      {p!=null?<div className="h-3 overflow-hidden rounded-md bg-soft/50 ring-1 ring-line ring-inset" role="img" aria-label={p.toLocaleString("id-ID",{maximumFractionDigits:1})+"% dari target HM"}><div className={"h-full rounded-md "+(p<50?"bg-danger":p<100?"bg-s-prepare":"bg-ok")} style={{width:(barFraction(p,100)*100)+"%"}}/></div>:null}
      <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-xs tabular-nums text-muted">
        {g.valid?<span>Rata-rata umur {formatAvg(g.sum/g.valid)} HM</span>:null}
        <span>Target {g.spo==null?"belum diisi":formatHm(g.spo)+" HM"}</span>
      </div>
      <p className="break-words text-xs tabular-nums text-muted" title={`${g.units.size} unit · ${g.valid} catatan umur pakai valid`}>{g.units.size} unit · {g.valid} catatan umur valid{g.valid?" · "+(g.hit/g.valid*100).toLocaleString("id-ID",{maximumFractionDigits:1})+"% catatan ≥ target":""}</p>
    </div>;
  }
  const pageCount = Math.max(1,Math.ceil(rows.length/perPage));
  const current = Math.min(page,pageCount);
  const visible = rows.slice((current-1)*perPage,current*perPage);
  async function exportHistory() {
    setBusy(true); setError("");
    try {
      const XLSX = await import("xlsx");
      const headers = ["JENIS","CN_UNIT","TANGGAL","HM","KOMPONEN","JENIS_PEKERJAAN","NAMA_MEKANIK","PERGANTIAN_KE","LIFETIME_HM","SPO_HM_SAAT_INI","UMUR_DIBAGI_BATAS_HM_PERSEN","VALIDASI_DATA"];
      const sheet = XLSX.utils.aoa_to_sheet([headers,...rows.map(e=>[e.jenis,e.cn,e.tanggal,e.hm,e.komponen,e.problem,e.mechanicNameDisplay ?? e.mechanicName ?? "",e.sequence,e.lifetime,e.spo,e.achievement == null ? null : Math.round(e.achievement*10)/10,e.issues.join("; ")])]);
      sheet["!cols"] = headers.map(h=>({wch:Math.max(18,h.length+3)}));
      if(sheet["!ref"]) sheet["!autofilter"]={ref:sheet["!ref"]};
      const book=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book,sheet,"RIWAYAT_PERGANTIAN");
      const analysisHeaders=["PART","UNIT","JUMLAH_UNIT","UNIT_GANTI_ULANG","PERGANTIAN_BERULANG","LIFETIME_VALID","RATA_RATA_HM","SPO_HM","UMUR_DIBAGI_BATAS_HM_PERSEN","CATATAN_UMUR_GE_BATAS_HM","PERSEN_CATATAN_UMUR_GE_100_PERSEN_BATAS_HM"];
      for(const [name,data] of [["ANALISIS_PART",partAnalysis],["ANALISIS_UNIT",unitAnalysis]] as const) {
        const sh=XLSX.utils.aoa_to_sheet([analysisHeaders,...data.map(g=>[g.part,g.cn,g.units.size,g.repeatUnits.size,g.count,g.valid,g.valid?g.sum/g.valid:null,g.spo,pct(g),g.hit,g.valid?g.hit/g.valid*100:null])]);
        sh["!cols"]=analysisHeaders.map(h=>({wch:Math.max(18,h.length+2)})); if(sh["!ref"])sh["!autofilter"]={ref:sh["!ref"]}; XLSX.utils.book_append_sheet(book,sh,name);
      }
      XLSX.writeFile(book,`riwayat-pergantian-${site}-${today}.xlsx`);
    }
    catch { setError("Excel tidak bisa dibuat. Coba lagi."); }
    finally { setBusy(false); }
  }
  const trendRanked = [...new Set(rows.map(e=>e.komponen).filter(Boolean) as string[])].map(part=>({part,count:rows.filter(e=>e.komponen===part).length})).sort((a,b)=>b.count-a.count); const trendParts = trendRanked.slice(0,5).map(x=>x.part); const trendOtherCount = trendRanked.slice(5).reduce((a,b)=>a+b.count,0);
  const trendColors = ["bg-steel","bg-s-prepare","bg-s-urgent","bg-ok","bg-amber"];
  const trendMonths = [...new Set(rows.map(e=>monthKey(e.tanggal)))].sort().map(month=>{
    const inMonth = rows.filter(e=>monthKey(e.tanggal)===month);
    const parts = trendParts.map((part,i)=>({part,count:inMonth.filter(e=>e.komponen===part).length,color:trendColors[i]}));
    const other = inMonth.length - parts.reduce((a,b)=>a+b.count,0);
    return {month,label:monthLabel(month),total:inMonth.length,parts,other};
  });
  const trendMax = Math.max(1,...trendMonths.map(m=>m.total));
  const chips = [
    month ? {value: monthLabel(month), clear: () => setMonth("")} : null,
    part ? {value: part, clear: () => setPart("")} : null,
    dateFrom || dateTo ? {value: (dateFrom ? formatDate(dateFrom) : "…") + " – " + (dateTo ? formatDate(dateTo) : "…"), clear: () => {setDateFrom(""); setDateTo("");}} : null,
    ...problems.map(value => ({value: value === "__none" ? "Jenis pekerjaan belum diisi" : value, clear: () => setProblems(old => old.filter(v => v !== value))})),
    selectedSections.length ? {value: sectionFilterLabel(selectedSections), clear: () => setSelectedSections([])} : null,
    mechanic ? {value: mechanic === "__empty" ? "Mekanik belum diisi" : mechanic, clear: () => setMechanic("")} : null,
    quality ? {value: quality, clear: () => setQuality("")} : null,
  ].filter((f): f is {value: string; clear: () => void} => Boolean(f));
  return <div className="history-layout flex min-w-0 flex-col gap-2">
    <PageHeader icon={Wrench} title="Riwayat ganti" description={`${rows.length.toLocaleString("id-ID")} catatan ganti · ${new Set(rows.map(e=>e.cn)).size.toLocaleString("id-ID")} unit`} />
    <p className="text-xs text-muted">Ringkasan mengikuti filter kecuali urutan ganti. Urutan dan umur dihitung dari seluruh riwayat.</p>
    <BentoGrid>
      {([{label:"Pergantian part",value:summaryScope.length,unit:"catatan",filter:"",icon:Wrench,tone:"steel"},{label:"Unit pernah ganti part",value:new Set(summaryScope.map(e=>e.cn)).size,unit:"unit",filter:"",icon:Layers3,tone:"steel"},{label:"Ganti pertama",value:summaryScope.filter(e=>e.sequence===1).length,unit:"catatan",filter:"1",icon:ShieldCheck,tone:"ok"},{label:"Ganti ke-2+",value:summaryScope.filter(e=>e.sequence>=2).length,unit:"catatan",filter:"repeat",icon:RotateCcw,tone:"prepare"}] as const).map(c=><KpiCard key={c.label} label={c.label} value={c.value.toLocaleString("id-ID")} unit={c.unit} icon={c.icon} tone={c.tone} pressed={sequence===c.filter && c.label!=="Unit pernah ganti part"} onClick={c.label==="Unit pernah ganti part"?undefined:()=>{setSequence(c.filter);setPage(1);}} />)}
    </BentoGrid>
    <section aria-label="Pencarian dan filter riwayat" className="history-filter min-w-0 space-y-2">
      <div className="rounded-2xl border border-line bg-card p-2.5">
        <Toolbar className="[&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0"
          search={<label className="relative block min-w-0"><span className="sr-only">Cari unit, part atau mekanik</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true"/><Input className="w-full pl-9" type="search" placeholder="Cari unit / part" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></label>}
          filters={<Picker label="Ganti ke-" value={sequence} options={[{value:"",label:"Semua"},{value:"repeat",label:"Ke-2 dan seterusnya"},...Array.from({length:Math.max(3,...history.map(e=>e.sequence))},(_,i)=>({value:String(i+1),label:`Ke-${i+1}`}))]} onChange={v=>{setSequence(v);setPage(1);}} />}
          actions={<>
            <button type="button" className={btnSecondary+" min-w-0 gap-1.5 px-2.5"} aria-haspopup="dialog" aria-label="Filter lainnya riwayat" title={chips.map(f=>f.value).join(" · ")||"Filter lainnya"} onClick={()=>{setDraft({month,part,problems:[...problems],dateFrom,dateTo,mechanic,quality,sections:[...selectedSections]});setFiltersOpen(true);}}><SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true"/><span className="min-w-0 max-w-[12rem] truncate">{filterTriggerLabel(chips.map(f=>f.value))}</span></button>
            <button type="button" className={btnSecondary+" min-w-0"} aria-label="Atur ulang semua filter" title="Atur ulang semua filter" onClick={resetHistory}><RotateCcw className="size-4 shrink-0" aria-hidden="true"/> Atur ulang</button>
            <button type="button" className={btnSecondary} aria-label="Unduh Excel riwayat pergantian" disabled={busy || !rows.length} onClick={()=>void exportHistory()}><Download className="size-4 shrink-0" aria-hidden="true"/> {busy?"Menyiapkan…":"Unduh Excel"}</button>
          </>}
        />
      </div>

      {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
      <Modal open={filtersOpen} size="md" title="Filter riwayat" onClose={()=>setFiltersOpen(false)}>
        <FormGrid className="grid-cols-2 gap-2">        <Picker label="Periode" value={draft.month} options={[{value:"",label:"Semua periode"},...[...new Set(history.map(e=>monthKey(e.tanggal)))].sort().reverse().map(value=>({value,label:monthLabel(value)}))]} onChange={v=>setDraft(d=>({...d,month:v}))} />
        <Picker label="Part" value={draft.part} options={options(history.map(e=>e.komponen ?? ""),"Semua part")} onChange={v=>setDraft(d=>({...d,part:v}))} />
        <div className="col-span-2"><SectionMultiPicker value={draft.sections} options={sectionOptions(units)} onChange={v=>setDraft(d=>({...d,sections:v}))} /></div>
        <DatePicker label="Tanggal mulai" value={draft.dateFrom} onChange={v=>setDraft(d=>({...d,dateFrom:v}))} />
        <DatePicker label="Tanggal selesai" value={draft.dateTo} onChange={v=>setDraft(d=>({...d,dateTo:v}))} />
        <fieldset className="col-span-2 min-w-0"><legend className="text-xs font-semibold">Jenis pekerjaan <span className="font-normal text-muted">(bisa pilih lebih dari 1)</span></legend><div className="mt-1.5 grid max-h-44 gap-1 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-2">{[...problemOptions,"__none"].map(value=><label key={value} className="flex min-h-9 min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-soft"><input type="checkbox" className="size-4 shrink-0 accent-steel" checked={draft.problems.includes(value)} onChange={e=>setDraft(d=>({...d,problems:e.target.checked?[...d.problems,value]:d.problems.filter(v=>v!==value)}))} /><span className="min-w-0 break-words">{value==="__none"?"Jenis pekerjaan belum diisi":value}</span></label>)}</div></fieldset>
        <Picker label="Mekanik" value={draft.mechanic} options={[...options(history.map(e=>e.mechanicNameDisplay ?? e.mechanicName ?? ""),"Semua mekanik"),{value:"__empty",label:"Belum diisi"}]} onChange={v=>setDraft(d=>({...d,mechanic:v}))} />

      <div className="col-span-2"><Picker label="Catatan data perlu diperiksa" value={draft.quality} options={[{value:"",label:"Semua data"},...["Mekanik kosong","HM tidak wajar","Potensi duplikasi","Part tidak ada di master"].map(value=>({value,label:value}))]} onChange={v=>setDraft(d=>({...d,quality:v}))} /></div></FormGrid>
        <DialogFooter><button type="button" className={btnSecondary} onClick={()=>setDraft({month:"",part:"",problems:[],dateFrom:"",dateTo:"",mechanic:"",quality:"",sections:[]})}>Atur ulang</button><button type="button" className={btnPrimary} aria-label="Terapkan filter riwayat" onClick={()=>{setMonth(draft.month);setPart(draft.part);setProblems(draft.problems);setDateFrom(draft.dateFrom);setDateTo(draft.dateTo);setMechanic(draft.mechanic);setQuality(draft.quality);setSelectedSections(draft.sections);setPage(1);setFiltersOpen(false);}}>Terapkan</button></DialogFooter>
      </Modal>
    </section>
    <section className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
      <div className="mobile-record-list bg-soft/50 p-2 md:hidden" aria-label="Daftar riwayat ganti mobile">{visible.map(e=><ListRow key={e.id} title={e.komponen || "-"} meta={<><Link to="/unit/$cn" params={{cn:e.cn}} className={`${inlineTouchLinkClass} font-mono font-bold text-steel hover:underline`}>{e.cn}</Link> · {e.section}</>} metaDetail={<div className="space-y-0.5 text-[11px]"><p className="break-words tabular-nums">Tanggal ganti | {formatDate(e.tanggal)}</p><p className="break-words">Pekerjaan | {e.problem || "Belum diisi"}</p><p className="truncate" title={(e.mechanicNameDisplay ?? e.mechanicName) || "Mekanik belum dicatat"}>Mekanik | {(e.mechanicNameDisplay ?? e.mechanicName) || "Belum dicatat"}</p><span className="block">Umur pakai {e.lifetime == null ? "-" : `${formatHm(e.lifetime)} HM`}{e.achievement != null ? <> · <span className={"font-semibold tabular-nums "+(e.achievement<50?"text-danger":e.achievement<100?"text-amber":"text-ok")}>{e.achievement.toFixed(1)}% SPO</span></> : ""}</span></div>} value={e.hm==null?"—":formatHm(e.hm)+" HM"} valueLabel="HM ganti" badge={<Badge tone="history" className="shrink-0 whitespace-nowrap">Ke-{e.sequence}</Badge>} onOpen={()=>setSelected(e)} openLabel={`Lihat detail ${e.cn}`} />)}{!visible.length ? <EmptyState compact message="0 riwayat ganti sesuai filter." action={{label:"Atur ulang",onClick:resetHistory}} /> : null}</div>
      <div className="hidden min-w-0 overflow-x-auto md:block" role="region" aria-label="Tabel riwayat ganti" tabIndex={0}><Table className="w-full min-w-[34rem] table-fixed text-left lg:min-w-[46rem] xl:min-w-[54rem]"><colgroup><col className="hidden w-12 lg:table-column"/><col className="w-28"/><col className="w-36"/><col/><col className="w-24"/><col className="w-16"/><col className="w-32"/><col className="hidden xl:table-column"/><col className="hidden xl:table-column"/><col className="w-10"/></colgroup><TableHeader><TableRow>
        <TableHead scope="col" className="hidden whitespace-nowrap lg:table-cell">No</TableHead>
        <TableHead scope="col" className="whitespace-nowrap">Tanggal</TableHead>
        <TableHead scope="col" className="whitespace-nowrap">Kode unit</TableHead>
        <TableHead scope="col" className="whitespace-nowrap">Part</TableHead>
        <TableHead scope="col" className="whitespace-nowrap text-right" title="HM saat ganti">HM ganti</TableHead>
        <TableHead scope="col" className="whitespace-nowrap text-right" title="Pergantian ke-">Ke-</TableHead>
        <TableHead scope="col" className="whitespace-nowrap text-right" title="Umur pakai">Umur</TableHead>
        <TableHead scope="col" className="hidden whitespace-nowrap xl:table-cell">Jenis pekerjaan</TableHead>
        <TableHead scope="col" className="hidden whitespace-nowrap xl:table-cell">Mekanik</TableHead>
        <TableHead scope="col" className="w-10 whitespace-nowrap px-2"><span className="sr-only">Detail</span></TableHead>
      </TableRow></TableHeader><TableBody>{visible.map((e,i)=><TableRow key={e.id} className="cursor-pointer" onClick={() => setSelected(e)} title={`Lihat detail ${e.cn}`}><TableCell className="hidden tabular-nums text-muted lg:table-cell">{(current-1)*perPage+i+1}</TableCell><TableCell className="whitespace-nowrap tabular-nums">{formatDate(e.tanggal)}</TableCell><TableCell className="min-w-0 font-mono font-bold text-steel"><Link to="/unit/$cn" params={{cn:e.cn}} className="block min-h-8 truncate leading-8 hover:underline" title={e.cn} onClick={(event)=>event.stopPropagation()}>{e.cn}</Link><span className="block truncate font-sans text-[11px] text-muted" title={e.section}>{e.section}</span></TableCell><TableCell className="min-w-0"><span className="block truncate font-semibold text-ink" title={e.komponen || undefined}>{e.komponen || "-"}</span><span className="block truncate text-[11px] text-muted xl:hidden" title={e.problem||"Jenis pekerjaan belum diisi"}>{e.problem||"Jenis pekerjaan belum diisi"}</span><span className="block truncate text-[11px] text-muted xl:hidden" title={(e.mechanicNameDisplay??e.mechanicName)||"Mekanik belum dicatat"}>{(e.mechanicNameDisplay??e.mechanicName)||"Mekanik belum dicatat"}</span></TableCell><TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{e.hm == null ? "—" : <>{formatHm(e.hm)} <span className="font-normal text-muted">HM</span></>}</TableCell><TableCell className="text-right tabular-nums">{e.sequence}</TableCell><TableCell className="whitespace-nowrap text-right tabular-nums">{e.lifetime == null ? "—" : <>{formatHm(e.lifetime)} <span className="font-normal text-muted">HM</span></>}{e.achievement != null ? <span className={"block whitespace-nowrap text-[11px] font-semibold tabular-nums "+(e.achievement<50?"text-danger":e.achievement<100?"text-amber":"text-ok")}>{e.achievement.toFixed(1)}% SPO</span> : null}</TableCell><TableCell className="hidden min-w-0 truncate text-muted xl:table-cell" title={e.problem || undefined}>{e.problem || "-"}</TableCell><TableCell className="hidden min-w-0 truncate xl:table-cell" title={(e.mechanicNameDisplay ?? e.mechanicName) || undefined}>{(e.mechanicNameDisplay ?? e.mechanicName) || "Belum diisi"}</TableCell><TableCell className="px-2 text-muted"><ChevronRight className="size-4" aria-hidden="true" /></TableCell></TableRow>)}{!visible.length ? <TableRow><TableCell colSpan={10} className="p-2.5"><EmptyState compact message="0 riwayat ganti sesuai filter." action={{label:"Atur ulang",onClick:resetHistory}} /></TableCell></TableRow> : null}</TableBody></Table></div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 sm:px-4"><p className="min-w-0 text-xs tabular-nums text-muted" aria-live="polite">{rows.length ? ((current-1)*perPage+1).toLocaleString("id-ID") : 0}–{Math.min(current*perPage,rows.length).toLocaleString("id-ID")} dari {rows.length.toLocaleString("id-ID")} riwayat</p><PageControls page={current} pageCount={pageCount} perPage={perPage} sizes={[10,20,50]} noun="Baris" onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}} /></div>
    </section>
    <section className="history-analysis grid min-w-0 items-start gap-2 lg:grid-cols-2">
      <SectionCard title="Rata-rata umur / batas HM" description="Batas HM Master saat ini" className="min-w-0">
        <div className="space-y-1.5">{(showAllSpo?partAnalysis:partAnalysis.slice(0,8)).map(g=><button key={g.part} type="button" className="block min-h-11 w-full rounded-lg px-1 py-0.5 text-left hover:bg-soft/50" onClick={()=>openAnalysis(g.part)}>{analysisBar(g)}</button>)}{!partAnalysis.length?<EmptyState compact message="0 jenis part sesuai filter."/>:null}</div>
        {partAnalysis.length>8?<button type="button" aria-expanded={showAllSpo} className="mt-1 flex min-h-9 w-full items-center gap-1.5 text-left text-[13px] font-semibold text-steel" onClick={()=>setShowAllSpo(v=>!v)}><ChevronRight className={"size-4 shrink-0 transition-transform "+(showAllSpo?"rotate-90":"")} aria-hidden="true"/>{showAllSpo?"Tampilkan 8 teratas":`Lihat semua ${partAnalysis.length.toLocaleString("id-ID")} jenis part`}</button>:null}
        <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] text-muted"><span>Merah &lt;50% · Kuning 50–&lt;100% · Hijau ≥100%</span><span className="font-semibold tabular-nums text-ink">{partAnalysis.length.toLocaleString("id-ID")} jenis part · {partAnalysis.reduce((n,g)=>n+g.valid,0).toLocaleString("id-ID")} catatan umur pakai valid</span></p>
      </SectionCard>
      <div className="flex min-w-0 flex-col gap-2">
      <SectionCard title="Part paling sering diganti ulang" description="Ganti ke-2 dan seterusnya." className="min-w-0">
        <div className="space-y-0.5">
          {(showAllRanking?ranking:ranking.slice(0,8)).map(g=>{const max=ranking[0]?.count||1;const p=pct(g);return <button key={g.part} type="button" className="block min-h-9 w-full min-w-0 rounded-lg px-2 py-1.5 text-left hover:bg-soft" aria-label={`Lihat analisis ${g.part}`} onClick={()=>openAnalysis(g.part)}><span className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-2"><span className="min-w-0"><span className="line-clamp-2 break-words text-xs font-semibold" title={g.part}>{g.part}</span><span className="block text-[11px] tabular-nums text-muted">{g.repeatUnits.size} unit ganti ulang</span></span><span className="whitespace-nowrap text-xs font-bold tabular-nums text-steel">{g.count.toLocaleString("id-ID")} catatan</span><span className={"whitespace-nowrap text-xs font-semibold tabular-nums "+(p==null?"text-muted":p<50?"text-danger":p<100?"text-amber":"text-ok")}>{p==null?"-":p.toLocaleString("id-ID",{maximumFractionDigits:1})+"% SPO"}</span></span><span className="mt-1 block h-2.5 overflow-hidden rounded-full bg-soft/50 ring-1 ring-line ring-inset"><span className="block h-full rounded-full bg-steel" style={{width:(barFraction(g.count,max)*100)+"%"}} /></span></button>;})}
          {!ranking.length ? <EmptyState compact message="0 ganti ulang sesuai filter." /> : null}
        </div>
        {ranking.length>8?<button type="button" aria-expanded={showAllRanking} className="mt-1 flex min-h-9 w-full items-center gap-1.5 text-left text-[13px] font-semibold text-steel" onClick={()=>setShowAllRanking(v=>!v)}><ChevronRight className={"size-4 shrink-0 transition-transform "+(showAllRanking?"rotate-90":"")} aria-hidden="true"/>{showAllRanking?"Tampilkan 8 teratas":`Lihat semua ${ranking.length.toLocaleString("id-ID")} jenis part`}</button>:null}
        <dl className="mt-1.5 grid grid-cols-3 items-start gap-2 border-t border-line pt-2 text-[11px]">
          <div className="min-w-0"><dt className="break-words text-muted">Total ganti ulang (ke-2 dst.)</dt><dd className="text-sm font-bold tabular-nums text-ink">{ranking.reduce((n,g)=>n+g.count,0).toLocaleString("id-ID")} catatan</dd></div>
          <div className="min-w-0"><dt className="break-words text-muted">Part paling sering diganti</dt><dd className="break-words text-sm font-bold text-ink" title={ranking[0]?.part}>{ranking[0] ? `${ranking[0].part} (${ranking[0].count.toLocaleString("id-ID")} catatan)` : "-"}</dd></div>
          <div className="min-w-0"><dt className="break-words text-muted">Jenis part</dt><dd className="text-sm font-bold tabular-nums text-ink">{ranking.length.toLocaleString("id-ID")} jenis</dd></div>
        </dl>
        <p className="pt-1.5 text-[11px] text-muted">Skala batang 0–{(ranking[0]?.count??0).toLocaleString("id-ID")} catatan · ketuk part untuk detail</p>
      </SectionCard>
      <SectionCard title="Catatan data perlu diperiksa" description="Catatan mungkin kurang/salah." className="min-w-0">
        <div className="mt-1.5 grid grid-cols-2 items-stretch gap-2">{([["Mekanik kosong","Mekanik kosong"],["HM tidak wajar","HM tidak wajar"],["Potensi duplikasi","Duplikasi"],["Part tidak ada di master","Part non-master"]] as const).map(([q,label])=><button key={q} type="button" aria-pressed={quality===q} aria-label={`Filter ${q}`} title={q} className={"flex h-full min-w-0 flex-col justify-center rounded-lg border p-2 text-left text-xs "+(quality===q?"border-steel bg-soft":"border-line hover:bg-soft")} onClick={()=>{setQuality(quality===q?"":q);setSequence("");setPage(1);}}><span className={"block text-lg font-bold tabular-nums "+(scoped.filter(e=>e.issues.includes(q)).length>0?"text-danger":"text-ok")}>{scoped.filter(e=>e.issues.includes(q)).length.toLocaleString("id-ID")} <small className="text-xs font-normal text-muted">catatan</small></span><span className="block break-words leading-snug">{label}</span></button>)}</div>
        <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] text-muted"><span>Indikasi sebelum filter validasi dan urutan. Ketuk untuk menyaring.</span><span className="font-semibold tabular-nums text-ink">{scoped.filter(e=>e.issues.length>0).length.toLocaleString("id-ID")} catatan berindikasi · {scoped.filter(e=>e.issues.length===0).length.toLocaleString("id-ID")} catatan tanpa indikasi</span></p>
      </SectionCard>
      </div>
      <SectionCard title="Ganti part per bulan" description="Semua ganti part per bulan." className="min-w-0 lg:col-span-2">
        {trendMonths.length ? <div className="mt-1.5 flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="order-1 flex min-w-0 flex-1 gap-1.5" role="group" aria-label="Grafik tren komponen per bulan, ketuk batang untuk detail bulan">
            <div className="flex shrink-0 flex-col justify-between pb-6 pt-5 text-right text-[11px] tabular-nums text-muted" aria-hidden="true">
              <span>{trendMax.toLocaleString("id-ID")} catatan</span>
              <span>{Math.round(trendMax/2).toLocaleString("id-ID")} catatan</span>
              <span>0 catatan</span>
            </div>
            <div className="flex min-h-48 min-w-0 flex-1 items-stretch gap-2 overflow-x-auto pb-1">
            {trendMonths.map(m=><button key={m.month} type="button" onClick={()=>setTrendMonth(m.month)} aria-haspopup="dialog" aria-label={"Lihat detail pergantian bulan "+m.label+", "+m.total+" catatan dari skala 0–"+trendMax+" catatan"} className="flex min-w-10 flex-1 basis-10 cursor-pointer flex-col items-center gap-1 rounded-lg px-0.5 py-1 hover:bg-soft focus-visible:outline-2 focus-visible:outline-steel" title={m.label+": "+m.total+" kali — ketuk untuk detail"}>
              <span className="text-[11px] font-bold tabular-nums text-steel">{m.total.toLocaleString("id-ID")} catatan</span>
              {/* No full-height pale track: the stacked bar itself is total/trendMax of the
                  plot height, segments share that height by count, so 21 vs 141 reads as 21 vs 141. */}
              <span className="flex min-h-0 w-full max-w-10 flex-1 items-end border-b border-line">
                <span className="flex w-full flex-col-reverse overflow-hidden rounded-t-lg" style={{height:(barFraction(m.total,trendMax)*100)+"%",minHeight:m.total>0?3:0}}>
                  {m.parts.map(x=>x.count?<span key={x.part} className={"block w-full "+x.color} style={{flexGrow:x.count,flexBasis:0,minHeight:0}} title={x.part+": "+x.count+" catatan"} />:null)}
                  {m.other>0?<span className="block w-full bg-muted/60" style={{flexGrow:m.other,flexBasis:0,minHeight:0}} title={"Lainnya: "+m.other+" catatan"} />:null}
                </span>
              </span>
              <span className="w-full truncate text-center text-[11px] leading-tight text-muted" title={m.label}>{m.label}</span>
            </button>)}
            </div>
          </div>
          <div className="order-2 flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted" aria-label="Keterangan warna tren komponen">{trendParts.map((part,i)=><span key={part} className="inline-flex min-w-0 items-center gap-1.5"><span className={"size-2.5 shrink-0 rounded-sm "+trendColors[i]} /><span className="break-words" title={part}>{part}</span><span className="font-bold tabular-nums text-ink">{(trendRanked.find(x=>x.part===part)?.count??0).toLocaleString("id-ID")} catatan</span></span>)}<span className="inline-flex items-center gap-1.5"><span className="size-2.5 shrink-0 rounded-sm bg-muted/60" />Lainnya <span className="font-bold tabular-nums text-ink">{trendOtherCount.toLocaleString("id-ID")} catatan</span></span></div>
          <p className="order-3 mt-auto flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] text-muted"><span>Tinggi batang sebanding jumlah ganti, skala 0–{trendMax.toLocaleString("id-ID")} catatan · ketuk batang untuk detail bulan.</span><span className="font-semibold tabular-nums text-ink">{rows.length.toLocaleString("id-ID")} catatan ganti · {trendMonths.length.toLocaleString("id-ID")} bulan</span></p>
        </div> : <EmptyState compact message="0 ganti sesuai filter." />}
      </SectionCard>
      <ChartDetailPopup detail={trendMonth===null?null:(()=>{const inMonth=rows.filter(e=>monthKey(e.tanggal)===trendMonth);return {title:"Detail pergantian · "+monthLabel(trendMonth),description:inMonth.length.toLocaleString("id-ID")+" catatan ganti · "+new Set(inMonth.map(e=>e.cn)).size.toLocaleString("id-ID")+" unit · "+new Set(inMonth.map(e=>e.komponen).filter(Boolean)).size.toLocaleString("id-ID")+" jenis part, sesuai filter riwayat saat ini.",rows:eventDetailRows([...inMonth].sort((a,b)=>b.tanggal.localeCompare(a.tanggal)||b.id-a.id)),unit:"catatan",groupLabel:"Jenis Part"};})()} onClose={()=>setTrendMonth(null)} />

    </section>
    <Modal open={analysisPart!==null} size="md" title={analysisPart||"Analisis part"} onClose={()=>setAnalysisPart(null)}>
      {activeAnalysis?<div className="space-y-2">{analysisBar(activeAnalysis)}
      <div className="grid grid-cols-3 items-stretch gap-2 text-xs">{[["≥100% batas HM",activeAnalysis.hit],["50–<100% batas HM",activeAnalysis.valid-activeAnalysis.hit-activeAnalysis.critical],["<50% batas HM",activeAnalysis.critical]].map(([label,n])=><div key={label} className="min-w-0 rounded-lg border border-line p-2.5"><p className="break-words leading-snug text-muted" title={String(label)}>{label}</p><p className={"font-bold tabular-nums "+(label==="<50% batas HM"&&Number(n)>0?"text-danger":label==="≥100% batas HM"?"text-ok":"text-ink")}>{n} catatan</p></div>)}</div>
      <div className="grid grid-cols-2 items-stretch gap-2 [&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0 [&_button]:w-full">
      <Input type="search" placeholder="Cari unit" value={unitQuery} onChange={e=>setUnitQuery(e.target.value)}/>
      <Picker label="Rata-rata umur vs batas HM" value={unitStatus} options={[{value:"",label:"Semua unit"},{value:"below",label:"<100% batas HM"},{value:"hit",label:"≥100% batas HM"},{value:"unknown",label:"Umur belum valid"}]} onChange={setUnitStatus}/>
      </div>
      <div className="max-h-80 space-y-2 overflow-y-auto">{unitAnalysis.filter(g=>g.part===analysisPart&&g.cn.toLowerCase().includes(unitQuery.toLowerCase())&&(!unitStatus||(unitStatus==="unknown"?pct(g)==null:unitStatus==="hit"?(pct(g)??-1)>=100:pct(g)!=null&&(pct(g)??100)<100))).map(g=><button key={g.cn} type="button" aria-label={`Lihat analisis unit ${g.cn}`} className="block min-h-9 w-full rounded-lg border border-line p-2.5 text-left hover:bg-soft" onClick={()=>{const e=rows.find(e=>e.cn===g.cn&&e.komponen===g.part);if(e){setAnalysisPart(null);setSelected(e);}}}>{analysisBar(g)}</button>)}</div>
      <div className="grid grid-cols-2 items-stretch gap-2 border-t border-line pt-2 [&>*]:min-w-0">
        <p className="flex min-w-0 items-center break-words rounded-lg border border-line bg-soft/50 px-2.5 py-1.5 text-xs tabular-nums text-muted">{activeAnalysis.units.size.toLocaleString("id-ID")} unit · {activeAnalysis.valid.toLocaleString("id-ID")} catatan umur pakai valid</p>
        <button type="button" className={btnPrimary+" w-full justify-center"} onClick={()=>setAnalysisPart(null)}>Tutup</button>
      </div></div>:null}
    </Modal>
    <Modal open={selected !== null} size="md" title="Detail ganti part" description={selected ? `${selected.cn} · ${selected.komponen || "-"}` : undefined} onClose={()=>setSelected(null)}>{selected ? <div className="space-y-2">
      {/* Hierarchy: the four facts that identify the event stand out; the rest is a compact list. */}
      <div className="rounded-2xl border border-steel/30 bg-soft/50 p-2.5">
        <p className="break-words text-base font-bold leading-snug text-ink" title={selected.komponen || undefined}>{selected.komponen || "-"}</p>
        <p className="mt-0.5 break-words text-xs text-muted"><span className="break-all font-mono font-semibold text-steel">{selected.cn}</span> · ganti ke-{selected.sequence} · {formatDate(selected.tanggal)}</p>
        <dl className="mt-2 grid grid-cols-3 items-stretch gap-2 text-center">
          <div className="min-w-0 rounded-xl bg-card px-2 py-1.5"><dt className="text-[11px] text-muted">HM ganti</dt><dd className="break-words text-sm font-bold tabular-nums text-ink">{formatHm(selected.hm)} HM</dd></div>
          <div className="min-w-0 rounded-xl bg-card px-2 py-1.5"><dt className="text-[11px] text-muted">Umur pakai</dt><dd className="break-words text-sm font-bold tabular-nums text-ink">{selected.lifetime == null ? "-" : `${formatHm(selected.lifetime)} HM`}</dd></div>
          <div className="min-w-0 rounded-xl bg-card px-2 py-1.5"><dt className="text-[11px] text-muted">Umur / batas HM</dt><dd className={"break-words text-sm font-bold tabular-nums "+(selected.achievement==null?"text-muted":selected.achievement<50?"text-danger":selected.achievement<100?"text-amber":"text-ok")}>{selected.achievement == null ? "-" : `${selected.achievement.toFixed(1)}%`}</dd></div>
        </dl>
      </div>
      <dl className="divide-y divide-line rounded-2xl border border-line text-[13px]">
        {[["Batas HM saat ini",selected.spo == null ? "-" : `${formatHm(selected.spo)} HM`],["Jenis pekerjaan",selected.problem || "-"],["Mekanik",(selected.mechanicNameDisplay ?? selected.mechanicName) || "Belum diisi"]].map(([label,value])=>(
          <div key={label} className="flex min-w-0 items-baseline justify-between gap-2 px-3 py-2"><dt className="shrink-0 text-xs text-muted">{label}</dt><dd className="min-w-0 break-words text-right font-medium tabular-nums text-ink" title={value}>{value}</dd></div>
        ))}
      </dl>
      {selected.issues.length ? <p role="alert" className="rounded-xl border border-danger/40 bg-danger-bg px-2.5 py-2 text-xs font-medium text-danger">{selected.issues.join(" · ")}</p> : <p className="text-xs text-muted">Tidak ada indikasi masalah pada pemeriksaan catatan ini.</p>}
      <h3 className="pt-0.5 text-[15px] font-semibold">Timeline unit</h3>
      <div className="max-h-64 space-y-2 overflow-y-auto">{history.filter(e=>e.cn===selected.cn && e.komponen===selected.komponen).map(e=><div key={e.id} className="rounded-lg border border-line p-2.5 text-xs"><p className="font-semibold">Ke-{e.sequence} · {formatDate(e.tanggal)} · {formatHm(e.hm)} HM</p><p className="line-clamp-2 break-words text-muted" title={`${e.problem || "-"} · ${(e.mechanicNameDisplay ?? e.mechanicName) || "Mekanik belum diisi"}`}>{e.problem || "-"} · {(e.mechanicNameDisplay ?? e.mechanicName) || "Tanpa mekanik"}</p><p>Umur pakai: {e.lifetime==null?"-":formatHm(e.lifetime)+" HM"}{e.achievement==null?"":" · "+e.achievement.toFixed(1)+"% SPO"}</p></div>)}</div>
      <div className="grid grid-cols-2 items-stretch gap-2 border-t border-line pt-2 [&>*]:min-w-0">
        <Link to="/unit/$cn" params={{cn:selected.cn}} className={btnSecondary+" w-full justify-center"}>Lihat unit {selected.cn}</Link>
        <button type="button" className={btnPrimary+" w-full justify-center"} onClick={()=>setSelected(null)}>Tutup</button>
      </div>
    </div> : null}</Modal>
  </div>;
}
