import { DatePicker } from "@/components/date-picker";
import { Badge } from "@/components/ui/badge";
import { RowAction } from "@/components/row-action";
import { DialogFooter } from "@/components/ui/dialog";
import { PageHeader } from "@/components/page-header";
import { BentoGrid } from "@/components/ui/bento-grid";
import { KpiCard } from "@/components/ui/kpi-card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { LayoutGrid, ListFilter, TableProperties, RotateCcw, SlidersHorizontal, Search, X, AlertTriangle, ShieldCheck, Layers3, Wrench, CalendarCog, Download } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useIsAdmin, useSnapshot, useSiteKode, adminErrorMessage } from "@/lib/role";
import { savePlanThresholds } from "@/lib/plan-settings-api";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ChipRow, FormGrid, ListRow, Modal, PaginationBar, Picker, SectionCard, StatusBadge, Toolbar } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/empty-state";
import { btnPrimary, btnSecondary, buttonClass } from "@/lib/button-style";
import { PartCard, PartDetailContent } from "@/components/part-card";
import { EditEvent } from "@/components/edit-event";

import { ExcelBar } from "@/components/excel-bar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";


import { avgChecksByUnit, displaySisaHm, signedHm } from "@/lib/part-display";
import { useMediaQuery } from "@/lib/use-media";

import { formatDate, formatHm } from "@/lib/format";
import { countStatus } from "@/lib/insights";
import { monthKey, monthLabel, type EventRec, type PartRow, type StatusName } from "@/lib/engine";


const STATUS_RANK: Record<StatusName, number> = {
  OVERDUE: 0,
  "URGENT PREPARE": 1,
  "PREPARE PART": 2,
  AMAN: 3,
};

type MonitoringSearch = {
  status?: "aksi" | "perawatan" | "hm" | "belum" | StatusName;
  section?: string;
  komponen?: string;
  month?: string;
  pasang?: string;
};

function validateSearch(search: Record<string, unknown>): MonitoringSearch {
  const out: MonitoringSearch = {};
  const status = search.status;
  if (status === "aksi" || status === "perawatan" || status === "hm" || status === "belum" || status === "AMAN" || status === "PREPARE PART" || status === "URGENT PREPARE" || status === "OVERDUE") {
    out.status = status;
  }
  if (typeof search.section === "string" && search.section.trim() && search.section.length < 80) out.section = search.section;
  if (typeof search.komponen === "string" && search.komponen.trim() && search.komponen.length < 120) out.komponen = search.komponen;
  if (typeof search.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(search.month)) out.month = search.month;
  if (typeof search.pasang === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(search.pasang)) out.pasang = search.pasang;
  return out;
}

export const Route = createFileRoute("/_app/monitoring")({
  validateSearch,
  component: MonitoringPage,
});

