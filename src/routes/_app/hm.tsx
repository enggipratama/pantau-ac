import { BentoGrid } from "@/components/ui/bento-grid";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Activity, CheckCircle2, ChevronLeft, ChevronRight, Eye, Gauge as PageIcon, Layers3, RotateCcw, Search, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { pageTitle } from "@/lib/page-title";
import { useSnapshot } from "@/lib/role";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Input } from "@/components/ui/input";
import { Modal, Picker } from "@/components/ui";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { EmptyState } from "@/components/empty-state";
import { formatAvg, formatDate, formatHm } from "@/lib/format";
import { hmRows, type HmRow } from "@/lib/hm-summary";


export const Route = createFileRoute("/_app/hm")({
  head: ({ matches }) => pageTitle(matches, "HM terakhir"),
  component: HmPage,
});

type SortKey = "cn" | "kategori" | "hmTerakhir" | "tglTerakhir" | "readings" | "avgLog" | "avgUsed";
type Filter = "semua" | "ada" | "belum" | "syarat";


function compare(a: HmRow, b: HmRow, key: SortKey): number {
  const x = a[key];
  const y = b[key];
  if (x == null && y == null) return a.cn.localeCompare(b.cn);
  if (x == null) return 1;
  if (y == null) return -1;
  if (typeof x === "number" && typeof y === "number") return x - y || a.cn.localeCompare(b.cn);
  return String(x).localeCompare(String(y)) || a.cn.localeCompare(b.cn);
}

