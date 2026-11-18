import { Filter, LayoutGrid, ListFilter, TableProperties, RotateCcw, SlidersHorizontal, Search, ChevronDown, X, AlertTriangle, Clock3, ShieldCheck, Layers3, Wrench } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { useSnapshot } from "@/lib/role";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Picker, StatusBadge } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/empty-state";
import { btnSecondary } from "@/lib/button-style";
import { PartCard } from "@/components/part-card";
import { CardGrid } from "@/components/viz";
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
            <CardGrid gap="gap-3" cols="md:grid-cols-2">
              {shown.map((part) => (
                <PartCard key={part.id} part={part} today={today} avgCheck={firstOfUnit.has(part.id) ? (avgChecks.get(part.cn) ?? null) : null} />
              ))}
            </CardGrid>
            {shown.length < ordered.length ? (
              <button type="button" className={`${btnSecondary} w-full`} onClick={() => setLimit((value) => value + 24)}>
                Tampilkan lagi · {shown.length} dari {ordered.length}
              </button>
            ) : null}
          </div>
        )
      ) : (
        <FullTable rows={ordered} today={today} resetKey={`${query}|${unitOnly}|${JSON.stringify(search)}|${aktifOnly}|${sort}`} />
      )}
      </section>
    </div>
  );
}

/** Compact comparison view: key facts first, all original columns one click away.
 * No minimum table width or horizontal scrolling on phones or desktop.
 */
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

function FullTable({ rows, today, resetKey }: { rows: PartRow[]; today: string; resetKey: string }) {
  const page = useLoadMore(rows, 60, resetKey);
  const [expanded, setExpanded] = useState<number[]>([]);
  return (
    <TableFrame label="Tabel ringkas komponen" total={page.total} shown={page.shown} noun="komponen" onMore={page.more} step={page.step} maxHeight="">
      <table className={`${tableClass} w-full table-fixed text-xs sm:text-sm`}>
        <thead>
          <tr>
            <th scope="col" className={`${thClass} w-[45%] whitespace-normal px-2 sm:w-[38%]`}>Unit · Komponen</th>
            <th scope="col" className={`${thClass} w-[34%] whitespace-normal px-1.5 sm:w-[39%]`}>Status · Jadwal</th>
            <th scope="col" className={`${thClass} w-[21%] whitespace-normal px-1.5 text-center sm:w-[23%]`}>Detail</th>
          </tr>
        </thead>
        <tbody>
          {page.visible.map((part) => {
            const open = expanded.includes(part.id);
            return (
              <Fragment key={part.id}>
                <tr className={trClass}>
                  <th scope="row" className={`${tdClass} min-w-0 break-words px-2 text-left font-normal`}>
                    <Link to="/unit/$cn" params={{ cn: part.cn }} className="font-mono text-xs font-semibold text-steel hover:underline">{part.cn}</Link>
                    <span className="mt-0.5 block break-words font-semibold text-ink">{part.komponen}</span>
                    <span className="mt-0.5 block break-words text-[11px] text-muted">{part.section || part.site || "-"}</span>
                  </th>
                  <td className={`${tdClass} min-w-0 break-words px-1.5`}>
                    <span className="block">{part.aktif ? <StatusBadge status={part.status} /> : <span className="text-xs text-muted">Sudah diganti</span>}</span>
                    <span className="mt-1 block text-xs tabular-nums text-muted">{formatDate(part.tglPlan)}</span>
                    <span className="mt-0.5 block text-xs tabular-nums text-ink">HM {formatHm(part.hmTerakhir)}</span>
                  </td>
                  <td className={`${tdClass} px-1.5 text-center`}>
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={`part-details-${part.id}`}
                      onClick={() => setExpanded((prev) => open ? prev.filter((id) => id !== part.id) : [...prev, part.id])}
                      className="inline-flex min-h-10 w-full items-center justify-center gap-1 rounded-lg border border-line bg-card px-1 text-xs font-semibold text-steel hover:bg-soft"
                    >
                      {open ? "Tutup" : "Lihat"} <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
                {open ? (
                  <tr id={`part-details-${part.id}`} className="bg-soft/60">
                    <td colSpan={3} className="border-b border-line p-2.5 sm:p-4">
                      <dl className="grid min-w-0 grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
                        {TABLE_DETAILS.map((field) => (
                          <div key={field.label} className="min-w-0">
                            <dt className="text-[11px] font-medium text-muted">{field.label}</dt>
                            <dd className="mt-0.5 break-words text-xs font-semibold tabular-nums text-ink">{field.value(part, today)}</dd>
                          </div>
                        ))}
                      </dl>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
          {!rows.length ? <tr><td colSpan={3} className="px-3 py-6 text-sm text-muted">Tidak ada baris untuk filter ini.</td></tr> : null}
        </tbody>
      </table>
    </TableFrame>
  );
}