function MonitoringPage() {
  const [tab, setTab] = useState<"parts" | "history">("parts");
  return <div className="min-w-0 space-y-3"><div role="group" aria-label="Menu monitoring" className="grid w-full grid-cols-2 gap-1 rounded-xl border border-line bg-soft p-1 sm:w-[26rem]">{([["parts","Daftar Part"],["history","Riwayat pergantian"]] as const).map(([key,label]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={`min-h-11 min-w-0 break-words rounded-lg px-2 py-1 text-[13px] font-semibold leading-tight md:min-h-10 ${tab === key ? "bg-card text-steel" : "text-muted"}`}>{label}</button>)}</div>{tab === "parts" ? <MonitoringParts /> : <ReplacementHistory />}</div>;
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
      await router.invalidate();
      setPlanOpen(false);
    } catch (error) { setPlanError(adminErrorMessage(error)); }
    finally { setPlanBusy(false); }
  }
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/monitoring" });
  const [query, setQuery] = useState("");
  const [aktifOnly, setAktifOnly] = useState(true);
  const [view, setView] = useState<"kartu" | "tabel">("tabel");
  const wide = useMediaQuery("(min-width: 768px)");
  const effectiveView = wide ? view : "tabel";
  const [sort, setSort] = useState<"jadwal" | "sisa" | "unit">("jadwal");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState({ komponen: "", section: "", sort: "jadwal" as "jadwal" | "sisa" | "unit", aktifOnly: true });
  const sections = useMemo(
    () => [...new Set(parts.map((part) => part.section || part.site || "Tanpa lokasi"))].sort((a, b) => a.localeCompare(b, "id")),
    [parts],
  );

  function openAdvancedFilters() {
    setDraft({ komponen: search.komponen ?? "", section: search.section ?? "", sort, aktifOnly });
    setFiltersOpen(true);
  }

  function applyAdvancedFilters() {
    patch({ komponen: draft.komponen || undefined, section: draft.section || undefined });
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
    if (!search.pasang && aktifOnly && !part.aktif) return false;
    if (search.komponen && part.komponen !== search.komponen) return false;
    if (search.section && (part.section || part.site || "Tanpa lokasi") !== search.section) return false;
    if (search.month && (!part.tglPlan || monthKey(part.tglPlan) !== search.month)) return false;
    if (search.pasang && monthKey(part.tglGanti) !== search.pasang) return false;
    if (query.trim()) {
      const hay = `${part.cn} ${part.komponen} ${part.section} ${part.site} ${part.mechanicName ?? ""}`.toLowerCase();
      if (!hay.includes(query.trim().toLowerCase())) return false;
    }
    return true;
  });
  const counts = countStatus(scoped);
  const perawatan = counts["URGENT PREPARE"] + counts["PREPARE PART"];
  const rows = scoped.filter((part) => {
    if (!search.status) return true;
    if (search.status === "aksi") return part.status === "URGENT PREPARE" || part.status === "OVERDUE";
    if (search.status === "perawatan") return part.status === "URGENT PREPARE" || part.status === "PREPARE PART";
    if (search.status === "hm") return part.hmGanti == null;
    if (search.status === "belum") return part.hmGanti != null && !part.tglPlan;
    return part.status === search.status;
  });
  const ordered = [...rows].sort((a, b) => {
    if (sort === "unit") return a.cn.localeCompare(b.cn, "id") || a.komponen.localeCompare(b.komponen, "id");
    if (sort === "sisa") return (a.sisaHm ?? Number.POSITIVE_INFINITY) - (b.sisaHm ?? Number.POSITIVE_INFINITY) || a.cn.localeCompare(b.cn, "id");
    const rank = (part: PartRow) => (part.status ? STATUS_RANK[part.status] : 4);
    return rank(a) - rank(b) || (a.tglPlan ?? "9999").localeCompare(b.tglPlan ?? "9999") || a.cn.localeCompare(b.cn, "id");
  });
  const shownUnits = new Set(ordered.map((part) => part.cn));
  const activeFilters = [
    search.status ? { key: "status" as const, label: ({
      aksi: "Tindakan",
      perawatan: "Perawatan",
      hm: "HM kosong",
      belum: "Tanpa jadwal",
      OVERDUE: "Lewat jadwal",
      "URGENT PREPARE": "Segera siapkan",
      "PREPARE PART": "Siapkan part",
      AMAN: "Aman",
    } satisfies Record<NonNullable<MonitoringSearch["status"]>, string>)[search.status] } : null,
    search.komponen ? { key: "komponen" as const, label: `Part: ${search.komponen}` } : null,
    search.section ? { key: "section" as const, label: `Section: ${search.section}` } : null,
    search.month ? { key: "month" as const, label: `Jadwal: ${monthLabel(search.month)}` } : null,
    search.pasang ? { key: "pasang" as const, label: `Dipasang: ${monthLabel(search.pasang)}` } : null,
    query.trim() ? { key: "query" as const, label: `Cari: ${query.trim()}` } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  const advancedFilterForm = (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); applyAdvancedFilters(); }}>
      {wide ? (
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-snug text-ink">Filter lainnya</h3>
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted">Sesuaikan hasil monitoring.</p>
        </div>
      ) : null}
      <FormGrid className="grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Picker label="Part" value={draft.komponen} placeholder="Semua part" options={[{ value: "", label: "Semua part" }, ...components.map((item) => ({ value: item.nama, label: item.nama }))]} onChange={(value) => setDraft((prev) => ({ ...prev, komponen: value }))} />
        <Picker label="Section" value={draft.section} placeholder="Semua section" options={[{ value: "", label: "Semua section" }, ...sections.map((item) => ({ value: item, label: item }))]} onChange={(value) => setDraft((prev) => ({ ...prev, section: value }))} />
        <div className="min-w-0 sm:col-span-2">
          <Picker label="Urutkan" value={draft.sort} placeholder="Jadwal terdekat" options={[{ value: "jadwal", label: "Jadwal terdekat" }, { value: "sisa", label: "Sisa HM terkecil" }, { value: "unit", label: "Nomor unit" }]} onChange={(value) => setDraft((prev) => ({ ...prev, sort: value as "jadwal" | "sisa" | "unit" }))} />
        </div>
      </FormGrid>
      <label className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-line px-3 py-2 md:min-h-10">
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-steel" checked={draft.aktifOnly} onChange={(event) => setDraft((prev) => ({ ...prev, aktifOnly: event.target.checked }))} />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-ink">Hanya terpasang</span>
          <span className="block break-words text-[13px] text-muted">Sembunyikan part yang sudah diganti</span>
        </span>
      </label>
      <div className="grid grid-cols-2 gap-2 border-t border-line pt-3 [&_button]:w-full [&_button]:whitespace-nowrap sm:flex sm:justify-end sm:[&_button]:w-auto">
        <button type="button" className={btnSecondary} onClick={() => setDraft({ komponen: "", section: "", sort: "jadwal", aktifOnly: true })}>Atur ulang</button>
        <button type="submit" className={btnPrimary} aria-label="Terapkan filter monitoring">Terapkan filter</button>
      </div>
    </form>
  );

  return (
    <div className="min-w-0 space-y-3">
      <PageHeader icon={ListFilter} eyebrow="Monitoring part" title="Daftar Part"
        description={<>{ordered.length.toLocaleString("id-ID")} part pada {new Set(ordered.map((part) => part.cn)).size.toLocaleString("id-ID")} unit
            {search.month ? ` · Jadwal ${monthLabel(search.month)}` : ""}
            {search.pasang ? ` · Dipasang ${monthLabel(search.pasang)}` : ""}
            {` · Rencana siapkan ${thresholds.prepareMonths} bulan, segera siapkan ${thresholds.urgentMonths} bulan · ${today ? formatDate(today) : "Hari ini"}`}</>}
        actions={isAdmin ? <button type="button" className={buttonClass("secondary")} aria-label="Atur rencana ganti" onClick={() => { setPrepareMonths(String(thresholds.prepareMonths)); setUrgentMonths(String(thresholds.urgentMonths)); setPlanError(null); setPlanOpen(true); }}><CalendarCog className="h-4 w-4 shrink-0" aria-hidden="true" /> Atur rencana ganti</button> : undefined} />

      <Modal open={planOpen} size="md" title="Atur rencana ganti" description="Site aktif saja. HM dan tanggal tidak berubah." onClose={() => { if (!planBusy) setPlanOpen(false); }}>
        <form className="space-y-3" onSubmit={(event) => { void savePlan(event); }}>
          <FormGrid>
          <Picker label="Mulai siapkan" value={prepareMonths} options={[1,2,3,4,5,6,9,12].map(n => ({value:String(n),label:`${n} bulan`}))} onChange={v=>{setPrepareMonths(v); if(Number(urgentMonths)>Number(v))setUrgentMonths(v);}} />
          <Picker label="Segera siapkan" value={urgentMonths} options={Array.from({length:Number(prepareMonths)+1},(_,n)=>({value:String(n),label:n===0?"0 bulan (jatuh tempo)":`${n} bulan`}))} onChange={setUrgentMonths} />
          </FormGrid>
          <p className="text-[13px] leading-relaxed text-muted">Lewat jadwal dihitung saat estimasi ganti terlewati. Status semua part site ini berubah.</p>
          {planError ? <p role="alert" className="text-xs text-danger">{planError}</p> : null}
          <DialogFooter><button type="button" disabled={planBusy} className={btnSecondary} onClick={()=>setPlanOpen(false)}>Batal</button><button type="submit" disabled={planBusy} className={btnPrimary}>{planBusy?"Menyimpan…":"Simpan rencana"}</button></DialogFooter>
        </form>
      </Modal>

      <section aria-label="Ringkasan status part" className="min-w-0">
        <BentoGrid className="auto-rows-fr grid-cols-2 gap-2.5 md:grid-cols-4" role="group" aria-label="Status cepat">
          {([
            { id: "", title: "Total", value: scoped.length, icon: Layers3, tone: "steel", change: `${new Set(scoped.map((part) => part.cn)).size.toLocaleString("id-ID")} unit` },
            { id: "AMAN", title: "Aman", value: counts.AMAN, icon: ShieldCheck, tone: "ok", change: scoped.length ? `${Math.round(counts.AMAN / scoped.length * 100).toLocaleString("id-ID")}% dari total` : "Jadwal aman" },
            { id: "perawatan", title: "Siapkan part", value: perawatan, icon: AlertTriangle, tone: "prepare", change: `Siapkan ${counts["PREPARE PART"].toLocaleString("id-ID")} · segera ${counts["URGENT PREPARE"].toLocaleString("id-ID")}` },
            { id: "OVERDUE", title: "Lewat jadwal", value: counts.OVERDUE, icon: Wrench, tone: "danger", change: scoped.length ? `${Math.round(counts.OVERDUE / scoped.length * 100).toLocaleString("id-ID")}% dari total` : "Segera ganti" },
          ] as const).map((card) => {
            const active = (search.status ?? "") === card.id;
            return (
              <KpiCard key={card.title} pressed={active} onClick={() => patch({ status: active ? undefined : card.id || undefined })}
                icon={card.icon} tone={card.tone} label={card.title} value={card.value.toLocaleString("id-ID")} unit="part" hint={card.change} />
            );
          })}
        </BentoGrid>
      </section>

      {/* Sticky di bawah header HP (tinggi header ±6,5rem); z-30 di bawah header z-40 dan dialog z-50. */}
      <section aria-label="Pencarian dan filter monitoring" className="sticky top-16 z-30 min-w-0 bg-bg pb-2 before:absolute before:inset-x-0 before:-top-8 before:h-8 before:bg-bg before:content-[''] lg:top-[65px]">
        <div className="rounded-2xl border border-line bg-card p-2.5 shadow-[0_10px_20px_-16px_rgb(0_0_0/0.45)]">
          <Toolbar className="lg:items-end lg:[&>div:last-child]:grid-flow-row lg:[&>div:last-child]:grid-cols-[minmax(0,11rem)_minmax(0,11rem)_minmax(0,9.5rem)] [&_button]:whitespace-nowrap"
            search={<div className="min-w-0">
              <label htmlFor="daftar-cari" className="mb-1 block text-[13px] font-medium leading-snug text-ink">Cari</label>
              <span className="relative block min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <Input id="daftar-cari" className="w-full pl-9" type="search" placeholder="Cari unit, part, section, atau mekanik" value={query} onChange={(event) => setQuery(event.target.value)} />
              </span>
            </div>}
            filters={<div className="col-span-2 min-w-0 lg:col-span-1"><Picker label="Status" value={search.status ?? ""} placeholder="Semua status" options={[{value:"",label:"Semua status"},{value:"AMAN",label:"Aman"},{value:"perawatan",label:"Perawatan"},{value:"OVERDUE",label:"Lewat jadwal"},{value:"PREPARE PART",label:"Siapkan part"},{value:"URGENT PREPARE",label:"Segera siapkan"},{value:"aksi",label:"Perlu tindakan"},{value:"hm",label:"HM belum diisi"},{value:"belum",label:"Belum ada jadwal"}]} onChange={(value) => patch({ status: value ? value as MonitoringSearch["status"] : undefined })} /></div>}
            actions={<>
              <Popover open={filtersOpen} onOpenChange={(next) => { if (next) openAdvancedFilters(); else setFiltersOpen(false); }}>
                <PopoverTrigger asChild>
                  <button type="button" className={`${btnSecondary} min-w-0 gap-1 px-2 ${filtersOpen ? "border-steel bg-soft" : ""}`} aria-label="Filter lainnya monitoring">
                    <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="whitespace-nowrap">Filter lainnya</span>
                    {activeFilters.filter((item) => item.key !== "status" && item.key !== "query").length > 0 ? <span className="text-[11px]">({activeFilters.filter((item) => item.key !== "status" && item.key !== "query").length})</span> : null}
                  </button>
                </PopoverTrigger>
                {wide ? (
                  <PopoverContent align="end" sideOffset={6} collisionPadding={8} className="z-50 w-[min(28rem,calc(100vw-1rem))] p-3">
                    {advancedFilterForm}
                  </PopoverContent>
                ) : null}
              </Popover>
              <button type="button" className={`${btnSecondary} min-w-0 px-2`} aria-label="Atur ulang filter monitoring" title="Atur ulang semua filter"
                onClick={() => { patch({ status: undefined, komponen: undefined, section: undefined, month: undefined, pasang: undefined }); setQuery(""); setSort("jadwal"); setAktifOnly(true); }}>
                <RotateCcw className="size-4 shrink-0" aria-hidden="true" /> Atur ulang
              </button>
            </>}
          />
        </div>
        {!wide ? (
          <Modal open={filtersOpen} title="Filter lainnya" description="Sesuaikan hasil monitoring." onClose={() => setFiltersOpen(false)}>
            {advancedFilterForm}
          </Modal>
        ) : null}
      </section>

      {activeFilters.length > 0 ? (
        <ChipRow>
          <span className="text-xs font-semibold text-muted">Filter aktif:</span>
          {activeFilters.map((item) => (
            <button key={item.key} type="button" aria-label={`Hapus filter ${item.label}`}
              onClick={() => item.key === "query" ? setQuery("") : patch({ [item.key]: undefined } as Partial<MonitoringSearch>)}
              title={item.label}
              className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1 text-[13px] font-medium text-ink hover:bg-soft md:min-h-10">
              <span className="min-w-0 break-words text-left">{item.label}</span>
              <X className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
            </button>
          ))}
        </ChipRow>
      ) : null}

      <section aria-label="Hasil monitoring part" className="min-w-0 space-y-3">
        <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base">
              {effectiveView === "kartu" ? <LayoutGrid className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /> : <TableProperties className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" />}
              Hasil monitoring
            </h2>
            <p className="mt-0.5 break-words text-[13px] text-muted">{effectiveView === "kartu" ? "Tampilan kartu" : wide ? "Tabel ringkas" : "Daftar part"}</p>
          </div>
          <div className="flex w-full min-w-0 flex-wrap items-stretch gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
            <div className="hidden shrink-0 grid-cols-2 items-center gap-0.5 rounded-xl border border-line bg-soft p-1 md:grid md:w-52" role="group" aria-label="Tampilan data">
              <button type="button" onClick={() => setView("kartu")} aria-pressed={view === "kartu"} className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-semibold md:min-h-10 ${view === "kartu" ? "bg-card text-steel" : "text-muted"}`}><LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" /> Kartu</button>
              <button type="button" onClick={() => setView("tabel")} aria-pressed={view === "tabel"} className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-semibold md:min-h-10 ${view === "tabel" ? "bg-card text-steel" : "text-muted"}`}><TableProperties className="h-4 w-4 shrink-0" aria-hidden="true" /> Tabel</button>
            </div>
            <ExcelBar
              mode="monitoring"
              quiet
              compactRow
              parts={ordered}
              events={events.filter((event) => shownUnits.has(event.cn))}
              all={{ parts, events }}
              today={today}
            />
          </div>
        </div>
        {effectiveView === "kartu" ? (
          <CardPages key={`${query}|${JSON.stringify(search)}|${aktifOnly}|${sort}`} rows={ordered} today={today} avgChecks={avgChecks} />
        ) : (
          <FullTable key={`${query}|${JSON.stringify(search)}|${aktifOnly}|${sort}`} rows={ordered} today={today} />
        )}
      </section>
    </div>
  );
}

