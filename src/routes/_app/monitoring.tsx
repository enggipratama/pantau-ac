import { Filter, LayoutGrid, ListFilter, TableProperties, RotateCcw, SlidersHorizontal, Search, X, AlertTriangle, ShieldCheck, Layers3, Wrench, Eye, ClipboardPenLine, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useIsAdmin, useSnapshot } from "@/lib/role";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Modal, Picker, StatusBadge } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/empty-state";
import { btnSecondary } from "@/lib/button-style";
import { PartCard } from "@/components/part-card";
import { EditEvent } from "@/components/edit-event";

import { ExcelBar } from "@/components/excel-bar";
import { TableFrame } from "@/components/data-table";
import { useLoadMore } from "@/lib/use-load-more";
import { avgChecksByUnit } from "@/lib/part-display";
import { tableClass, tdClass, thClass, trClass } from "@/lib/table-style";
import { formatAvg, formatAvgSource, formatDate, formatDayCount, formatHm } from "@/lib/format";
import { countStatus, daysFrom, relativeDay } from "@/lib/insights";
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
  const { parts, components, events, today } = useSnapshot();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/monitoring" });
  const [query, setQuery] = useState("");
  const [aktifOnly, setAktifOnly] = useState(true);
  const [unitOnly, setUnitOnly] = useState("");
  const [view, setView] = useState<"kartu" | "tabel">("tabel");
  const [sort, setSort] = useState<"jadwal" | "sisa" | "unit">("jadwal");
  const [limit, setLimit] = useState(24);
  const [filtersOpen, setFiltersOpen] = useState(Boolean(search.status || search.komponen || search.section || search.month || search.pasang));
  const sections = useMemo(
    () => [...new Set(parts.map((part) => part.section || part.site || "Tanpa lokasi"))].sort((a, b) => a.localeCompare(b, "id")),
    [parts],
  );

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
    if (unitOnly && part.cn !== unitOnly) return false;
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
  const allUnits = useMemo(() => [...new Set(parts.map((part) => part.cn))].sort((a, b) => a.localeCompare(b, "id")), [parts]);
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
  const shown = view === "kartu" ? ordered.slice(0, limit) : ordered;
  // "Rata-rata HM/hari perlu dicek" is a unit-level note: show it on the first card of each unit only.
  const firstOfUnit = new Set<number>();
  {
    const seen = new Set<string>();
    for (const part of shown) {
      if (seen.has(part.cn)) continue;
      seen.add(part.cn);
      firstOfUnit.add(part.id);
    }
  }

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
    search.komponen ? { key: "komponen" as const, label: `Komponen: ${search.komponen}` } : null,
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
          <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">Daftar komponen</h1>
          <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
            {ordered.length.toLocaleString("id-ID")} komponen ditampilkan
            {search.month ? ` · Jadwal ${monthLabel(search.month)}` : ""}
            {search.pasang ? ` · Dipasang ${monthLabel(search.pasang)}` : ""}
          </p>
        </div>
        <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs text-muted">
          <span className="font-semibold tabular-nums text-ink">{new Set(ordered.map((part) => part.cn)).size.toLocaleString("id-ID")}</span> unit · {today ? formatDate(today) : "Hari ini"}
        </div>
      </header>

      <section aria-label="Ringkasan status komponen" className="min-w-0">
        <div className="grid min-w-0 grid-cols-2 gap-2.5 xl:grid-cols-4" role="group" aria-label="Status cepat">
          {([
            { id: "", title: "Total Komponen", value: scoped.length, icon: Layers3, bg: "bg-card", iconColor: "bg-[#e7f0fa] text-[#165d8a]", change: "Seluruh komponen" },
            { id: "AMAN", title: "Kondisi Baik", value: counts.AMAN, icon: ShieldCheck, bg: "bg-[#f3faf6]", iconColor: "bg-ok-bg text-ok", change: "Status aman" },
            { id: "perawatan", title: "Perlu Perawatan", value: perawatan, icon: AlertTriangle, bg: "bg-[#fff9ed]", iconColor: "bg-amber-bg text-amber", change: "Siapkan komponen" },
            { id: "OVERDUE", title: "Overdue / Critical", value: counts.OVERDUE, icon: Wrench, bg: "bg-[#fff4f2]", iconColor: "bg-danger-bg text-danger", change: "Lewat jadwal" },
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
                  <span className="mt-1 block text-[1.4rem] font-bold leading-none tabular-nums text-ink sm:text-[1.75rem]">{card.value.toLocaleString("id-ID")}</span>
                  <span className="mt-1.5 block text-[10px] leading-tight text-muted sm:text-[11px]">{card.change}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-label="Pencarian dan filter monitoring" className="min-w-0 space-y-2.5">
        <div className="rounded-2xl border border-line bg-card p-3 shadow-sm sm:p-3.5">
          <div className="grid min-w-0 gap-2.5 xl:grid-cols-[minmax(12rem,1.8fr)_minmax(8rem,0.8fr)_minmax(9rem,1fr)_minmax(9rem,1fr)_auto] xl:items-end">
            <label className="relative min-w-0 xl:pb-px">
              <span className="sr-only">Cari nomor unit, komponen, section, atau mekanik</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input className="w-full pl-9" type="search" placeholder="Cari unit, komponen, mekanik..." value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:contents">
              <Picker label="Unit" value={unitOnly} placeholder="Semua unit" options={[{ value: "", label: "Semua unit" }, ...allUnits.map((cn) => ({ value: cn, label: cn }))]} onChange={setUnitOnly} />
              <Picker label="Komponen" value={search.komponen ?? ""} placeholder="Semua komponen" options={[{ value: "", label: "Semua komponen" }, ...components.map((item) => ({ value: item.nama, label: item.nama }))]} onChange={(value) => patch({ komponen: value || undefined })} />
              <Picker label="Status" value={search.status ?? ""} placeholder="Semua status" options={[{value:"",label:"Semua status"},{value:"AMAN",label:"Aman"},{value:"perawatan",label:"Perlu perawatan"},{value:"OVERDUE",label:"Lewat jadwal"},{value:"PREPARE PART",label:"Siapkan part"},{value:"URGENT PREPARE",label:"Segera siapkan"},{value:"aksi",label:"Perlu tindakan"},{value:"hm",label:"HM belum diisi"},{value:"belum",label:"Belum ada jadwal"}]} onChange={(value) => patch({ status: value ? value as MonitoringSearch["status"] : undefined })} />
            </div>
            <div className="flex min-w-0 items-center justify-between gap-2 xl:justify-end xl:pb-px">
              <button type="button" className={`${btnSecondary} min-w-0 flex-1 px-2.5 xl:flex-none`} aria-label="Reset filter monitoring" title="Reset semua filter"
                onClick={() => { patch({ status: undefined, komponen: undefined, section: undefined, month: undefined, pasang: undefined }); setQuery(""); setUnitOnly(""); setSort("jadwal"); setAktifOnly(true); }}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" /><span className="text-xs xl:sr-only">Reset</span>
              </button>
              <button type="button" className={`${btnSecondary} min-w-0 flex-1 gap-1.5 px-2.5 xl:flex-none ${filtersOpen ? "border-steel bg-soft" : ""}`} aria-expanded={filtersOpen} aria-controls="monitoring-filters" onClick={() => setFiltersOpen((v) => !v)}>
                <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="text-xs">Lainnya</span>
                {activeFilters.length > 0 ? <span className="text-[10px]">({activeFilters.length})</span> : null}
              </button>
            </div>
          </div>
          {filtersOpen ? (
            <div id="monitoring-filters" className="mt-3 grid min-w-0 gap-3 border-t border-line pt-3 sm:grid-cols-2 lg:grid-cols-3">
              <Picker label="Section" value={search.section ?? ""} placeholder="Semua section" options={[{ value: "", label: "Semua section" }, ...sections.map((item) => ({ value: item, label: item }))]} onChange={(value) => patch({ section: value || undefined })} />
              <Picker label="Urutkan" value={sort} placeholder="Urut" options={[{ value: "jadwal", label: "Jadwal terdekat" },{ value: "sisa", label: "Sisa HM terkecil" },{ value: "unit", label: "Nomor unit" }]} onChange={(value) => setSort(value as "jadwal" | "sisa" | "unit")} />
              <div className="flex items-end"><button type="button" className={`${btnSecondary} w-full text-xs`} aria-pressed={aktifOnly} onClick={() => setAktifOnly((v) => !v)}>{aktifOnly ? "Hanya terpasang" : "Termasuk diganti"}</button></div>
            </div>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs text-muted">{ordered.length.toLocaleString("id-ID")} hasil · {new Set(ordered.map((p) => p.cn)).size.toLocaleString("id-ID")} unit</p>
          </div>
          <div className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-line bg-soft p-1" role="group" aria-label="Tampilan data">
            <button type="button" onClick={() => setView("kartu")} aria-pressed={view === "kartu"} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold ${view === "kartu" ? "bg-card text-steel shadow-sm" : "text-muted"}`}><LayoutGrid className="h-4 w-4" aria-hidden="true" /> Kartu</button>
            <button type="button" onClick={() => setView("tabel")} aria-pressed={view === "tabel"} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold ${view === "tabel" ? "bg-card text-steel shadow-sm" : "text-muted"}`}><TableProperties className="h-4 w-4" aria-hidden="true" /> Tabel</button>
          </div>
        </div>
      </section>

      <section aria-label="Hasil monitoring komponen" className="min-w-0 space-y-3">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base">
              {view === "kartu" ? <LayoutGrid className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /> : <TableProperties className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" />}
              Hasil monitoring
            </h2>
            <p className="mt-0.5 text-xs text-muted">{ordered.length.toLocaleString("id-ID")} hasil · {view === "kartu" ? "Tampilan kartu" : "Tabel ringkas, detail bisa dibuka"}</p>
          </div>
          <div className="min-w-0 max-w-full">
            <ExcelBar
              quiet
              parts={ordered}
              events={events.filter((event) => shownUnits.has(event.cn))}
              all={{ parts, events }}
              today={today}
            />
          </div>
        </div>
        {view === "kartu" ? (
        ordered.length === 0 ? (
          <EmptyState message="Tidak ada komponen untuk filter ini." />
        ) : (
          <div className="space-y-3">
            <div className="grid min-w-0 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {shown.map((part) => (
                <PartCard key={part.id} part={part} today={today} compact avgCheck={firstOfUnit.has(part.id) ? (avgChecks.get(part.cn) ?? null) : null} />
              ))}
            </div>
            {shown.length < ordered.length ? (
              <button type="button" className={`${btnSecondary} w-full`} onClick={() => setLimit((value) => value + 24)}>
                Tampilkan lagi · {shown.length} dari {ordered.length}
              </button>
            ) : null}
          </div>
        )
      ) : (
        <FullTable key={`${query}|${unitOnly}|${JSON.stringify(search)}|${aktifOnly}|${sort}`} rows={ordered} today={today} />
      )}
      </section>
    </div>
  );
}