function HmPage() {
  const data = useSnapshot();
  const rows = useMemo(() => hmRows(data.units, data.events, data.categories), [data.units, data.events, data.categories]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("semua");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "cn", desc: false });
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftSort, setDraftSort] = useState("cn:asc");

  const counts = {
    semua: rows.length,
    ada: rows.filter((row) => row.hmTerakhir != null).length,
    belum: rows.filter((row) => row.hmTerakhir == null).length,
    syarat: rows.filter((row) => row.qualifies).length,
  };
  const q = query.trim().toLowerCase();
  const shown = rows
    .filter((row) => (filter === "ada" ? row.hmTerakhir != null : filter === "belum" ? row.hmTerakhir == null : filter === "syarat" ? row.qualifies : true))
    .filter((row) => !q || `${row.cn} ${row.kategori} ${row.section}`.toLowerCase().includes(q))
    .sort((a, b) => {
      const result = compare(a, b, sort.key);
      const nullLast = a[sort.key] == null || b[sort.key] == null;
      return sort.desc && !nullLast ? -result : result;
    });

  const stats: { id: Filter; label: string; hint: string; icon: typeof Layers3; tone: string }[] = [
    { id: "semua", label: "Total Unit", hint: "Seluruh unit", icon: Layers3, tone: "bg-[#e7f0fa] text-[#165d8a]" },
    { id: "ada", label: "Sudah Ada HM", hint: "Sudah ada pembacaan HM", icon: CheckCircle2, tone: "bg-ok-bg text-ok" },
    { id: "belum", label: "Belum Ada HM", hint: "Belum ada pembacaan HM", icon: TriangleAlert, tone: "bg-amber-bg text-amber" },
    { id: "syarat", label: "Data HM Cukup", hint: "Cukup untuk analisis", icon: Activity, tone: "bg-[#eae8f7] text-[#6252a0]" },
  ];
  const sortOptions = [
    { value: "cn:asc", label: "Nomor unit" },
    { value: "hmTerakhir:desc", label: "HM terbesar" },
    { value: "tglTerakhir:desc", label: "Catatan terbaru" },
    { value: "tglTerakhir:asc", label: "Catatan terlama" },
    { value: "readings:desc", label: "Update terbanyak" },
  ];
  const resetFilters = () => { setQuery(""); setFilter("semua"); setSort({ key: "cn", desc: false }); };
  const applySort = () => {
    const [key, dir] = draftSort.split(":");
    setSort({ key: key as SortKey, desc: dir === "desc" });
    setFilterOpen(false);
  };

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-steel">
            <PageIcon className="h-3.5 w-3.5" aria-hidden="true" /> Hour meter / Fleet
          </div>
          <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">HM terakhir</h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted sm:text-sm">
            Ringkasan HM terbaru, tanggal pencatatan, dan rata-rata penggunaan tiap unit.
          </p>
        </div>
        <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs text-muted">
          <span className="font-semibold tabular-nums text-ink">{shown.length.toLocaleString("id-ID")}</span> unit ditampilkan
        </div>
      </header>

      <BentoGrid role="group" aria-label="Ringkasan HM" className="grid-cols-2 gap-2.5 xl:gap-3">
        {stats.map((stat) => {
          const Icon = stat.icon;
          const active = filter === stat.id;
          return (
            <button key={stat.id} type="button" aria-pressed={active} onClick={() => setFilter(active && stat.id !== "semua" ? "semua" : stat.id)}
              className={`flex min-h-[6.5rem] min-w-0 items-center gap-2.5 overflow-hidden rounded-2xl border bg-card p-3 text-left shadow-sm transition-colors sm:min-h-[7.25rem] sm:gap-3 sm:p-4 ${active ? "border-steel ring-1 ring-steel/40" : "border-line hover:border-steel/50"}`}>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${stat.tone}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold leading-tight text-muted sm:text-xs">{stat.label}</span>
                <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5"><strong className="text-xl font-bold leading-none tabular-nums text-ink sm:text-2xl">{counts[stat.id].toLocaleString("id-ID")}</strong><span className="text-[11px] font-medium text-muted">unit</span></span>
                <span className="mt-1 block truncate text-[10px] text-muted sm:text-xs">{stat.hint}</span>
              </span>
            </button>
          );
        })}
      </BentoGrid>

      <section aria-label="Pencarian dan filter HM" className="min-w-0 space-y-2.5">
        <div className="rounded-2xl border border-line bg-card p-2.5 shadow-sm sm:p-3.5">
          <div className="flex min-w-0 flex-wrap items-end gap-2 sm:flex-nowrap">
            <label className="relative min-w-0 flex-[1_1_100%] sm:flex-[1_1_20rem]">
              <span className="sr-only">Cari unit, kategori, atau section</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input className="w-full pl-9" type="search" placeholder="Cari unit, kategori, section..." value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <div className="min-w-0 flex-[1_1_10rem] sm:max-w-60">
              <Picker label="Status HM" value={filter} placeholder="Semua unit" options={[
                { value: "semua", label: "Semua unit" },
                { value: "ada", label: "Sudah ada HM" },
                { value: "belum", label: "Belum ada HM" },
                { value: "syarat", label: "Data HM cukup" },
              ]} onChange={(value) => setFilter(value as Filter)} />
            </div>
            <div className="flex shrink-0 items-center gap-2 pb-px">
              <button type="button" className={`${btnSecondary} min-w-0 px-2.5`} title="Reset semua filter" aria-label="Reset filter HM" onClick={resetFilters}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" className={`${btnSecondary} min-w-0 gap-1.5 px-2.5`} aria-haspopup="dialog" onClick={() => { setDraftSort(`${sort.key}:${sort.desc ? "desc" : "asc"}`); setFilterOpen(true); }}>
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> <span className="text-xs">Filter lainnya</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <Modal open={filterOpen} size="md" title="Filter lanjutan" description="Atur urutan data HM yang ditampilkan." onClose={() => setFilterOpen(false)}>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); applySort(); }}>
          <Picker label="Urutkan" value={draftSort} placeholder="Nomor unit" options={sortOptions} onChange={setDraftSort} />
          <div className="flex gap-2 border-t border-line pt-3">
            <button type="button" className={`${btnSecondary} min-w-0 flex-1 px-3 text-sm`} onClick={() => setDraftSort("cn:asc")}>Reset</button>
            <button type="submit" className={`${btnPrimary} min-w-0 flex-[2] px-3 text-sm`}>Terapkan filter</button>
          </div>
        </form>
      </Modal>

      <section aria-label="Daftar HM per unit" className="min-w-0 space-y-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base">
            <PageIcon className="h-4 w-4 text-steel" aria-hidden="true" /> Daftar HM unit
          </h2>
          <p className="mt-0.5 text-xs text-muted">{shown.length.toLocaleString("id-ID")} hasil · HM terbaru per unit</p>
        </div>
        <HmList key={`${q}|${filter}|${sort.key}|${sort.desc}`} rows={shown} />
      </section>
    </div>
  );
}