/** Paginated card layout. Matches table pagination while preserving compact cards. */
function CardPages({ rows, today, avgChecks }: { rows: PartRow[]; today: string; avgChecks: ReturnType<typeof avgChecksByUnit> }) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const visible = rows.slice((currentPage - 1) * perPage, currentPage * perPage);
  const start = rows.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, rows.length);
  const seen = new Set<string>();

  if (!rows.length) return <EmptyState message="Tidak ada part yang sesuai filter." />;

  return (
    <div className="min-w-0 space-y-2.5">
      <div className="grid min-w-0 auto-rows-auto grid-cols-1 items-stretch gap-2.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {visible.map((part) => {
          const firstOfUnit = !seen.has(part.cn);
          seen.add(part.cn);
          return (
            <PartCard key={part.id} part={part} today={today} compact denseMobile avgCheck={firstOfUnit ? (avgChecks.get(part.cn) ?? null) : null} />
          );
        })}
      </div>
      <PaginationBar className="rounded-2xl border border-line bg-card" total={rows.length} start={start} end={end} noun="part"
        page={currentPage} pageCount={pageCount} perPage={perPage} sizes={[10, 20, 50]} onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
    </div>
  );
}

/** Full comparison columns on wide screens, readable three-column table on phones.
 * "Lihat" uses the same shared Modal as other MEKTEK pages, never an expanding table row.
 */
