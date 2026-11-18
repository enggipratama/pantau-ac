import { Filter, LayoutGrid, ListFilter, TableProperties, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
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
import { tableClass, tdClass, tdFirstClass, tdNumClass, thClass, thFirstClass, trClass } from "@/lib/table-style";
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
  status?: "aksi" | "hm" | "belum" | StatusName;
  section?: string;
  komponen?: string;
  month?: string;
  pasang?: string;
};

function validateSearch(search: Record<string, unknown>): MonitoringSearch {
  const out: MonitoringSearch = {};
  const status = search.status;
  if (status === "aksi" || status === "hm" || status === "belum" || status === "AMAN" || status === "PREPARE PART" || status === "URGENT PREPARE" || status === "OVERDUE") {
    out.status = status;
  }
  if (typeof search.section === "string" && search.section.trim() && search.section.length < 80) out.section = search.section;
  if (typeof search.komponen === "string" && search.komponen.trim() && search.komponen.length < 120) out.komponen = search.komponen;
  if (typeof search.month === "string" && /^\d{4}-\d{2}$/.test(search.month)) out.month = search.month;
  if (typeof search.pasang === "string" && /^\d{4}-\d{2}$/.test(search.pasang)) out.pasang = search.pasang;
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
  const [view, setView] = useState<"kartu" | "tabel">("kartu");
  const [sort, setSort] = useState<"jadwal" | "sisa" | "unit">("jadwal");
  const [limit, setLimit] = useState(24);
  const [filtersOpen, setFiltersOpen] = useState(Boolean(search.komponen || search.section || search.month || search.pasang));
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
    if (!search.pasang && aktifOnly && !part.aktif) return false;
    if (search.komponen && part.komponen !== search.komponen) return false;
    if (search.section && (part.section || part.site || "Tanpa lokasi") !== search.section) return false;
    if (search.month && (!part.tglPlan || monthKey(part.tglPlan) !== search.month)) return false;
    if (search.pasang && monthKey(part.tglGanti) !== search.pasang) return false;
    if (query.trim()) {
      const hay = `${part.cn} ${part.komponen} ${part.section} ${part.site}`.toLowerCase();
      if (!hay.includes(query.trim().toLowerCase())) return false;
    }
    return true;
  });
  const counts = countStatus(scoped);
  const aksi = counts.OVERDUE + counts["URGENT PREPARE"];
  const rows = scoped.filter((part) => {
    if (!search.status) return true;
    if (search.status === "aksi") return part.status === "URGENT PREPARE" || part.status === "OVERDUE";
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

  const chips: { id: MonitoringSearch["status"]; label: string; n: number }[] = [
    { id: "aksi", label: "Perlu tindakan", n: aksi },
    { id: "OVERDUE", label: "Lewat jadwal", n: counts.OVERDUE },
    { id: "URGENT PREPARE", label: "Segera siapkan", n: counts["URGENT PREPARE"] },
    { id: "PREPARE PART", label: "Siapkan part", n: counts["PREPARE PART"] },
    { id: "AMAN", label: "Aman", n: counts.AMAN },
    { id: "hm", label: "HM belum diisi", n: scoped.filter((part) => part.hmGanti == null).length },
    { id: "belum", label: "Belum ada jadwal", n: scoped.filter((part) => part.hmGanti != null && !part.tglPlan).length },
  ];
  const shownUnits = new Set(ordered.map((part) => part.cn));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-steel"><ListFilter className="h-4 w-4" /> Asset monitoring</div>
          <h1 className="text-2xl font-semibold">Daftar komponen</h1>
          <p className="mt-1 text-sm text-muted">
            {ordered.length.toLocaleString("id-ID")} komponen
            {search.month ? `, jadwal ${monthLabel(search.month)}` : ""}
            {search.pasang ? `, dipasang ${monthLabel(search.pasang)}` : ""}.
          </p>
        </div>
      </div>

      <div className="flex snap-x gap-2 overflow-x-auto pb-2 sm:grid sm:grid-cols-3 sm:overflow-visible lg:grid-cols-4" aria-label="Ringkasan dan filter status">
        {chips.map((chip) => {
          const active = search.status === chip.id;
          return (
            <button
              key={chip.label}
              type="button"
              onClick={() => patch({ status: active ? undefined : chip.id })}
              className={`min-h-[4.6rem] min-w-[8.5rem] shrink-0 snap-start rounded-2xl border px-3 py-2 text-left shadow-sm transition-all hover:shadow-md sm:min-h-[5rem] sm:min-w-0 sm:px-4 sm:py-3 ${active ? "border-steel bg-steel text-steel-ink" : "border-line bg-card hover:border-steel/40"}`}
            >
              <span className={`block text-xs ${active ? "text-steel-ink/75" : "text-muted"}`}>{chip.label}</span>
              <span className="mt-1 block text-xl font-bold tracking-tight tabular-nums sm:text-2xl">{chip.n}</span>
            </button>
          );
        })}
      </div>

      <div className="relative z-10 rounded-2xl border border-line bg-card px-3 py-3 shadow-sm sm:px-4">
        <div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="min-w-0 flex-1 basis-full sm:basis-56"
            type="search"
            aria-label="Cari nomor unit, komponen, atau section"
            placeholder="Cari nomor unit, komponen, atau section"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="button" className={`${btnSecondary} ${filtersOpen ? "bg-[#d3e3e7] text-ink" : ""}`} aria-expanded={filtersOpen} onClick={() => setFiltersOpen((value) => !value)}>
            <Filter className="h-4 w-4" aria-hidden="true" />
            {filtersOpen ? "Tutup filter" : "Filter & tampilan"}
          </button>
          <span className="text-xs text-muted" aria-live="polite">
            {ordered.length.toLocaleString("id-ID")} baris
          </span>
        </div>
        </div>
      </div>

      {filtersOpen ? (
        <div className="rounded-2xl border border-line bg-card p-3 shadow-sm sm:p-4">
          <div className="mb-3 flex items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm font-semibold text-ink"><SlidersHorizontal className="h-4 w-4 text-steel" /> Filter lanjutan</p><button type="button" className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-steel hover:bg-soft" onClick={() => { patch({ status: undefined, komponen: undefined, section: undefined, month: undefined, pasang: undefined }); setQuery(""); setSort("jadwal"); setAktifOnly(true); }}><RotateCcw className="h-3.5 w-3.5" /> Reset</button></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Picker
              label="Komponen"
              value={search.komponen ?? ""}
              placeholder="Semua komponen"
              options={[{ value: "", label: "Semua komponen" }, ...components.map((item) => ({ value: item.nama, label: item.nama }))]}
              onChange={(value) => patch({ komponen: value || undefined })}
            />
            <Picker
              label="Section"
              value={search.section ?? ""}
              placeholder="Semua section"
              options={[{ value: "", label: "Semua section" }, ...sections.map((item) => ({ value: item, label: item }))]}
              onChange={(value) => patch({ section: value || undefined })}
            />
            <Picker
              label="Urutan"
              value={sort}
              placeholder="Urut"
              options={[
                { value: "jadwal", label: "Urut jadwal terdekat" },
                { value: "sisa", label: "Urut sisa HM terkecil" },
                { value: "unit", label: "Urut nomor unit" },
              ]}
              onChange={(value) => setSort(value as "jadwal" | "sisa" | "unit")}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <button type="button" className={btnSecondary} aria-pressed={view === "kartu"} onClick={() => setView("kartu")}>
              <LayoutGrid className="h-4 w-4" aria-hidden="true" /> Kartu
            </button>
            <button type="button" className={`${btnSecondary} hidden md:inline-flex`} aria-pressed={view === "tabel"} onClick={() => setView("tabel")}>
              <TableProperties className="h-4 w-4" aria-hidden="true" /> Tabel lengkap
            </button>
            <button type="button" className={btnSecondary} aria-pressed={aktifOnly} onClick={() => setAktifOnly((value) => !value)}>
              {aktifOnly ? "Hanya yang terpasang" : "Termasuk yang sudah diganti"}
            </button>
          </div>
        </div>
      ) : null}

      {(search.month || search.pasang) && (
        <div className="flex flex-wrap gap-2">
          {search.month ? (
            <button type="button" className={btnSecondary} onClick={() => patch({ month: undefined })}>
              Jadwal {monthLabel(search.month)} · hapus filter
            </button>
          ) : null}
          {search.pasang ? (
            <button type="button" className={btnSecondary} onClick={() => patch({ pasang: undefined })}>
              Dipasang {monthLabel(search.pasang)} · hapus filter
            </button>
          ) : null}
        </div>
      )}

      <ExcelBar
        quiet
        parts={ordered}
        events={events.filter((event) => shownUnits.has(event.cn))}
        all={{ parts, events }}
        today={today}
      />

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
        <FullTable rows={ordered} today={today} resetKey={`${query}|${JSON.stringify(search)}|${aktifOnly}|${sort}`} />
      )}
    </div>
  );
}