function HmList({ rows }: { rows: HmRow[] }) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [selected, setSelected] = useState<HmRow | null>(null);
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const visible = rows.slice((currentPage - 1) * perPage, currentPage * perPage);
  const start = rows.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, rows.length);
  const th = "border-b border-line bg-soft/70 px-3 py-3 text-left text-[11px] font-semibold text-ink";
  const td = "border-b border-line px-3 py-3 align-middle text-xs";

  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
        <div className="divide-y divide-line xl:hidden" aria-label="Daftar HM unit mobile">
          {visible.map((row) => (
            <article key={row.cn} className="flex min-w-0 items-center justify-between gap-3 px-3 py-3 even:bg-soft/30">
              <div className="min-w-0 flex-1">
                <Link to="/unit/$cn" params={{ cn: row.cn }} className="font-mono text-xs font-bold text-steel hover:underline">{row.cn}</Link>
                <p className="mt-0.5 truncate text-xs text-muted">{row.kategori || "Kategori belum ada"} · {row.section || "-"}</p>
                <p className="mt-1 text-[11px] text-muted">Catatan: {formatDate(row.tglTerakhir)} · Update HM: {row.readings} kali</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold tabular-nums text-ink">{formatHm(row.hmTerakhir)} <span className="text-[10px] font-normal text-muted">HM</span></p>
                <button type="button" onClick={() => setSelected(row)} aria-label={`Lihat detail HM ${row.cn}`}
                  className="mt-1.5 inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-card px-2 text-xs font-semibold text-steel hover:bg-soft">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Lihat
                </button>
              </div>
            </article>
          ))}
          {!visible.length ? <p className="px-3 py-8 text-center text-sm text-muted">Tidak ada unit yang cocok.</p> : null}
        </div>
        <div className="hidden min-w-0 overflow-x-auto xl:block" role="region" aria-label="Tabel HM unit" tabIndex={0}>
          <Table className="w-full table-auto text-left">
            <TableHeader>
              <TableRow>
                <TableHead className={th}>No</TableHead>
                <TableHead className={th}>Unit / Kategori</TableHead>
                <TableHead className={th}>Section</TableHead>
                <TableHead className={th}>HM Terakhir</TableHead>
                <TableHead className={th}>Tanggal</TableHead>
                <TableHead className={th}>Update HM</TableHead>
                <TableHead className={th}>HM/hari jadwal</TableHead>
                <TableHead className={th}>HM/hari catatan</TableHead>
                <TableHead className={`${th} text-center`}>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((row, index) => (
                <TableRow key={row.cn} className="even:bg-soft/30 hover:bg-soft/70">
                  <TableCell className={`${td} tabular-nums text-muted`}>{start + index}</TableCell>
                  <TableCell className={td}>
                    <Link to="/unit/$cn" params={{ cn: row.cn }} className="font-mono font-bold text-steel hover:underline">{row.cn}</Link>
                    <p className="mt-0.5 text-[11px] text-muted">{row.kategori || "Kategori belum ada"}</p>
                  </TableCell>
                  <TableCell className={td}>{row.section || "-"}</TableCell>
                  <TableCell className={`${td} font-semibold tabular-nums`}>{formatHm(row.hmTerakhir)}</TableCell>
                  <TableCell className={td}>{formatDate(row.tglTerakhir)}</TableCell>
                  <TableCell className={`${td} tabular-nums`}>{row.readings}</TableCell>
                  <TableCell className={`${td} tabular-nums`}>{formatAvg(row.avgUsed)}</TableCell>
                  <TableCell className={`${td} tabular-nums`}>{formatAvg(row.avgLog)}</TableCell>
                  <TableCell className={`${td} text-center`}>
                    <button type="button" aria-label={`Lihat detail HM ${row.cn}`} onClick={() => setSelected(row)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-card px-2 text-xs font-semibold text-steel hover:bg-soft">
                      <Eye className="h-4 w-4" aria-hidden="true" /> Lihat
                    </button>
                  </TableCell>
                </TableRow>
              ))}
              {!visible.length ? <TableRow><TableCell colSpan={9} className="px-3 py-8 text-center text-sm text-muted">Tidak ada unit yang cocok.</TableCell></TableRow> : null}
            </TableBody>
          </Table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-3 sm:px-4">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {rows.length.toLocaleString("id-ID")} unit</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <span className="hidden sm:inline">Baris</span>
              <select aria-label="Baris per halaman" className="h-9 rounded-lg border border-line bg-card px-2 text-xs text-ink" value={perPage}
                onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}>
                <option value={8}>8</option><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option>
              </select>
            </label>
            <button type="button" aria-label="Halaman sebelumnya" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-steel disabled:opacity-40">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-ink">{currentPage} / {pageCount}</span>
            <button type="button" aria-label="Halaman berikutnya" disabled={currentPage === pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-steel disabled:opacity-40">
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <Modal open={selected !== null} size="lg" title={selected ? `Detail HM · ${selected.cn}` : "Detail HM"} description={selected ? [selected.kategori, selected.section].filter(Boolean).join(" · ") : undefined} onClose={() => setSelected(null)}>
        {selected ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-soft/50 p-4">
              <p className="text-xs text-muted">HM terakhir</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{formatHm(selected.hmTerakhir)} <span className="text-sm font-normal text-muted">HM</span></p>
              <p className="mt-1 text-xs text-muted">Dicatat: {formatDate(selected.tglTerakhir)}</p>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              <div><dt className="text-muted">Jumlah update HM</dt><dd className="font-semibold tabular-nums">{selected.readings} <span className="font-normal text-muted">catatan</span></dd></div>
              <div><dt className="text-muted">HM/hari jadwal</dt><dd className="font-semibold tabular-nums">{formatAvg(selected.avgUsed)} <span className="font-normal text-muted">HM/hari</span></dd></div>
              <div><dt className="text-muted">HM/hari catatan</dt><dd className="font-semibold tabular-nums">{formatAvg(selected.avgLog)} <span className="font-normal text-muted">HM/hari</span></dd></div>
              <div><dt className="text-muted">Rentang catatan</dt><dd>{selected.firstDate ? formatDate(selected.firstDate) : "-"} – {selected.lastDate ? formatDate(selected.lastDate) : "-"}</dd></div>
              <div><dt className="text-muted">Kelayakan catatan</dt><dd>{selected.qualifies ? "Cukup untuk analisis" : selected.reason || "Belum memenuhi syarat"}</dd></div>
              <div><dt className="text-muted">Sumber HM/hari jadwal</dt><dd>{selected.avgUsedSource === "unit" ? "Khusus unit" : selected.avgUsedSource === "kategori" ? "Kategori" : "Belum ada"}</dd></div>
              <div><dt className="text-muted">Status unit</dt><dd>{selected.status}</dd></div>
            </dl>
            <p className="border-t border-line pt-3 text-xs leading-relaxed text-muted">HM terakhir berasal dari catatan terbaru update HM atau ganti komponen. HM/hari catatan memerlukan minimal dua update berjarak tujuh hari; jadwal tetap memakai HM/hari unit atau kategori.</p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