function FullTable({ rows, today }: { rows: PartRow[]; today: string }) {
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
  const head = "sticky !top-16 !z-20 h-10 whitespace-nowrap border-b border-line bg-soft px-2.5 py-1.5 text-left text-xs font-semibold text-ink shadow-[0_1px_0_var(--color-line)] lg:!top-[8.75rem]";
  const cell = "border-b border-line px-2.5 py-1.5 align-middle text-[13px]";
  const desktop = "hidden lg:table-cell";
  const wide = "hidden xl:table-cell";

  return (
    <>
      <div className="min-w-0 overflow-clip rounded-2xl border border-line bg-card">
        <div className="grid gap-2 bg-soft/30 p-2 sm:grid-cols-2 sm:[&>*:only-child]:col-span-2 lg:hidden" aria-label="Daftar monitoring part">
          {visible.map((part) => {
            const sisaHm = displaySisaHm(part, today);
            return (
            <ListRow key={part.id}
              title={part.komponen}
              meta={<><Link to="/unit/$cn" params={{ cn: part.cn }} className="break-all font-mono font-bold text-steel hover:underline">{part.cn}</Link> · {part.section || part.site || "-"} · Jadwal ganti: <span className="whitespace-nowrap tabular-nums">{formatDate(part.tglPlan)}</span></>}
              value={<span className={sisaHm != null && sisaHm < 0 ? "text-danger" : part.status === "URGENT PREPARE" ? "text-s-urgent" : part.status === "PREPARE PART" ? "text-s-prepare-ink" : undefined}>{signedHm(sisaHm)}</span>}
              valueLabel="HM sisa"
              badge={part.aktif ? <StatusBadge status={part.status} /> : <Badge tone="info" title="Sudah diganti">Diganti</Badge>}
              actions={<>
                <RowAction kind="view" aria-label={`Lihat detail ${part.cn} ${part.komponen}`} onClick={() => setSelected(part)} />
                {isAdmin ? <RowAction kind="edit" aria-label={`Ubah catatan ${part.cn} ${part.komponen}`} onClick={() => setEditing(part)} disabled={!snapshot.events.some((event) => event.id === part.id)} /> : null}
              </>}
            />
            );
          })}
          {!visible.length ? <EmptyState compact message="Tidak ada part yang sesuai filter." /> : null}
        </div>
        <div className="hidden min-w-0 lg:block" role="region" aria-label="Tabel monitoring part" tabIndex={0}>
          <Table className="table-sticky-action w-full border-separate border-spacing-0 text-left lg:[&_td:last-child_button]:w-auto lg:[&_td:last-child_button]:min-w-24">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className={`${head} hidden w-10 text-center lg:table-cell`}>No</TableHead>
                <TableHead scope="col" className={`${head} w-[43%] lg:w-auto`}>Unit / Part</TableHead>
                <TableHead scope="col" className={`${head} ${wide}`}>Model / Section</TableHead>
                <TableHead scope="col" className={`${head} ${desktop} text-right`}>HM Terakhir (HM)</TableHead>
                <TableHead scope="col" className={`${head} ${wide} text-right`}>Target HM (HM)</TableHead>
                <TableHead scope="col" className={`${head} ${desktop} text-right`}>Sisa HM (HM)</TableHead>
                <TableHead scope="col" className={`${head} w-[34%] lg:w-auto`}>Status / Jadwal</TableHead>
                <TableHead scope="col" className={`${head} ${desktop}`}>Jadwal Ganti</TableHead>
                <TableHead scope="col" className={`${head} w-[23%] text-center lg:w-auto`}>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((part, index) => (
                <TableRow key={part.id} className="bg-card even:bg-soft/40 hover:bg-soft">
                  <TableCell className={`${cell} ${desktop} text-center tabular-nums text-muted`}>{start + index}</TableCell>
                  <TableHead scope="row" className={`${cell} static z-auto bg-transparent min-w-0 text-left font-normal`}>
                    <Link to="/unit/$cn" params={{ cn: part.cn }} className="block break-words font-mono text-xs font-bold text-steel hover:underline">{part.cn}</Link>
                    <span className="mt-0.5 block break-words font-semibold leading-snug text-ink">{part.komponen}</span>
                    <span className="mt-0.5 block break-words text-[11px] leading-snug text-muted lg:hidden">{part.section || part.site || "-"}</span>
                  </TableHead>
                  <TableCell className={`${cell} ${wide} text-ink`}>
                    <span className="block break-words font-medium leading-snug">{part.eqType || part.kategori || "-"}</span>
                    <span className="block break-words text-[11px] leading-snug text-muted">{part.model || part.section || "-"}</span>
                  </TableCell>
                  <TableCell className={`${cell} ${desktop} whitespace-nowrap text-right font-medium tabular-nums`}>{part.hmTerakhir == null ? "—" : <>{formatHm(part.hmTerakhir)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                  <TableCell className={`${cell} ${wide} whitespace-nowrap text-right tabular-nums`}>{part.spoHm == null ? "—" : <>{formatHm(part.spoHm)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                  <TableCell className={`${cell} ${desktop} whitespace-nowrap text-right font-semibold tabular-nums ${displaySisaHm(part, today) == null ? "text-muted" : (displaySisaHm(part, today) as number) < 0 ? "text-danger" : (displaySisaHm(part, today) as number) < 1000 ? "text-amber" : "text-ok"}`}>{displaySisaHm(part, today) == null ? "—" : <>{signedHm(displaySisaHm(part, today))} <span className="font-normal text-muted">HM</span></>}</TableCell>
                  <TableCell className={`${cell} min-w-0`}>
                    {part.aktif ? <StatusBadge status={part.status} /> : <Badge tone="info" title="Sudah diganti">Diganti</Badge>}
                  </TableCell>
                  <TableCell className={`${cell} ${desktop} whitespace-nowrap text-xs tabular-nums`}>{formatDate(part.tglPlan)}</TableCell>
                  <TableCell className={`${cell} text-right`}>
                    <div className="flex flex-nowrap items-center justify-end gap-1">
                      <RowAction kind="view" aria-label={`Lihat detail ${part.cn} ${part.komponen}`} onClick={() => setSelected(part)} />
                      {isAdmin ? <RowAction kind="edit" aria-label={`Ubah catatan ${part.cn} ${part.komponen}`} onClick={() => setEditing(part)}
                        disabled={!snapshot.events.some((event) => event.id === part.id)} /> : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!visible.length ? <TableRow><TableCell colSpan={9} className="p-3"><EmptyState compact message="Tidak ada part yang sesuai filter." /></TableCell></TableRow> : null}
            </TableBody>
          </Table>
        </div>
        <PaginationBar total={rows.length} start={start} end={end} noun="part"
          page={currentPage} pageCount={pageCount} perPage={perPage} sizes={[10, 20, 50]} onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
      </div>
      <Modal open={selected !== null} size="lg" title={selected ? `${selected.cn} · ${selected.komponen}` : "Detail part"}
        description={selected ? [selected.problem, selected.section || selected.site].filter(Boolean).join(" · ") || undefined : undefined}
        onClose={() => setSelected(null)}
      >
        {selected ? <PartDetailContent part={selected} today={today} isAdmin={isAdmin} canEdit={snapshot.events.some((event) => event.id === selected.id)} onEdit={() => { setEditing(selected); setSelected(null); }} /> : null}
      </Modal>
      {editing && editRecord ? <EditEvent key={editRecord.id} event={editRecord}
        components={snapshot.components.map((component) => component.nama)}
        problems={snapshot.problems.map((problem) => problem.nama)}
        today={snapshot.today}
        onClose={() => setEditing(null)}
        onSaved={async () => { setEditing(null); await router.invalidate(); }}
      /> : null}
    </>
  );
}

/** Indonesian decimal comma everywhere in Riwayat: 4,5% (never 4.5%). */
const pct1 = (value: number) => `${value.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

function ReplacementHistory() {
  const { events, today, components } = useSnapshot();
  const site = useSiteKode();
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState("");
  const [part, setPart] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [mechanic, setMechanic] = useState("");
  const [filtersOpen,setFiltersOpen] = useState(false);
  const wide = useMediaQuery("(min-width: 768px)");
  const [draft,setDraft] = useState({month:"",part:"",problems:[] as string[],dateFrom:"",dateTo:"",mechanic:"",quality:""});
  const [quality, setQuality] = useState("");
  const [sequence, setSequence] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [selected, setSelected] = useState<(EventRec & { sequence: number; lifetime: number | null; spo: number | null; achievement: number | null; issues: string[] }) | null>(null);
  const [analysisPart,setAnalysisPart] = useState<string|null>(null);
  const [unitQuery,setUnitQuery] = useState("");
  const [unitStatus,setUnitStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
      return {...e,sequence,lifetime,spo,issues,achievement: lifetime != null && spo != null && spo > 0 ? lifetime/spo*100 : null};
    }).reverse();
  }, [events, components]);
  const options = (values: string[], label: string) => [{value:"",label}, ...[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,"id")).map(value=>({value,label:value}))];
  const problemOptions = [...new Set(history.map(e=>e.problem?.trim()).filter(Boolean) as string[])].sort((a,b)=>a.localeCompare(b,"id"));
  const scoped = history.filter(e => (!month || monthKey(e.tanggal) === month) && (!dateFrom || e.tanggal >= dateFrom) && (!dateTo || e.tanggal <= dateTo) && (!part || e.komponen === part) && (!problems.length || problems.includes(e.problem?.trim() || "__none")) && (!mechanic || (mechanic === "__empty" ? !((e.mechanicNameDisplay ?? e.mechanicName)?.trim()) : (e.mechanicNameDisplay ?? e.mechanicName) === mechanic)) && [e.cn,e.komponen,e.problem,e.mechanicNameDisplay ?? e.mechanicName].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const rows = scoped.filter(e => (!sequence || (sequence === "repeat" ? e.sequence >= 2 : e.sequence === Number(sequence))) && (!quality || e.issues.includes(quality)));
  type Analysis = {cn:string;part:string;count:number;sum:number;valid:number;spo:number|null;achievementSum:number;hit:number;critical:number;units:Set<string>};
  function aggregate(byUnit:boolean) {
    const groups = new Map<string,Analysis>();
    for(const e of rows) {
      if(!e.komponen) continue;
      const key=JSON.stringify([byUnit?e.cn:"",e.komponen]);
      const g=groups.get(key) ?? {cn:byUnit?e.cn:"",part:e.komponen,count:0,sum:0,valid:0,spo:e.spo,achievementSum:0,hit:0,critical:0,units:new Set<string>()};
      g.units.add(e.cn);
      if(e.sequence>=2) g.count++;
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
    return <div className="min-w-0 space-y-1"><div className="flex min-w-0 justify-between gap-2 text-xs"><span className="min-w-0 break-words font-semibold">{g.cn||g.part}</span><span className={"shrink-0 whitespace-nowrap font-semibold tabular-nums "+(p==null?"text-muted":p<50?"text-danger":p<100?"text-amber":"text-ok")}>{p==null?"Belum ada":pct1(p)}</span></div><div className="h-2.5 overflow-hidden rounded-md bg-soft"><div className={"h-full rounded-md "+(p==null?"bg-soft":p<50?"bg-danger":p<100?"bg-s-prepare":"bg-ok")} style={{width:Math.min(100,Math.max(0,p??0))+"%"}}/></div><div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-xs tabular-nums text-muted"><span>Aktual {g.valid?formatHm(g.sum/g.valid)+" HM":"-"}</span><span>SPO {g.spo==null?"-":formatHm(g.spo)+" HM"}</span></div><p className="break-words text-[13px] tabular-nums text-muted" title={`${g.units.size} unit · ${g.valid} lifetime valid`}>{g.units.size.toLocaleString("id-ID")} unit · {g.valid.toLocaleString("id-ID")} lifetime valid · {g.valid?pct1(g.hit/g.valid*100)+" capai SPO":"Belum dievaluasi"}</p></div>;
  }
  const pageCount = Math.max(1,Math.ceil(rows.length/perPage));
  const current = Math.min(page,pageCount);
  const visible = rows.slice((current-1)*perPage,current*perPage);
  async function exportHistory() {
    setBusy(true); setError("");
    try {
      const XLSX = await import("xlsx");
      const headers = ["JENIS","CN_UNIT","TANGGAL","HM","KOMPONEN","PROBLEM","NAMA_MEKANIK","PERGANTIAN_KE","LIFETIME_HM","SPO_HM_SAAT_INI","PENCAPAIAN_PERSEN","VALIDASI_DATA"];
      const sheet = XLSX.utils.aoa_to_sheet([headers,...rows.map(e=>[e.jenis,e.cn,e.tanggal,e.hm,e.komponen,e.problem,e.mechanicNameDisplay ?? e.mechanicName ?? "",e.sequence,e.lifetime,e.spo,e.achievement == null ? null : Math.round(e.achievement*10)/10,e.issues.join("; ")])]);
      sheet["!cols"] = headers.map(h=>({wch:Math.max(18,h.length+3)}));
      if(sheet["!ref"]) sheet["!autofilter"]={ref:sheet["!ref"]};
      const book=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book,sheet,"RIWAYAT_PERGANTIAN");
      const analysisHeaders=["PART","UNIT","JUMLAH_UNIT","PERGANTIAN_BERULANG","LIFETIME_VALID","RATA_RATA_HM","SPO_HM","PENCAPAIAN_PERSEN","MENCAPAI_SPO","TINGKAT_KEBERHASILAN_PERSEN"];
      for(const [name,data] of [["ANALISIS_PART",partAnalysis],["ANALISIS_UNIT",unitAnalysis]] as const) {
        const sh=XLSX.utils.aoa_to_sheet([analysisHeaders,...data.map(g=>[g.part,g.cn,g.units.size,g.count,g.valid,g.valid?g.sum/g.valid:null,g.spo,pct(g),g.hit,g.valid?g.hit/g.valid*100:null])]);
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
    ...problems.map(value => ({value: value === "__none" ? "Tanpa kerusakan" : value, clear: () => setProblems(old => old.filter(v => v !== value))})),
    mechanic ? {value: mechanic === "__empty" ? "Mekanik belum diisi" : mechanic, clear: () => setMechanic("")} : null,
    quality ? {value: quality, clear: () => setQuality("")} : null,
    sequence ? {value: sequence === "repeat" ? "Replace ke-2 dan seterusnya" : "Replace ke-"+sequence, clear: () => setSequence("")} : null,
  ].filter((f): f is {value: string; clear: () => void} => Boolean(f));
  return <div className="min-w-0 space-y-3">
    <PageHeader icon={Wrench} eyebrow="Monitoring part" title="Riwayat ganti" description={`${rows.length.toLocaleString("id-ID")} part · ${new Set(rows.map(e=>e.cn)).size.toLocaleString("id-ID")} unit`} />
    <BentoGrid className="auto-rows-fr grid-cols-2 gap-2.5 md:grid-cols-4">
      {([{label:"Total ganti",value:scoped.length,unit:"kali",filter:"",icon:Wrench,tone:"steel",hint:`${new Set(scoped.map(e=>e.komponen)).size.toLocaleString("id-ID")} jenis part`},{label:"Unit ganti",value:new Set(scoped.map(e=>e.cn)).size,unit:"unit",filter:"",icon:Layers3,tone:"steel",hint:scoped.length?`Rata-rata ${(scoped.length/Math.max(1,new Set(scoped.map(e=>e.cn)).size)).toLocaleString("id-ID",{maximumFractionDigits:1})} kali per unit`:"Sesuai filter"},{label:"Pertama",value:scoped.filter(e=>e.sequence===1).length,unit:"kali",filter:"1",icon:ShieldCheck,tone:"ok",hint:scoped.length?`${Math.round(scoped.filter(e=>e.sequence===1).length/scoped.length*100).toLocaleString("id-ID")}% dari total ganti`:"Sesuai filter"},{label:"Berulang",value:scoped.filter(e=>e.sequence>=2).length,unit:"kali",filter:"repeat",icon:RotateCcw,tone:"prepare",hint:scoped.length?`${Math.round(scoped.filter(e=>e.sequence>=2).length/scoped.length*100).toLocaleString("id-ID")}% dari total ganti`:"Sesuai filter"}] as const).map(c=><KpiCard key={c.label} label={c.label} value={c.value.toLocaleString("id-ID")} unit={c.unit} icon={c.icon} tone={c.tone} pressed={sequence===c.filter && c.label!=="Unit ganti"} onClick={()=>{setSequence(c.filter);setPage(1);}} hint={c.hint} />)}
    </BentoGrid>
    <p className="text-[13px] leading-relaxed text-muted">Urutan per unit dan part. Pencapaian memakai SPO master saat ini. Lifetime adalah selisih HM dari ganti sebelumnya; kosong jika HM tidak valid atau tanggal sama.</p>
    <section className="grid min-w-0 gap-2.5 md:grid-cols-2">
      <SectionCard title="Pencapaian SPO per part" description="Rata-rata lifetime valid · pilih part untuk rincian" className="flex min-w-0 flex-col [&>div]:flex [&>div]:min-w-0 [&>div]:flex-1 [&>div]:flex-col">
        <div className="mt-2 max-h-80 space-y-2 overflow-y-auto md:h-72 md:max-h-none lg:h-[clamp(280px,40vh,400px)]">{partAnalysis.map(g=><button key={g.part} type="button" className="block w-full text-left" onClick={()=>openAnalysis(g.part)}>{analysisBar(g)}</button>)}{!partAnalysis.length?<p className="text-xs text-muted">Belum ada data part.</p>:null}</div>
        <p className="mt-auto pt-2 text-xs text-muted">Merah: di bawah 50% · Kuning: 50% sampai di bawah 100% · Hijau: 100% ke atas</p>
      </SectionCard>
      <SectionCard title="Frekuensi per part" description="Ganti ke-2 dan seterusnya · mengikuti filter" className="flex min-w-0 flex-col [&>div]:flex [&>div]:min-w-0 [&>div]:flex-1 [&>div]:flex-col">
        <div className="mt-2 max-h-80 space-y-1 overflow-y-auto md:h-72 md:max-h-none lg:h-[clamp(280px,40vh,400px)]">
          {ranking.map(g=>{const max=ranking[0]?.count||1;const p=pct(g);return <button key={g.part} type="button" className="block min-h-11 w-full min-w-0 rounded-lg px-2 py-1.5 text-left hover:bg-soft md:min-h-10" aria-label={`Lihat analisis ${g.part}`} onClick={()=>openAnalysis(g.part)}><span className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-2"><span className="min-w-0"><span className="break-words text-xs font-semibold">{g.part}</span><span className="block text-xs tabular-nums text-muted">{g.units.size.toLocaleString("id-ID")} unit</span></span><span className="whitespace-nowrap text-xs font-bold tabular-nums text-steel">{g.count.toLocaleString("id-ID")} kali</span><span className={"whitespace-nowrap text-xs font-semibold tabular-nums "+(p==null?"text-muted":p<50?"text-danger":p<100?"text-amber":"text-ok")}>{p==null?"-":pct1(p)+" SPO"}</span></span><span className="mt-1 block h-2 overflow-hidden rounded-full bg-soft"><span className="block h-full rounded-full bg-steel" style={{width:Math.max(4,g.count/max*100)+"%"}} /></span></button>;})}
          {!ranking.length ? <p className="text-xs text-muted">Belum ada pergantian berulang pada filter ini.</p> : null}
        </div>
        <dl className="mt-auto grid grid-cols-3 gap-x-3 border-t border-line pt-2 text-left">
          <div className="min-w-0"><dt className="text-xs text-muted">Total berulang</dt><dd className="mt-0.5 text-base font-bold tabular-nums text-ink">{ranking.reduce((sum, g) => sum + g.count, 0).toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">kali</small></dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted">Jenis part</dt><dd className="mt-0.5 text-base font-bold tabular-nums text-ink">{ranking.length.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">jenis</small></dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted">Paling sering</dt><dd className="mt-0.5 break-words text-[13px] font-bold leading-snug text-ink">{ranking[0]?.part ?? "-"}</dd></div>
        </dl>
        <p className="pt-2 text-xs text-muted">Pilih part untuk rincian. Bar mengikuti frekuensi terbanyak.</p>
      </SectionCard>
      <SectionCard title="Tren komponen" description="Semua ganti part per bulan · mengikuti filter" className="flex min-w-0 flex-col [&>div]:flex [&>div]:min-w-0 [&>div]:flex-1 [&>div]:flex-col">
        {trendMonths.length ? <div className="mt-2 flex min-w-0 flex-1 flex-col gap-2 [&>*:first-child]:order-2">
          <div className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">{trendParts.map((part,i)=><span key={part} className="inline-flex min-w-0 items-center gap-1.5"><span className={"size-2.5 shrink-0 rounded-sm "+trendColors[i]} /><span className="break-words" title={part}>{part}</span><span className="font-bold tabular-nums text-ink">{(trendRanked.find(x=>x.part===part)?.count??0).toLocaleString("id-ID")} kali</span></span>)}<span className="inline-flex items-center gap-1.5"><span className="size-2.5 shrink-0 rounded-sm bg-line" />Lainnya <span className="font-bold tabular-nums text-ink">{trendOtherCount.toLocaleString("id-ID")} kali</span></span></div>
          <div className="flex min-h-40 min-w-0 flex-1 items-stretch gap-2 overflow-x-auto pb-1" role="img" aria-label="Grafik tren komponen per bulan">
            {trendMonths.map(m=><div key={m.month} className="flex min-w-10 flex-1 basis-10 flex-col items-center gap-1" title={m.label+": "+m.total+" kali"}>
              <span className="text-[11px] font-bold tabular-nums text-steel">{m.total.toLocaleString("id-ID")}</span>
              <span className="flex min-h-24 w-full max-w-16 flex-1 flex-col-reverse overflow-hidden rounded-t-lg bg-soft">
                {m.parts.map(x=>x.count?<span key={x.part} className={"block w-full "+x.color} style={{height:(x.count/trendMax*100)+"%"}} title={x.part+": "+x.count} />:null)}
                {m.other>0?<span className="block w-full bg-line" style={{height:(m.other/trendMax*100)+"%"}} title={"Lainnya: "+m.other} />:null}
              </span>
              <span className="w-full break-words text-center text-[10px] leading-tight text-muted">{m.label}</span>
            </div>)}
          </div>
        </div> : <p className="mt-2 flex flex-1 items-center text-xs text-muted">Tidak ada data pada filter ini.</p>}
      </SectionCard>
      <SectionCard title="Validasi data" description="Indikasi tinjau, bukan vonis salah." className="flex min-w-0 flex-col [&>div]:flex [&>div]:min-w-0 [&>div]:flex-1 [&>div]:flex-col">
        <div className="mt-2 grid flex-1 auto-rows-fr grid-cols-2 items-stretch gap-2">{([["Mekanik kosong","Mekanik kosong"],["HM tidak wajar","HM tidak wajar"],["Potensi duplikasi","Potensi duplikasi"],["Part tidak ada di master","Part tidak ada di master"]] as const).map(([q,label])=><button key={q} type="button" aria-pressed={quality===q} aria-label={`Filter ${q}`} title={q} className={"flex min-h-14 min-w-0 flex-col justify-center rounded-lg border p-2.5 text-left text-xs "+(quality===q?"border-steel bg-soft":"border-line hover:bg-soft")} onClick={()=>{setQuality(quality===q?"":q);setSequence("");setPage(1);}}><span className={"block text-lg font-bold tabular-nums "+(scoped.filter(e=>e.issues.includes(q)).length>0?"text-danger":"text-ok")}>{scoped.filter(e=>e.issues.includes(q)).length.toLocaleString("id-ID")}</span><span className="block break-words leading-snug">{label}</span></button>)}</div>
      </SectionCard>
    </section>
    <section aria-label="Pencarian dan filter riwayat" className="sticky top-16 z-30 min-w-0 space-y-2.5 bg-bg pb-2 before:absolute before:inset-x-0 before:-top-8 before:h-8 before:bg-bg before:content-[''] lg:top-[65px]">
      <div className="rounded-2xl border border-line bg-card p-2.5 shadow-[0_10px_20px_-16px_rgb(0_0_0/0.45)]">
        <Toolbar className="lg:items-end lg:[&>div:last-child]:grid-flow-row lg:[&>div:last-child]:grid-cols-[minmax(0,11rem)_minmax(0,11rem)_minmax(0,9.5rem)_minmax(0,10.5rem)] [&_button]:whitespace-nowrap"
          search={<div className="min-w-0">
            <label htmlFor="riwayat-cari" className="mb-1 block text-[13px] font-medium leading-snug text-ink">Cari</label>
            <span className="relative block min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true"/>
              <Input id="riwayat-cari" className="w-full pl-9" type="search" placeholder="Cari unit, part, atau mekanik" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/>
            </span>
          </div>}
          filters={<div className="col-span-2 min-w-0 lg:col-span-1"><Picker label="Replace ke-" value={sequence} options={[{value:"",label:"Semua"},{value:"repeat",label:"Ke-2 dan seterusnya"},...Array.from({length:Math.max(3,...history.map(e=>e.sequence))},(_,i)=>({value:String(i+1),label:`Ke-${i+1}`}))]} onChange={v=>{setSequence(v);setPage(1);}} /></div>}
          actions={<>
            <Popover open={filtersOpen} onOpenChange={(next)=>{if(next)setDraft({month,part,problems:[...problems],dateFrom,dateTo,mechanic,quality});setFiltersOpen(next);}}><PopoverTrigger asChild><button type="button" className={btnSecondary+" min-w-0 gap-1.5 px-2.5"} aria-label="Filter lainnya riwayat"><SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true"/><span className="whitespace-nowrap">Filter lainnya</span>{[month,part,dateFrom||dateTo,mechanic,quality].filter(Boolean).length+problems.length ? <span className="text-[11px]">({[month,part,dateFrom||dateTo,mechanic,quality].filter(Boolean).length+problems.length})</span>:null}</button></PopoverTrigger>{wide ? <PopoverContent align="end" sideOffset={6} collisionPadding={8} className="z-50 max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100vw-1rem))] overflow-y-auto p-3">
        <div className="space-y-3">
        {wide ? <div className="min-w-0"><h3 className="text-[15px] font-semibold leading-snug text-ink">Filter lainnya</h3><p className="mt-0.5 text-[13px] leading-relaxed text-muted">Sesuaikan riwayat pergantian.</p></div> : null}
        <FormGrid className="grid-cols-1 gap-2.5 sm:grid-cols-2">        <Picker label="Periode" value={draft.month} options={[{value:"",label:"Semua periode"},...[...new Set(history.map(e=>monthKey(e.tanggal)))].sort().reverse().map(value=>({value,label:monthLabel(value)}))]} onChange={v=>setDraft(d=>({...d,month:v}))} />
        <Picker label="Part" value={draft.part} options={options(history.map(e=>e.komponen ?? ""),"Semua part")} onChange={v=>setDraft(d=>({...d,part:v}))} />
        <DatePicker label="Tanggal mulai" value={draft.dateFrom} onChange={v=>setDraft(d=>({...d,dateFrom:v}))} />
        <DatePicker label="Tanggal selesai" value={draft.dateTo} onChange={v=>setDraft(d=>({...d,dateTo:v}))} />
        <fieldset className="min-w-0 sm:col-span-2"><legend className="text-xs font-semibold">Kerusakan <span className="font-normal text-muted">(bisa pilih lebih dari 1)</span></legend><div className="mt-1.5 grid max-h-44 gap-1 overflow-y-auto border-y border-line py-2 sm:grid-cols-2">{[...problemOptions,"__none"].map(value=><label key={value} className="flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-soft md:min-h-10"><input type="checkbox" className="size-5 shrink-0 accent-steel" checked={draft.problems.includes(value)} onChange={e=>setDraft(d=>({...d,problems:e.target.checked?[...d.problems,value]:d.problems.filter(v=>v!==value)}))} /><span className="min-w-0 break-words">{value==="__none"?"Tanpa kerusakan":value}</span></label>)}</div></fieldset>
        <Picker label="Mekanik" value={draft.mechanic} options={[...options(history.map(e=>e.mechanicNameDisplay ?? e.mechanicName ?? ""),"Semua mekanik"),{value:"__empty",label:"Belum diisi"}]} onChange={v=>setDraft(d=>({...d,mechanic:v}))} />
        <Picker label="Validasi data" value={draft.quality} options={[{value:"",label:"Semua data"},...["Mekanik kosong","HM tidak wajar","Potensi duplikasi","Part tidak ada di master"].map(value=>({value,label:value}))]} onChange={v=>setDraft(d=>({...d,quality:v}))} /></FormGrid>
        <div className="grid grid-cols-2 gap-2 border-t border-line pt-3 [&_button]:w-full [&_button]:whitespace-nowrap sm:flex sm:justify-end sm:[&_button]:w-auto"><button type="button" className={btnSecondary} onClick={()=>setDraft({month:"",part:"",problems:[],dateFrom:"",dateTo:"",mechanic:"",quality:""})}>Atur ulang</button><button type="button" className={btnPrimary} aria-label="Terapkan filter riwayat" onClick={()=>{setMonth(draft.month);setPart(draft.part);setProblems(draft.problems);setDateFrom(draft.dateFrom);setDateTo(draft.dateTo);setMechanic(draft.mechanic);setQuality(draft.quality);setPage(1);setFiltersOpen(false);}}>Terapkan filter</button></div>
        </div>
      </PopoverContent> : null}</Popover>
            <button type="button" className={btnSecondary+" min-w-0 px-2.5"} aria-label="Atur ulang semua filter" title="Atur ulang semua filter" onClick={()=>{setQuery("");setMonth("");setPart("");setProblems([]);setDateFrom("");setDateTo("");setMechanic("");setSequence("");setQuality("");setPage(1);}}><RotateCcw className="size-4 shrink-0" aria-hidden="true"/> Atur ulang</button>
            <div className="col-span-2 min-w-0 lg:col-span-1"><button type="button" className={btnSecondary+" w-full"} aria-label="Unduh Excel riwayat pergantian" disabled={busy || !rows.length} onClick={()=>void exportHistory()}><Download className="size-4 shrink-0" aria-hidden="true"/> {busy?"Menyiapkan…":"Unduh Excel"}</button></div>
          </>}
        />
        {!wide ? (
          <Modal open={filtersOpen} title="Filter lainnya" description="Sesuaikan riwayat pergantian." onClose={() => setFiltersOpen(false)}>
            <div className="space-y-3">
        {wide ? <div className="min-w-0"><h3 className="text-[15px] font-semibold leading-snug text-ink">Filter lainnya</h3><p className="mt-0.5 text-[13px] leading-relaxed text-muted">Sesuaikan riwayat pergantian.</p></div> : null}
        <FormGrid className="grid-cols-1 gap-2.5 sm:grid-cols-2">        <Picker label="Periode" value={draft.month} options={[{value:"",label:"Semua periode"},...[...new Set(history.map(e=>monthKey(e.tanggal)))].sort().reverse().map(value=>({value,label:monthLabel(value)}))]} onChange={v=>setDraft(d=>({...d,month:v}))} />
        <Picker label="Part" value={draft.part} options={options(history.map(e=>e.komponen ?? ""),"Semua part")} onChange={v=>setDraft(d=>({...d,part:v}))} />
        <DatePicker label="Tanggal mulai" value={draft.dateFrom} onChange={v=>setDraft(d=>({...d,dateFrom:v}))} />
        <DatePicker label="Tanggal selesai" value={draft.dateTo} onChange={v=>setDraft(d=>({...d,dateTo:v}))} />
        <fieldset className="min-w-0 sm:col-span-2"><legend className="text-xs font-semibold">Kerusakan <span className="font-normal text-muted">(bisa pilih lebih dari 1)</span></legend><div className="mt-1.5 grid max-h-44 gap-1 overflow-y-auto border-y border-line py-2 sm:grid-cols-2">{[...problemOptions,"__none"].map(value=><label key={value} className="flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-soft md:min-h-10"><input type="checkbox" className="size-5 shrink-0 accent-steel" checked={draft.problems.includes(value)} onChange={e=>setDraft(d=>({...d,problems:e.target.checked?[...d.problems,value]:d.problems.filter(v=>v!==value)}))} /><span className="min-w-0 break-words">{value==="__none"?"Tanpa kerusakan":value}</span></label>)}</div></fieldset>
        <Picker label="Mekanik" value={draft.mechanic} options={[...options(history.map(e=>e.mechanicNameDisplay ?? e.mechanicName ?? ""),"Semua mekanik"),{value:"__empty",label:"Belum diisi"}]} onChange={v=>setDraft(d=>({...d,mechanic:v}))} />
        <Picker label="Validasi data" value={draft.quality} options={[{value:"",label:"Semua data"},...["Mekanik kosong","HM tidak wajar","Potensi duplikasi","Part tidak ada di master"].map(value=>({value,label:value}))]} onChange={v=>setDraft(d=>({...d,quality:v}))} /></FormGrid>
        <div className="grid grid-cols-2 gap-2 border-t border-line pt-3 [&_button]:w-full [&_button]:whitespace-nowrap sm:flex sm:justify-end sm:[&_button]:w-auto"><button type="button" className={btnSecondary} onClick={()=>setDraft({month:"",part:"",problems:[],dateFrom:"",dateTo:"",mechanic:"",quality:""})}>Atur ulang</button><button type="button" className={btnPrimary} aria-label="Terapkan filter riwayat" onClick={()=>{setMonth(draft.month);setPart(draft.part);setProblems(draft.problems);setDateFrom(draft.dateFrom);setDateTo(draft.dateTo);setMechanic(draft.mechanic);setQuality(draft.quality);setPage(1);setFiltersOpen(false);}}>Terapkan filter</button></div>
        </div>
          </Modal>
        ) : null}
      </div>
    </section>
    {chips.length ? <ChipRow>{chips.map((f,i)=><button key={i} type="button" className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1 text-[13px] font-medium hover:bg-soft md:min-h-10" onClick={()=>{f.clear();setPage(1);}}><span className="break-words text-left" title={f.value}>{f.value}</span><X className="h-3 w-3 shrink-0"/></button>)}</ChipRow> : null}
    {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
    <section className="min-w-0 overflow-clip rounded-2xl border border-line bg-card">
      <div className="grid gap-2 bg-soft/30 p-2 sm:grid-cols-2 sm:[&>*:only-child]:col-span-2 lg:hidden">{visible.map(e=><ListRow key={e.id} title={e.komponen || "-"} meta={<><Link to="/unit/$cn" params={{cn:e.cn}} className="font-mono font-bold text-steel hover:underline">{e.cn}</Link> · <span className="whitespace-nowrap tabular-nums">{formatDate(e.tanggal)}</span> · {e.problem || "-"} · {(e.mechanicNameDisplay ?? e.mechanicName) || "Tanpa mekanik"}<span className="block">Lifetime {e.lifetime == null ? "-" : `${formatHm(e.lifetime)} HM`}{e.achievement != null ? <> · <span className={"font-semibold tabular-nums "+(e.achievement<50?"text-danger":e.achievement<100?"text-amber":"text-ok")}>{pct1(e.achievement)} SPO</span></> : ""}</span></>} value={formatHm(e.hm)} valueLabel="HM" badge={<Badge tone="info">Ke-{e.sequence}</Badge>} actions={<RowAction kind="view" onClick={()=>setSelected(e)} aria-label={`Lihat detail ${e.cn}`} />} />)}</div>
      <div className="hidden min-w-0 lg:block"><Table className="table-sticky-action border-separate border-spacing-0 [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:px-2.5 lg:[&_td:last-child_button]:w-auto lg:[&_td:last-child_button]:min-w-24"><TableHeader><TableRow className="bg-soft">{["Tanggal","Unit (unit)","Part","HM Ganti (HM)","Urutan (ke-)","Lifetime (HM)","Problem","Mekanik","Aksi"].map(label=><TableHead key={label} className={`sticky !top-16 !z-20 h-10 whitespace-nowrap border-b border-line bg-soft text-xs font-semibold text-ink shadow-[0_1px_0_var(--color-line)] lg:!top-[8.75rem] ${["Problem","Mekanik"].includes(label)?"hidden xl:table-cell":""} ${["HM Ganti (HM)","Urutan (ke-)","Lifetime (HM)"].includes(label)?"text-right":label==="Aksi"?"text-right":""}`}>{label}</TableHead>)}</TableRow></TableHeader><TableBody>{visible.map(e=><TableRow key={e.id} className="even:bg-soft/40 hover:bg-soft"><TableCell className="whitespace-nowrap tabular-nums">{formatDate(e.tanggal)}</TableCell><TableCell><Link to="/unit/$cn" params={{cn:e.cn}} className="whitespace-nowrap font-mono font-semibold text-steel hover:underline">{e.cn}</Link></TableCell><TableCell><span className="block break-words font-medium leading-snug">{e.komponen || "-"}</span></TableCell><TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{e.hm == null ? "—" : <>{formatHm(e.hm)} <span className="font-normal text-muted">HM</span></>}</TableCell><TableCell className="text-right tabular-nums">{e.sequence}</TableCell><TableCell className="whitespace-nowrap text-right tabular-nums">{e.lifetime == null ? "—" : <>{formatHm(e.lifetime)} <span className="font-normal text-muted">HM</span></> }{e.achievement != null ? <span className={"block text-[11px] font-semibold tabular-nums "+(e.achievement<50?"text-danger":e.achievement<100?"text-amber":"text-ok")}>{pct1(e.achievement)} SPO</span> : null}</TableCell><TableCell className="hidden xl:table-cell"><span className="block break-words leading-snug">{e.problem || "-"}</span></TableCell><TableCell className="hidden xl:table-cell"><span className="block break-words leading-snug">{(e.mechanicNameDisplay ?? e.mechanicName) || "Belum diisi"}</span></TableCell><TableCell className="text-right"><RowAction kind="view" onClick={()=>setSelected(e)} aria-label={`Lihat detail ${e.cn}`} /></TableCell></TableRow>)}</TableBody></Table></div>
      {!rows.length ? <EmptyState message="Tidak ada riwayat pergantian sesuai filter." /> : null}
      <PaginationBar total={rows.length} start={rows.length ? (current-1)*perPage+1 : 0} end={Math.min(current*perPage,rows.length)} noun="part" page={current} pageCount={pageCount} perPage={perPage} sizes={[10,20,50]} onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}} />
    </section>
    <Modal open={analysisPart!==null} size="md" title={analysisPart||"Analisis part"} onClose={()=>setAnalysisPart(null)}>
      {activeAnalysis?<div className="space-y-2.5">{analysisBar(activeAnalysis)}
      <div className="grid auto-rows-fr grid-cols-3 items-stretch gap-x-3 text-xs">{[["Capai SPO",activeAnalysis.hit],["Di bawah SPO",activeAnalysis.valid-activeAnalysis.hit-activeAnalysis.critical],["Kritis",activeAnalysis.critical]].map(([label,n])=><div key={label} className="min-w-0 border-b border-line/70 py-2"><p className="break-words leading-snug text-muted">{label}</p><p className={"font-bold tabular-nums "+(label==="Kritis"&&Number(n)>0?"text-danger":label==="Capai SPO"?"text-ok":"text-ink")}>{n} kali</p></div>)}</div>
      <div className="grid grid-cols-2 items-end gap-2">
      <div className="min-w-0">
        <label htmlFor="analisis-cari-unit" className="mb-1 block text-[13px] font-medium leading-snug text-ink">Cari unit</label>
        <Input id="analisis-cari-unit" type="search" placeholder="Nomor unit" value={unitQuery} onChange={e=>setUnitQuery(e.target.value)}/>
      </div>
      <Picker label="Pencapaian" value={unitStatus} options={[{value:"",label:"Semua unit"},{value:"below",label:"Di bawah SPO"},{value:"hit",label:"Capai SPO"},{value:"unknown",label:"Belum valid"}]} onChange={setUnitStatus}/>
      </div>
      <div className="max-h-80 divide-y divide-line/70 overflow-y-auto">{unitAnalysis.filter(g=>g.part===analysisPart&&g.cn.toLowerCase().includes(unitQuery.toLowerCase())&&(!unitStatus||(unitStatus==="unknown"?pct(g)==null:unitStatus==="hit"?(pct(g)??-1)>=100:pct(g)!=null&&(pct(g)??100)<100))).map(g=><button key={g.cn} type="button" aria-label={`Lihat analisis unit ${g.cn}`} className="block min-h-11 w-full px-1 py-2.5 text-left hover:bg-soft md:min-h-10" onClick={()=>{const e=history.find(e=>e.cn===g.cn&&e.komponen===g.part);if(e){setAnalysisPart(null);setSelected(e);}}}>{analysisBar(g)}</button>)}</div></div>:null}
    </Modal>
    <Modal open={selected !== null} size="md" title="Detail ganti part" onClose={()=>setSelected(null)}>{selected ? <div className="space-y-2.5"><dl className="grid grid-cols-2 gap-x-3 text-sm sm:grid-cols-3">{[["Unit",selected.cn],["Tanggal",formatDate(selected.tanggal)],["Part",selected.komponen || "-"],["HM ganti",formatHm(selected.hm)],["Ke-",String(selected.sequence)],["Lifetime",selected.lifetime == null ? "-" : `${formatHm(selected.lifetime)} HM`],["SPO kini",selected.spo == null ? "-" : `${formatHm(selected.spo)} HM`],["Pencapaian",selected.achievement == null ? "-" : pct1(selected.achievement)],["Problem",selected.problem || "-"],["Mekanik",(selected.mechanicNameDisplay ?? selected.mechanicName) || "Belum diisi"]].map(([label,value])=><div key={label} className="min-w-0 border-b border-line/70 py-2"><dt className="break-words text-[11px] font-medium text-muted">{label}</dt><dd className="mt-0.5 break-words font-semibold tabular-nums">{value}</dd></div>)}</dl><p className="border-y border-line py-2 text-xs text-muted">{selected.issues.length ? selected.issues.join(" · ") : "Tidak ada indikasi masalah pada pemeriksaan ini."}</p><h3 className="pt-0.5 text-[15px] font-semibold">Timeline unit</h3><div className="max-h-64 divide-y divide-line/70 overflow-y-auto">{history.filter(e=>e.cn===selected.cn && e.komponen===selected.komponen).map(e=><div key={e.id} className="py-2.5 text-xs"><p className="font-semibold">Ke-{e.sequence} · {formatDate(e.tanggal)} · {formatHm(e.hm)} HM</p><p className="break-words text-muted">{e.problem || "-"} · {(e.mechanicNameDisplay ?? e.mechanicName) || "Tanpa mekanik"}</p><p>Lifetime: {e.lifetime==null?"-":formatHm(e.lifetime)+" HM"}{e.achievement==null?"":" · "+pct1(e.achievement)+" SPO"}</p></div>)}</div></div> : null}</Modal>
  </div>;
}
