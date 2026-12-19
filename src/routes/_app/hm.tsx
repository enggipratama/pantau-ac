import { PageControls } from "@/components/ui/page-controls";
import { RowAction } from "@/components/row-action";
import { DialogFooter } from "@/components/ui/dialog";
import { PageHeader } from "@/components/page-header";
import { BentoGrid } from "@/components/ui/bento-grid";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Activity, CheckCircle2, Gauge as PageIcon, Layers3, RotateCcw, Search, SlidersHorizontal, TriangleAlert, X } from "lucide-react";
import { useMemo, useState } from "react";
import { pageTitle } from "@/lib/page-title";
import { useSnapshot } from "@/lib/role";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Input } from "@/components/ui/input";
import { ChipRow, FormGrid, ListRow, Modal, Picker, Toolbar } from "@/components/ui";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { Badge } from "@/components/ui/badge";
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

  const stats: { id: Filter; label: string; hint: string; icon: typeof Layers3; tone: KpiTone }[] = [
    { id: "semua", label: "Total", hint: "Unit di site ini", icon: Layers3, tone: "steel" },
    { id: "ada", label: "Ada", hint: "HM terakhir tercatat", icon: CheckCircle2, tone: "ok" },
    { id: "belum", label: "Belum", hint: "HM belum dicatat", icon: TriangleAlert, tone: "prepare" },
    { id: "syarat", label: "Mencukupi", hint: "Data siap analisis", icon: Activity, tone: "neutral" },
  ];
  const sortOptions = [
    { value: "cn:asc", label: "Unit", hint: "nomor" },
    { value: "hmTerakhir:desc", label: "Terbesar", hint: "HM" },
    { value: "tglTerakhir:desc", label: "Terbaru", hint: "catatan" },
    { value: "tglTerakhir:asc", label: "Terlama", hint: "catatan" },
    { value: "readings:desc", label: "Terbanyak", hint: "update" },
  ];
  const resetFilters = () => { setQuery(""); setFilter("semua"); setSort({ key: "cn", desc: false }); };
  const applySort = () => {
    const [key, dir] = draftSort.split(":");
    setSort({ key: key as SortKey, desc: dir === "desc" });
    setFilterOpen(false);
  };

  return (
    <div className="min-w-0 space-y-2.5 sm:space-y-3">
      <PageHeader icon={PageIcon} eyebrow="Angka HM unit" title="HM terakhir"
        description={<>Terbaru · rata-rata · {shown.length.toLocaleString("id-ID")} unit.</>} />

      <BentoGrid role="group" aria-label="Ringkasan HM" className="grid-cols-2 gap-2.5 lg:grid-cols-4 xl:gap-3">
        {stats.map((stat) => {
          const active = filter === stat.id;
          return (
            <KpiCard key={stat.id} pressed={active} onClick={() => setFilter(active && stat.id !== "semua" ? "semua" : stat.id)}
              icon={stat.icon} tone={stat.tone} label={stat.label} value={counts[stat.id].toLocaleString("id-ID")} unit="unit" hint={stat.hint} />
          );
        })}
      </BentoGrid>

      <section aria-label="Pencarian dan filter HM" className="filter-bar min-w-0 space-y-2.5">
        <div className="rounded-2xl border border-line bg-card p-2.5 [&_[data-slot=field]_label]:sr-only [&_[data-slot=field]>*]:!mt-0">
          <Toolbar className="[&_button]:whitespace-nowrap" search={<label className="block min-w-0">
              <span className="sr-only">Cari unit</span>
              <span className="relative block min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input className="w-full border-field bg-soft/50 pl-9" type="search" aria-label="Cari unit, kategori, atau section" placeholder="Cari unit / kategori / section" value={query} onChange={(event) => setQuery(event.target.value)} />
              </span>
            </label>}
            filters={<div className="min-w-32 flex-1 basis-36 sm:flex-none sm:basis-40"><Picker label="Status HM" value={filter} placeholder="Semua" options={[
                { value: "semua", label: "Semua" },
                { value: "ada", label: "Ada", hint: "sudah ada HM" },
                { value: "belum", label: "Belum", hint: "belum ada HM" },
                { value: "syarat", label: "Mencukupi", hint: "data mencukupi" },
              ]} onChange={(value) => setFilter(value as Filter)} /></div>}
            actions={<>
              <div className="min-w-32 flex-1 basis-36 sm:flex-none sm:basis-40"><Picker label="Urutkan" value={`${sort.key}:${sort.desc?"desc":"asc"}`} placeholder="Unit" options={sortOptions} onChange={v=>{const [k,d]=v.split(":");setSort({key:k as SortKey,desc:d==="desc"});}} /></div>
              <button type="button" className={`${btnSecondary} min-h-11 min-w-0 shrink-0 self-end px-2.5 lg:min-h-10`} title="Atur ulang semua filter" aria-label="Atur ulang filter HM" onClick={resetFilters}>
                <RotateCcw className="size-4 shrink-0" aria-hidden="true" /> Reset
              </button>
            </>}
          />
          {filter !== "semua" || query.trim() ? (
            <ChipRow className="mt-2 border-t border-line pt-2">
              <span className="text-xs font-semibold text-muted">Filter aktif:</span>
              {filter !== "semua" ? (
                <button type="button" aria-label="Hapus filter status HM" onClick={() => setFilter("semua")}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-card lg:min-h-10 px-2.5 py-1 text-xs font-medium text-ink hover:bg-soft">
                  {filter === "ada" ? "Ada" : filter === "belum" ? "Belum" : "Mencukupi"}
                  <X className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                </button>
              ) : null}
              {query.trim() ? (
                <button type="button" aria-label={`Hapus filter Cari: ${query.trim()}`} onClick={() => setQuery("")}
                  title={`Cari: ${query.trim()}`}
                  className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border border-line bg-card lg:min-h-10 px-2.5 py-1 text-xs font-medium text-ink hover:bg-soft">
                  <span className="min-w-0 break-words text-left">Cari: {query.trim()}</span>
                  <X className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                </button>
              ) : null}
            </ChipRow>
          ) : null}
        </div>
      </section>


      <section aria-label="Daftar HM per unit" className="min-w-0 space-y-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base">
            <PageIcon className="h-4 w-4 text-steel" aria-hidden="true" /> Daftar
          </h2>
          <p className="mt-0.5 break-words text-xs text-muted">{shown.length.toLocaleString("id-ID")} unit · HM terbaru</p>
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
  const th = "sticky top-0 z-30 whitespace-normal break-words border-b border-line bg-soft px-2.5 py-2 text-left align-middle text-[11px] font-semibold leading-tight text-ink shadow-[0_1px_0_var(--color-line)]";
  const td = "border-b border-line px-2.5 py-1 align-middle text-[13px]";

  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
        <div className="grid gap-2 bg-soft/30 p-2 sm:grid-cols-2 sm:[&>*:only-child]:col-span-2 lg:hidden" aria-label="Daftar HM unit mobile">
          {visible.map((row) => (
            <ListRow key={row.cn}
              title={<Link to="/unit/$cn" params={{ cn: row.cn }} className="inline-flex min-h-11 items-center break-all font-mono text-steel hover:underline lg:min-h-10">{row.cn}</Link>}
              meta={<>{row.kategori || "Tanpa kategori"} · {row.section || "-"}<span className="block">Catatan {formatDate(row.tglTerakhir)} · {row.readings}× update</span></>}
              value={<span className={row.hmTerakhir == null ? "text-danger" : undefined}>{formatHm(row.hmTerakhir)}</span>}
              valueLabel="HM"
              badge={<Badge tone={row.qualifies ? "ok" : "warning"} title={row.qualifies ? "Data HM mencukupi" : row.reason || "Data HM belum mencukupi"} aria-label={row.qualifies ? "Data HM mencukupi" : row.reason || "Data HM belum mencukupi"}><span className="whitespace-nowrap">{row.qualifies ? "Mencukupi" : "Kurang"}</span></Badge>}
              actions={<RowAction kind="view" className="min-h-11 min-w-20 lg:min-h-10" onClick={() => setSelected(row)} aria-label={`Lihat detail HM ${row.cn}`} />}
            />
          ))}
          {!visible.length ? <EmptyState compact message="Tidak ada unit yang cocok." /> : null}
        </div>
        <div className="hidden max-h-[calc(100dvh-20rem)] min-w-0 scroll-pt-12 overflow-auto lg:block" role="region" aria-label="Tabel HM unit" tabIndex={0}>
          <Table className="table-sticky-action w-full table-fixed border-separate border-spacing-0 text-left"><colgroup><col className="hidden w-[4%] xl:table-column"/><col className="w-[18%]"/><col className="hidden w-[13%] xl:table-column"/><col className="w-[14%]"/><col className="w-[12%]"/><col className="hidden w-[9%] xl:table-column"/><col className="w-[14%]"/><col className="hidden w-[13%] 2xl:table-column"/><col className="w-[13%]"/><col className="w-[12%]"/></colgroup>
            <TableHeader>
              <TableRow>
                <TableHead className={`${th} hidden text-right xl:table-cell`}>No</TableHead>
                <TableHead className={th}>Unit</TableHead>
                <TableHead className={`${th} hidden xl:table-cell`}>Section</TableHead>
                <TableHead className={`${th} text-right`}>HM terakhir</TableHead>
                <TableHead className={th}>Tanggal</TableHead>
                <TableHead className={`${th} hidden text-right xl:table-cell`}>Update</TableHead>
                <TableHead className={`${th} text-right`}>HM/hari jadwal</TableHead>
                <TableHead className={`${th} hidden text-right 2xl:table-cell`}>HM/hari catatan</TableHead>
                <TableHead className={th}>Status</TableHead>
                <TableHead className={`${th} text-center`}>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((row, index) => (
                <TableRow key={row.cn} className="even:bg-soft/40 hover:bg-soft">
                  <TableCell className={`${td} hidden text-right tabular-nums text-muted xl:table-cell`}>{start + index}</TableCell>
                  <TableCell className={td}>
                    <Link to="/unit/$cn" params={{ cn: row.cn }} className="inline-flex min-h-11 items-center whitespace-nowrap font-mono font-bold text-steel hover:underline lg:min-h-10">{row.cn}</Link>
                    <p className="mt-0.5 max-w-44 break-words text-[11px] leading-snug text-muted" title={row.kategori || undefined}>{row.kategori || "Tanpa kategori"}</p>
                  </TableCell>
                  <TableCell className={`${td} hidden xl:table-cell`}><span className="block max-w-40 break-words leading-snug" title={row.section || undefined}>{row.section || "-"}</span></TableCell>
                  <TableCell className={`${td} whitespace-nowrap text-right font-bold tabular-nums ${row.hmTerakhir == null ? "text-danger" : "text-ink"}`}>{row.hmTerakhir == null ? "—" : <>{formatHm(row.hmTerakhir)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                  <TableCell className={`${td} whitespace-nowrap tabular-nums`}>{formatDate(row.tglTerakhir)}</TableCell>
                  <TableCell className={`${td} hidden text-right tabular-nums xl:table-cell`}>{row.readings}</TableCell>
                  <TableCell className={`${td} whitespace-nowrap text-right font-semibold tabular-nums`}>{row.avgUsed == null ? "—" : <>{formatAvg(row.avgUsed)} <span className="font-normal text-muted">HM/hari</span></>}</TableCell>
                  <TableCell className={`${td} hidden whitespace-nowrap text-right tabular-nums 2xl:table-cell`}>{row.avgLog == null ? "—" : <>{formatAvg(row.avgLog)} <span className="font-normal text-muted">HM/hari</span></>}</TableCell>
                  <TableCell className={td}><Badge tone={row.qualifies ? "ok" : "warning"} title={row.qualifies ? "Data HM mencukupi" : row.reason || "Data HM belum mencukupi"} aria-label={row.qualifies ? "Data HM mencukupi" : row.reason || "Data HM belum mencukupi"}><span className="whitespace-nowrap">{row.qualifies ? "Mencukupi" : "Kurang"}</span></Badge></TableCell>
                  <TableCell className={`${td} text-center`}>
                    <RowAction kind="view" className="min-h-11 !w-auto min-w-20 lg:min-h-10" aria-label={`Lihat detail HM ${row.cn}`} onClick={() => setSelected(row)} />
                  </TableCell>
                </TableRow>
              ))}
              {!visible.length ? <TableRow><TableCell colSpan={10} className="px-3 py-8 text-center text-sm text-muted">Tidak ada unit yang cocok.</TableCell></TableRow> : null}
            </TableBody>
          </Table>
        </div>
        <div className="flex min-w-0 flex-col gap-2 border-t border-line px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between [&_[data-slot=page-controls]]:justify-between sm:[&_[data-slot=page-controls]]:justify-end">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {rows.length.toLocaleString("id-ID")} unit</p>
          <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
        </div>
      </div>
      <Modal open={selected !== null} size="lg" title={selected ? `Detail HM · ${selected.cn}` : "Detail HM"} description={selected ? [selected.kategori, selected.section].filter(Boolean).join(" · ") : undefined} onClose={() => setSelected(null)}>
        {selected ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-line bg-soft/50 p-3">
              <p className="text-xs text-muted">HM terakhir</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{formatHm(selected.hmTerakhir)} <span className="text-sm font-normal text-muted">HM</span></p>
              <p className="mt-1 text-xs text-muted">Dicatat: {formatDate(selected.tglTerakhir)}</p>
            </div>
            <dl className="grid grid-cols-2 items-stretch gap-2 text-xs lg:grid-cols-3">
              <div className="min-w-0 rounded-xl bg-soft/50 p-2.5"><dt className="break-words text-muted">Update</dt><dd className="font-semibold tabular-nums">{selected.readings} <span className="font-normal text-muted">catatan</span></dd></div>
              <div className="min-w-0 rounded-xl bg-soft/50 p-2.5"><dt className="break-words text-muted">HM/hari jadwal</dt><dd className="font-semibold tabular-nums">{formatAvg(selected.avgUsed)} <span className="font-normal text-muted">HM/hari</span></dd></div>
              <div className="min-w-0 rounded-xl bg-soft/50 p-2.5"><dt className="break-words text-muted">HM/hari catatan</dt><dd className="font-semibold tabular-nums">{formatAvg(selected.avgLog)} <span className="font-normal text-muted">HM/hari</span></dd></div>
              <div className="min-w-0 rounded-xl bg-soft/50 p-2.5"><dt className="break-words text-muted">Rentang</dt><dd className="break-words font-semibold tabular-nums">{selected.firstDate ? formatDate(selected.firstDate) : "-"} – {selected.lastDate ? formatDate(selected.lastDate) : "-"}</dd></div>
              <div className="min-w-0 rounded-xl bg-soft/50 p-2.5"><dt className="break-words text-muted">Kelayakan</dt><dd className="break-words font-semibold" title={selected.qualifies ? "Mencukupi" : selected.reason || "Belum memenuhi syarat"}>{selected.qualifies ? "Mencukupi" : selected.reason || "Belum memenuhi syarat"}</dd></div>
              <div className="min-w-0 rounded-xl bg-soft/50 p-2.5"><dt className="break-words text-muted">Sumber</dt><dd className="break-words font-semibold">{selected.avgUsedSource === "unit" ? "Unit" : selected.avgUsedSource === "kategori" ? "Kategori" : "Belum"}</dd></div>
              <div className="col-span-2 min-w-0 rounded-xl bg-soft/50 p-2.5 lg:col-span-3"><dt className="break-words text-muted">Status</dt><dd className="break-words font-semibold" title={selected.status}>{selected.status}</dd></div>
            </dl>
            <p className="border-t border-line pt-3 text-xs leading-relaxed text-muted">HM terakhir = catatan terbaru. HM/hari catatan: 2 update ≥7 hari. Jadwal: HM/hari unit/kategori.</p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