const GROUPS: [string, number][] = [
  ["Unit dan komponen", 1],
  ["Unit", 5],
  ["Catatan HM", 2],
  ["Komponen yang dipasang", 4],
  ["Jadwal ganti", 10],
  ["Hasil cek", 1],
  ["Kondisi", 3],
];

const HEADS = [
  "Model",
  "Tipe alat",
  "Lokasi",
  "Kategori",
  "Section",
  "HM terakhir",
  "Tanggal HM",
  "Target HM",
  "Tanggal pasang",
  "HM saat pasang",
  "Kerusakan",
  "Umur pakai",
  "Perkiraan umur",
  "HM saat ganti",
  "Sisa HM",
  "HM per hari",
  "Angka dari",
  "Sisa hari",
  "Dihitung sejak",
  "Jadwal ganti",
  "Status",
  "Hasil cek",
  "Masih terpasang",
  "Keterangan",
  "Umur sampai diganti",
];

/** Excel-style full table: every column, header and unit column stay put while scrolling. */
function FullTable({ rows, today, resetKey }: { rows: PartRow[]; today: string; resetKey: string }) {
  const page = useLoadMore(rows, 100, resetKey);
  return (
    <TableFrame label="Tabel lengkap komponen" total={page.total} shown={page.shown} noun="komponen" onMore={page.more} step={page.step}>
      <table className={`${tableClass} min-w-[96rem] text-xs`}>
        <thead>
          <tr>
            {GROUPS.map(([label, span], index) => (
              <th
                key={label}
                colSpan={span}
                scope="colgroup"
                className={`${index === 0 ? thFirstClass : thClass} h-8 py-0 text-xs uppercase tracking-wide`}
              >
                {label}
              </th>
            ))}
          </tr>
          <tr>
            <th scope="col" className={`${thFirstClass} top-8`}>
              Nomor unit · komponen
            </th>
            {HEADS.map((label) => (
              <th key={label} scope="col" className={`${thClass} top-8`}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {page.visible.map((part) => {
            const days = part.tglPlan ? daysFrom(today, part.tglPlan) : null;
            return (
              <tr key={part.id} className={trClass}>
                <th scope="row" className={`${tdFirstClass} min-w-44 text-left font-normal`}>
                  <Link to="/unit/$cn" params={{ cn: part.cn }} className="-my-3 inline-flex min-h-11 items-center font-mono text-steel underline-offset-4 hover:underline">
                    {part.cn}
                  </Link>
                  <span className="block max-w-44 truncate text-muted" title={part.komponen}>
                    {part.komponen}
                  </span>
                </th>
                <Td>{part.model || "-"}</Td>
                <Td>{part.eqType || "-"}</Td>
                <Td>{part.site || "-"}</Td>
                <Td>{part.kategori || "-"}</Td>
                <Td>{part.section || "-"}</Td>
                <Num>{formatHm(part.hmTerakhir)}</Num>
                <Td>{formatDate(part.tglHm)}</Td>
                <Num>{formatHm(part.spoHm)}</Num>
                <Td>{formatDate(part.tglGanti)}</Td>
                <Num>{formatHm(part.hmGanti)}</Num>
                <Td>{part.problem || "-"}</Td>
                <Num>{formatHm(part.aktual)}</Num>
                <Num>{formatHm(part.estimasi)}</Num>
                <Num>{formatHm(part.hmPlanNext)}</Num>
                <Num>{formatHm(part.sisaHm)}</Num>
                <Num>{formatAvg(part.avg)}</Num>
                <Td>{formatAvgSource(part.avgSumber)}</Td>
                <Num>{formatDayCount(part.sisaHari)}</Num>
                <Td>{formatDate(part.tglDasar)}</Td>
                <td className={`${tdClass} whitespace-nowrap`}>
                  {formatDate(part.tglPlan)}
                  <span className="block text-muted">{days == null ? "" : relativeDay(days)}</span>
                </td>
                <td className={`${tdClass} whitespace-nowrap`}>
                  {part.aktif ? <StatusBadge status={part.status} /> : <span className="text-xs text-muted">Sudah diganti</span>}
                </td>
                <td className={`${tdClass} whitespace-nowrap ${part.cek === "OK" ? "text-ok" : "text-danger"}`}>{part.cek}</td>
                <Td>{part.aktif ? "Ya" : "Sudah diganti"}</Td>
                <Td>{part.aktif ? "Masih terpasang" : "Sudah diganti lagi"}</Td>
                <Num>{formatHm(part.lifetimeRiwayat)}</Num>
              </tr>
            );
          })}
          {rows.length === 0 ? (
            <tr>
              <td colSpan={HEADS.length + 1} className="px-3 py-6 text-sm text-muted">
                Tidak ada baris untuk filter ini.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </TableFrame>
  );
}

function Td({ children }: { children: string }) {
  return <td className={`${tdClass} whitespace-nowrap`}>{children}</td>;
}

function Num({ children }: { children: string }) {
  return <td className={tdNumClass}>{children}</td>;
}