const TABLE_DETAILS: { label: string; value: (part: PartRow, today: string) => string }[] = [
  { label: "Model", value: (p) => p.model || "-" },
  { label: "Tipe alat", value: (p) => p.eqType || "-" },
  { label: "Lokasi", value: (p) => p.site || "-" },
  { label: "Kategori", value: (p) => p.kategori || "-" },
  { label: "Section", value: (p) => p.section || "-" },
  { label: "HM terakhir", value: (p) => formatHm(p.hmTerakhir) },
  { label: "Tanggal HM", value: (p) => formatDate(p.tglHm) },
  { label: "Target HM", value: (p) => formatHm(p.spoHm) },
  { label: "Tanggal pasang", value: (p) => formatDate(p.tglGanti) },
  { label: "HM saat pasang", value: (p) => formatHm(p.hmGanti) },
  { label: "Kerusakan", value: (p) => p.problem || "-" },
  { label: "Mekanik", value: (p) => p.mechanicName || "Belum dicatat" },
  { label: "Umur pakai", value: (p) => formatHm(p.aktual) },
  { label: "Perkiraan umur", value: (p) => formatHm(p.estimasi) },
  { label: "HM saat ganti", value: (p) => formatHm(p.hmPlanNext) },
  { label: "Sisa HM", value: (p) => formatHm(p.sisaHm) },
  { label: "HM per hari", value: (p) => formatAvg(p.avg) },
  { label: "Angka dari", value: (p) => formatAvgSource(p.avgSumber) },
  { label: "Sisa hari", value: (p) => formatDayCount(p.sisaHari) },
  { label: "Dihitung sejak", value: (p) => formatDate(p.tglDasar) },
  { label: "Jadwal ganti", value: (p) => formatDate(p.tglPlan) },
  { label: "Waktu tersisa", value: (p, today) => p.tglPlan ? relativeDay(daysFrom(today, p.tglPlan)) : "-" },
  { label: "Hasil cek", value: (p) => p.cek },
  { label: "Masih terpasang", value: (p) => p.aktif ? "Ya" : "Sudah diganti" },
  { label: "Keterangan", value: (p) => p.ket },
  { label: "Umur sampai diganti", value: (p) => formatHm(p.lifetimeRiwayat) },
];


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
        <div className="min-w-0 overflow-x-auto" role="region" aria-label="Tabel monitoring komponen" tabIndex={0}>
          <table className="w-full table-fixed border-separate border-spacing-0 text-left text-xs xl:table-auto">
            <thead>
              <tr>
                <th scope="col" className={`${head} hidden w-10 text-center xl:table-cell`}>No</th>
                <th scope="col" className={`${head} w-[43%] xl:w-auto`}>Unit / Komponen</th>
                <th scope="col" className={`${head} ${desktop}`}>Model / Section</th>
                <th scope="col" className={`${head} ${desktop} text-right`}>HM Terakhir</th>
                <th scope="col" className={`${head} ${desktop} text-right`}>Target HM</th>
                <th scope="col" className={`${head} ${desktop} text-right`}>Sisa HM</th>
                <th scope="col" className={`${head} w-[34%] xl:w-auto`}>Status / Jadwal</th>
                <th scope="col" className={`${head} ${desktop}`}>Jadwal Ganti</th>
                <th scope="col" className={`${head} w-[23%] text-center xl:w-auto`}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((part, index) => (
                <tr key={part.id} className="bg-card even:bg-[#f7f9fb] hover:bg-soft/70">
                  <td className={`${cell} ${desktop} text-center tabular-nums text-muted`}>{start + index}</td>
                  <th scope="row" className={`${cell} min-w-0 text-left font-normal`}>
                    <Link to="/unit/$cn" params={{ cn: part.cn }} className="block break-words font-mono text-[11px] font-bold text-steel hover:underline">{part.cn}</Link>
                    <span className="mt-0.5 block break-words font-semibold leading-snug text-ink">{part.komponen}</span>
                    <span className="mt-0.5 block break-words text-[10px] leading-snug text-muted xl:hidden">{part.section || part.site || "-"}</span>
                  </th>
                  <td className={`${cell} ${desktop} text-ink`}>
                    <span className="block max-w-48 break-words font-medium">{part.eqType || part.kategori || "-"}</span>
                    <span className="block max-w-48 break-words text-[11px] text-muted">{part.model || part.section || "-"}</span>
                  </td>
                  <td className={`${cell} ${desktop} whitespace-nowrap text-right font-medium tabular-nums`}>{formatHm(part.hmTerakhir)}</td>
                  <td className={`${cell} ${desktop} whitespace-nowrap text-right tabular-nums`}>{formatHm(part.spoHm)}</td>
                  <td className={`${cell} ${desktop} whitespace-nowrap text-right font-semibold tabular-nums ${part.sisaHm != null && part.sisaHm < 0 ? "text-danger" : part.sisaHm != null && part.sisaHm < 1000 ? "text-amber" : "text-ok"}`}>{part.sisaHm == null ? "-" : formatHm(part.sisaHm)}</td>
                  <td className={`${cell} min-w-0`}>
                    {part.aktif ? <StatusBadge status={part.status} /> : <span className="text-[11px] text-muted">Sudah diganti</span>}
                    <span className="mt-1 block text-[10px] tabular-nums text-muted xl:hidden">{formatDate(part.tglPlan)}</span>
                  </td>
                  <td className={`${cell} ${desktop} whitespace-nowrap text-xs tabular-nums`}>{formatDate(part.tglPlan)}</td>
                  <td className={`${cell} text-center`}>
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
                  </td>
                </tr>
              ))}
              {!visible.length ? <tr><td colSpan={9} className="px-3 py-8 text-center text-sm text-muted">Tidak ada komponen untuk filter ini.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-3 sm:px-4">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {rows.length.toLocaleString("id-ID")} komponen</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <span className="hidden sm:inline">Baris</span>
              <select aria-label="Baris per halaman" value={perPage} onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}
                className="h-9 rounded-lg border border-line bg-card px-2 text-xs text-ink"
              >
                <option value={8}>8</option><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option>
              </select>
            </label>
            <button type="button" aria-label="Halaman sebelumnya" disabled={currentPage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-steel disabled:opacity-40"
            ><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
            <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-ink">{currentPage} / {pageCount}</span>
            <button type="button" aria-label="Halaman berikutnya" disabled={currentPage === pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-steel disabled:opacity-40"
            ><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </div>
      </div>
      <Modal open={selected !== null} size="lg" title={selected ? `${selected.cn} · ${selected.komponen}` : "Detail komponen"}
        description={selected ? [selected.problem, selected.section || selected.site].filter(Boolean).join(" · ") || undefined : undefined}
        onClose={() => setSelected(null)}
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {selected.aktif ? <StatusBadge status={selected.status} /> : <span className="text-xs text-muted">Sudah diganti</span>}
              <Link to="/unit/$cn" params={{ cn: selected.cn }} className="text-xs font-semibold text-steel hover:underline">Buka halaman unit</Link>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              {TABLE_DETAILS.map((field) => (
                <div key={field.label} className="min-w-0 border-b border-line/70 pb-2">
                  <dt className="text-[11px] font-medium text-muted">{field.label}</dt>
                  <dd className="mt-0.5 break-words text-xs font-semibold tabular-nums text-ink">{field.value(selected, today)}</dd>
                </div>
              ))}
            </dl>
            {isAdmin ? <button type="button" className={btnSecondary} onClick={() => { setEditing(selected); setSelected(null); }}>
              <ClipboardPenLine className="h-4 w-4" aria-hidden="true" /> Ubah catatan
            </button> : null}
          </div>
        ) : null}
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
