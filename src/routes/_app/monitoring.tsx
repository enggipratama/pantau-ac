import { PageControls } from "@/components/ui/page-controls";
import { BentoGrid } from "@/components/ui/bento-grid";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Filter, LayoutGrid, ListFilter, TableProperties, RotateCcw, SlidersHorizontal, Search, X, AlertTriangle, ShieldCheck, Layers3, Wrench, Eye, ClipboardPenLine, ChevronLeft, ChevronRight, CalendarCog } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useIsAdmin, useSnapshot, useSiteKode, adminErrorMessage } from "@/lib/role";
import { savePlanThresholds } from "@/lib/plan-settings-api";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Modal, Picker, StatusBadge } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/empty-state";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { PartCard, PartDetailContent } from "@/components/part-card";
import { EditEvent } from "@/components/edit-event";

import { ExcelBar } from "@/components/excel-bar";
import { TableFrame } from "@/components/data-table";
import { useLoadMore } from "@/lib/use-load-more";
import { avgChecksByUnit } from "@/lib/part-display";
import { tableClass, tdClass, thClass, trClass } from "@/lib/table-style";
import { formatDate, formatHm } from "@/lib/format";
import { countStatus } from "@/lib/insights";
import { monthKey, monthLabel, type PartRow, type StatusName } from "@/lib/engine";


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
  const aksi = counts.OVERDUE + counts["URGENT PREPARE"];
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
      aksi: "Perlu tindakan",
      perawatan: "Perlu perawatan",
      hm: "HM belum diisi",
      belum: "Belum ada jadwal",
      OVERDUE: "Lewat jadwal",
      "URGENT PREPARE": "Segera siapkan",
      "PREPARE PART": "Siapkan part",
      AMAN: "Aman",
    } satisfies Record<NonNullable<MonitoringSearch["status"]>, string>)[search.status] } : null,
    search.komponen ? { key: "komponen" as const, label: `Part: ${search.komponen}` } : null,
    search.section ? { key: "section" as const, label: `Section: ${search.section}` } : null,
    search.month ? { key: "month" as const, label: `Jadwal: ${monthLabel(search.month)}` } : null,
    search.pasang ? { key: "pasang" as const, label: `Dipasang: ${monthLabel(search.pasang)}` } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-steel">
            <ListFilter className="h-3.5 w-3.5" aria-hidden="true" /> Asset monitoring
          </div>
          <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">Daftar Part</h1>
          <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
            {ordered.length.toLocaleString("id-ID")} part ditampilkan
            {search.month ? ` · Jadwal ${monthLabel(search.month)}` : ""}
            {search.pasang ? ` · Dipasang ${monthLabel(search.pasang)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-line bg-card px-3 py-2 text-xs text-muted">Siapkan {thresholds.prepareMonths} bln · Segera {thresholds.urgentMonths} bln</span>
          {isAdmin ? <button type="button" className={`${btnSecondary} gap-1.5 px-3 text-xs`} onClick={() => { setPrepareMonths(String(thresholds.prepareMonths)); setUrgentMonths(String(thresholds.urgentMonths)); setPlanError(null); setPlanOpen(true); }}><CalendarCog className="h-4 w-4" /> Atur plan</button> : null}
        <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs text-muted">
          <span className="font-semibold tabular-nums text-ink">{new Set(ordered.map((part) => part.cn)).size.toLocaleString("id-ID")}</span> unit · {today ? formatDate(today) : "Hari ini"}
        </div>
        </div>
      </header>

      <Modal open={planOpen} size="md" title="Pengaturan plan monitoring" description="Hanya berlaku untuk site aktif. Tidak mengubah HM atau tanggal pergantian." onClose={() => { if (!planBusy) setPlanOpen(false); }}>
        <form className="space-y-4" onSubmit={(event) => { void savePlan(event); }}>
          <Picker label="Mulai siapkan part" value={prepareMonths} options={[1,2,3,4,5,6,9,12].map(n => ({value:String(n),label:`${n} bulan`}))} onChange={v=>{setPrepareMonths(v); if(Number(urgentMonths)>Number(v))setUrgentMonths(v);}} />
          <Picker label="Segera siapkan" value={urgentMonths} options={Array.from({length:Number(prepareMonths)+1},(_,n)=>({value:String(n),label:n===0?"0 bulan (saat jatuh tempo)":`${n} bulan`}))} onChange={setUrgentMonths} />
          <p className="text-xs text-muted">Overdue tetap dihitung ketika tanggal estimasi pergantian sudah terlewati. Perubahan status berlaku untuk semua part di site ini.</p>
          {planError ? <p role="alert" className="text-xs text-danger">{planError}</p> : null}
          <div className="flex gap-2 border-t border-line pt-3"><button type="button" disabled={planBusy} className={`${btnSecondary} flex-1`} onClick={()=>setPlanOpen(false)}>Batal</button><button type="submit" disabled={planBusy} className={`${btnPrimary} flex-1`}>{planBusy?"Menyimpan…":"Simpan plan"}</button></div>
        </form>
      </Modal>

      <section aria-label="Ringkasan status part" className="min-w-0">
        <BentoGrid className="grid-cols-2 gap-2.5 xl:gap-3" role="group" aria-label="Status cepat">
          {([
            { id: "", title: "Total Part", value: scoped.length, icon: Layers3, bg: "bg-card", iconColor: "bg-[#e7f0fa] text-[#165d8a]", change: "Seluruh part" },
            { id: "AMAN", title: "Aman", value: counts.AMAN, icon: ShieldCheck, bg: "bg-card", iconColor: "bg-ok-bg text-ok", change: "Status aman" },
            { id: "perawatan", title: "Perlu disiapkan", value: perawatan, icon: AlertTriangle, bg: "bg-card", iconColor: "bg-amber-bg text-amber", change: "Siapkan part sebelum jadwal" },
            { id: "OVERDUE", title: "Lewat jadwal", value: counts.OVERDUE, icon: Wrench, bg: "bg-card", iconColor: "bg-danger-bg text-danger", change: "Lewat jadwal" },
          ] as const).map((card) => {
            const Icon = card.icon;
            const active = (search.status ?? "") === card.id;
            return (
              <button key={card.title} type="button" aria-pressed={active}
                onClick={() => patch({ status: active ? undefined : card.id || undefined })}
                className={`relative flex min-h-[6.5rem] min-w-0 items-center gap-2.5 overflow-hidden rounded-2xl border p-3 text-left shadow-sm transition-colors sm:min-h-[7.25rem] sm:gap-3 sm:p-4 ${card.bg} ${active ? "border-steel ring-1 ring-steel/40" : "border-line hover:border-steel/50"}`}
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12 ${card.iconColor}`}><Icon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-semibold leading-tight text-ink sm:text-xs">{card.title}</span>
                  <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5"><strong className="text-[1.4rem] font-bold leading-none tabular-nums text-ink sm:text-[1.75rem]">{card.value.toLocaleString("id-ID")}</strong><span className="text-[11px] font-medium text-muted">part</span></span>
                  <span className="mt-1.5 block text-[10px] leading-tight text-muted sm:text-[11px]">{card.change}</span>
                </span>
              </button>
            );
          })}
        </BentoGrid>
      </section>

      <section aria-label="Pencarian dan filter monitoring" className="min-w-0 space-y-2.5">
        <div className="rounded-2xl border border-line bg-card p-2.5 shadow-sm sm:p-3.5">
          <div className="flex min-w-0 flex-wrap items-end gap-2 sm:flex-nowrap">
            <label className="relative min-w-0 flex-[1_1_100%] sm:flex-[1_1_20rem]">
              <span className="sr-only">Cari unit, part, section, atau mekanik</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input className="w-full pl-9" type="search" placeholder="Cari unit, part, mekanik..." value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <div className="min-w-0 flex-[1_1_10rem] sm:max-w-60">
              <Picker label="Status" value={search.status ?? ""} placeholder="Semua status" options={[{value:"",label:"Semua status"},{value:"AMAN",label:"Aman"},{value:"perawatan",label:"Perlu perawatan"},{value:"OVERDUE",label:"Lewat jadwal"},{value:"PREPARE PART",label:"Siapkan part"},{value:"URGENT PREPARE",label:"Segera siapkan"},{value:"aksi",label:"Perlu tindakan"},{value:"hm",label:"HM belum diisi"},{value:"belum",label:"Belum ada jadwal"}]} onChange={(value) => patch({ status: value ? value as MonitoringSearch["status"] : undefined })} />
            </div>
            <div className="flex shrink-0 items-center gap-2 pb-px">
              <button type="button" className={`${btnSecondary} min-w-0 px-2.5`} aria-label="Reset filter monitoring" title="Reset semua filter"
                onClick={() => { patch({ status: undefined, komponen: undefined, section: undefined, month: undefined, pasang: undefined }); setQuery(""); setSort("jadwal"); setAktifOnly(true); }}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" className={`${btnSecondary} min-w-0 gap-1.5 px-2.5 ${filtersOpen ? "border-steel bg-soft" : ""}`} aria-haspopup="dialog" onClick={openAdvancedFilters}>
                <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="text-xs">Filter lainnya</span>
                {activeFilters.filter((item) => item.key !== "status").length > 0 ? <span className="text-[10px]">({activeFilters.filter((item) => item.key !== "status").length})</span> : null}
              </button>
            </div>
          </div>

        </div>
        <div className="flex min-w-0 items-center justify-end">
          <div className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-line bg-soft p-1" role="group" aria-label="Tampilan data">
            <button type="button" onClick={() => setView("kartu")} aria-pressed={view === "kartu"} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold ${view === "kartu" ? "bg-card text-steel shadow-sm" : "text-muted"}`}><LayoutGrid className="h-4 w-4" aria-hidden="true" /> Kartu</button>
            <button type="button" onClick={() => setView("tabel")} aria-pressed={view === "tabel"} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold ${view === "tabel" ? "bg-card text-steel shadow-sm" : "text-muted"}`}><TableProperties className="h-4 w-4" aria-hidden="true" /> Tabel</button>
          </div>
        </div>
      </section>

      <Modal open={filtersOpen} size="md" title="Filter lanjutan" description="Sesuaikan hasil monitoring sesuai kebutuhan." onClose={() => setFiltersOpen(false)}>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); applyAdvancedFilters(); }}>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <Picker label="Part" value={draft.komponen} placeholder="Semua part" options={[{ value: "", label: "Semua part" }, ...components.map((item) => ({ value: item.nama, label: item.nama }))]} onChange={(value) => setDraft((prev) => ({ ...prev, komponen: value }))} />
            <Picker label="Section" value={draft.section} placeholder="Semua section" options={[{ value: "", label: "Semua section" }, ...sections.map((item) => ({ value: item, label: item }))]} onChange={(value) => setDraft((prev) => ({ ...prev, section: value }))} />
            <div className="sm:col-span-2">
              <Picker label="Urutkan" value={draft.sort} placeholder="Jadwal terdekat" options={[{ value: "jadwal", label: "Jadwal terdekat" }, { value: "sisa", label: "Sisa HM terkecil" }, { value: "unit", label: "Nomor unit" }]} onChange={(value) => setDraft((prev) => ({ ...prev, sort: value as "jadwal" | "sisa" | "unit" }))} />
            </div>
          </div>
          <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-soft/50 px-3.5 py-3">
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">Hanya terpasang</span>
              <span className="block text-xs text-muted">Sembunyikan part yang sudah diganti</span>
            </span>
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-steel" checked={draft.aktifOnly} onChange={(event) => setDraft((prev) => ({ ...prev, aktifOnly: event.target.checked }))} />
          </label>
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <button type="button" className={`${btnSecondary} min-w-0 flex-1 px-3 text-sm`} onClick={() => setDraft({ komponen: "", section: "", sort: "jadwal", aktifOnly: true })}>Reset</button>
            <button type="submit" className={`${btnPrimary} min-w-0 flex-[2] px-3 text-sm`}>Terapkan filter</button>
          </div>
        </form>
      </Modal>

      <section aria-label="Hasil monitoring part" className="min-w-0 space-y-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base">
              {view === "kartu" ? <LayoutGrid className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /> : <TableProperties className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" />}
              Hasil monitoring
            </h2>
            <p className="mt-0.5 text-xs text-muted">{view === "kartu" ? "Tampilan kartu" : "Tabel ringkas, detail bisa dibuka"}</p>
          </div>
          <div className="w-full min-w-0 sm:w-auto sm:max-w-[65%]">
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
        {view === "kartu" ? (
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
  const [perPage, setPerPage] = useState(12);
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const visible = rows.slice((currentPage - 1) * perPage, currentPage * perPage);
  const start = rows.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, rows.length);
  const seen = new Set<string>();

  if (!rows.length) return <EmptyState message="Tidak ada part yang sesuai filter." />;

  return (
    <div className="min-w-0 space-y-3">
      <div className="grid min-w-0 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {visible.map((part) => {
          const firstOfUnit = !seen.has(part.cn);
          seen.add(part.cn);
          return (
            <PartCard key={part.id} part={part} today={today} compact avgCheck={firstOfUnit ? (avgChecks.get(part.cn) ?? null) : null} />
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-3 py-3 shadow-sm sm:px-4">
        <p className="text-xs tabular-nums text-muted" aria-live="polite">
          {start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {rows.length.toLocaleString("id-ID")} part
        </p>
        <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} sizes={[8, 12, 24, 48]} noun="Kartu" />
      </div>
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
  const head = "whitespace-normal border-b border-line bg-soft/70 px-2.5 py-3 text-left text-[11px] font-semibold text-ink";
  const cell = "border-b border-line px-2.5 py-2.5 align-middle text-xs";
  const desktop = "hidden xl:table-cell";

  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
        <div className="divide-y divide-line xl:hidden" aria-label="Daftar monitoring part">
          {visible.map((part) => (
            <div key={part.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 px-3 py-3 even:bg-soft/30">
              <div className="min-w-0">
                <Link to="/unit/$cn" params={{ cn: part.cn }} className="font-mono text-xs font-bold text-steel hover:underline">{part.cn}</Link>
                <div className="mt-0.5 break-words text-sm font-semibold leading-snug text-ink">{part.komponen}</div>
                <div className="mt-0.5 text-[11px] text-muted">{part.section || part.site || "-"}</div>
              </div>
              <div className="flex items-start gap-1">
                <button type="button" aria-label={`Lihat detail ${part.cn} ${part.komponen}`} onClick={() => setSelected(part)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-steel"><Eye className="h-4 w-4" /></button>
                {isAdmin ? <button type="button" aria-label={`Ubah catatan ${part.cn} ${part.komponen}`} onClick={() => setEditing(part)} disabled={!snapshot.events.some((event) => event.id === part.id)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-steel disabled:opacity-40"><ClipboardPenLine className="h-4 w-4" /></button> : null}
              </div>
              <div className="col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                {part.aktif ? <StatusBadge status={part.status} /> : <span className="text-xs text-muted">Sudah diganti</span>}
                <span className="text-[11px] tabular-nums text-muted">Jadwal: {formatDate(part.tglPlan)}</span>
              </div>
            </div>
          ))}
          {!visible.length ? <p className="px-3 py-8 text-center text-sm text-muted">Tidak ada part yang sesuai filter.</p> : null}
        </div>
        <div className="hidden min-w-0 overflow-x-auto xl:block" role="region" aria-label="Tabel monitoring part" tabIndex={0}>
          <Table className="w-full table-fixed border-separate border-spacing-0 text-left text-xs xl:table-auto">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className={`${head} hidden w-10 text-center xl:table-cell`}>No</TableHead>
                <TableHead scope="col" className={`${head} w-[43%] xl:w-auto`}>Unit / Part</TableHead>
                <TableHead scope="col" className={`${head} ${desktop}`}>Model / Section</TableHead>
                <TableHead scope="col" className={`${head} ${desktop} text-right`}>HM Terakhir</TableHead>
                <TableHead scope="col" className={`${head} ${desktop} text-right`}>Target HM</TableHead>
                <TableHead scope="col" className={`${head} ${desktop} text-right`}>Sisa HM</TableHead>
                <TableHead scope="col" className={`${head} w-[34%] xl:w-auto`}>Status / Jadwal</TableHead>
                <TableHead scope="col" className={`${head} ${desktop}`}>Jadwal Ganti</TableHead>
                <TableHead scope="col" className={`${head} w-[23%] text-center xl:w-auto`}>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((part, index) => (
                <TableRow key={part.id} className="bg-card even:bg-[#f7f9fb] hover:bg-soft/70">
                  <TableCell className={`${cell} ${desktop} text-center tabular-nums text-muted`}>{start + index}</TableCell>
                  <TableHead scope="row" className={`${cell} min-w-0 text-left font-normal`}>
                    <Link to="/unit/$cn" params={{ cn: part.cn }} className="block break-words font-mono text-[11px] font-bold text-steel hover:underline">{part.cn}</Link>
                    <span className="mt-0.5 block break-words font-semibold leading-snug text-ink">{part.komponen}</span>
                    <span className="mt-0.5 block break-words text-[10px] leading-snug text-muted xl:hidden">{part.section || part.site || "-"}</span>
                  </TableHead>
                  <TableCell className={`${cell} ${desktop} text-ink`}>
                    <span className="block max-w-48 break-words font-medium">{part.eqType || part.kategori || "-"}</span>
                    <span className="block max-w-48 break-words text-[11px] text-muted">{part.model || part.section || "-"}</span>
                  </TableCell>
                  <TableCell className={`${cell} ${desktop} whitespace-nowrap text-right font-medium tabular-nums`}>{formatHm(part.hmTerakhir)}</TableCell>
                  <TableCell className={`${cell} ${desktop} whitespace-nowrap text-right tabular-nums`}>{formatHm(part.spoHm)}</TableCell>
                  <TableCell className={`${cell} ${desktop} whitespace-nowrap text-right font-semibold tabular-nums ${part.sisaHm != null && part.sisaHm < 0 ? "text-danger" : part.sisaHm != null && part.sisaHm < 1000 ? "text-amber" : "text-ok"}`}>{part.sisaHm == null ? "-" : formatHm(part.sisaHm)}</TableCell>
                  <TableCell className={`${cell} min-w-0`}>
                    {part.aktif ? <StatusBadge status={part.status} /> : <span className="text-[11px] text-muted">Sudah diganti</span>}
                    <span className="mt-1 block text-[10px] tabular-nums text-muted xl:hidden">{formatDate(part.tglPlan)}</span>
                  </TableCell>
                  <TableCell className={`${cell} ${desktop} whitespace-nowrap text-xs tabular-nums`}>{formatDate(part.tglPlan)}</TableCell>
                  <TableCell className={`${cell} text-center`}>
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      <button type="button" aria-label={`Lihat detail ${part.cn} ${part.komponen}`} title="Lihat detail"
                        onClick={() => setSelected(part)}
                        className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-line bg-card px-2 text-[11px] font-semibold text-steel hover:bg-soft"
                      ><Eye className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="hidden 2xl:inline">Lihat</span></button>
                      {isAdmin ? <button type="button" aria-label={`Ubah catatan ${part.cn} ${part.komponen}`} title="Ubah catatan" onClick={() => setEditing(part)}
                        disabled={!snapshot.events.some((event) => event.id === part.id)}
                        className="inline-flex min-h-9 items-center justify-center rounded-lg border border-line bg-card px-2 text-steel hover:bg-soft disabled:opacity-40"
                      ><ClipboardPenLine className="h-4 w-4" aria-hidden="true" /></button> : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!visible.length ? <TableRow><TableCell colSpan={9} className="px-3 py-8 text-center text-sm text-muted">Tidak ada part yang sesuai filter.</TableCell></TableRow> : null}
            </TableBody>
          </Table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-3 sm:px-4">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {rows.length.toLocaleString("id-ID")} part</p>
          <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
        </div>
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
