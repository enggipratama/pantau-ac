import { useChoice } from "@/components/work-options";
import { HmEntry } from "@/components/hm-entry";
import { MobileDisclosure } from "@/components/mobile-disclosure";
import { PageControls } from "@/components/ui/page-controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMediaQuery } from "@/lib/use-media";
import { HeaderChip, PageHeader } from "@/components/page-header";
import { BentoGrid } from "@/components/ui/bento-grid";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Activity, CheckCircle2, Gauge as PageIcon, Layers3, RotateCcw, Search, SlidersHorizontal, TriangleAlert, X, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { pageTitle } from "@/lib/page-title";
import { useIsAdmin, useSnapshot } from "@/lib/role";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Input } from "@/components/ui/input";
import { ChipRow, FormGrid, ListRow, Modal, Picker, Toolbar } from "@/components/ui";
import { btnPrimary, btnSecondary, inlineTouchLinkClass } from "@/lib/button-style";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/empty-state";
import { UnitSpoHistory } from "@/components/unit-spo-history";

import { formatAvg, formatDate, formatHm } from "@/lib/format";
import { hmRows, type HmRow } from "@/lib/hm-summary";
import { SectionMultiPicker, matchesSections, sectionFilterLabel, sectionOf, sectionOptions } from "@/components/section-filter";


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
  const [filter, setFilter] = useChoice<Filter>(data.site.kode+"-hm-filter","semua",["semua","ada","belum","syarat"]);
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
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
    .filter((row) => matchesSections(sectionOf(row), selectedSections))
    .filter((row) => (filter === "ada" ? row.hmTerakhir != null : filter === "belum" ? row.hmTerakhir == null : filter === "syarat" ? row.qualifies : true))
    .filter((row) => !q || `${row.cn} ${row.kategori} ${row.section}`.toLowerCase().includes(q))
    .sort((a, b) => {
      const result = compare(a, b, sort.key);
      const nullLast = a[sort.key] == null || b[sort.key] == null;
      return sort.desc && !nullLast ? -result : result;
    });

  const stats: { id: Filter; label: string; hint: string; icon: typeof Layers3; tone: KpiTone }[] = [
    { id: "semua", label: "Semua unit", hint: "Di site yang dipilih", icon: Layers3, tone: "steel" },
    { id: "ada", label: "Punya HM tercatat", hint: "Termasuk yang cukup untuk perkiraan", icon: CheckCircle2, tone: "ok" },
    { id: "belum", label: "Belum punya HM", hint: "Unit belum pernah dicatat", icon: TriangleAlert, tone: "prepare" },
    { id: "syarat", label: "Cukup untuk perkiraan", hint: "Bagian dari yang punya HM", icon: Activity, tone: "neutral" },
  ];
  const sortOptions = [
    { value: "cn:asc", label: "Nomor unit" },
    { value: "hmTerakhir:desc", label: "HM terbesar" },
    { value: "tglTerakhir:desc", label: "Catatan terbaru" },
    { value: "tglTerakhir:asc", label: "Catatan terlama" },
    { value: "readings:desc", label: "Update terbanyak" },
  ];
  const resetFilters = () => { setQuery(""); setFilter("semua"); setSelectedSections([]); setSort({ key: "cn", desc: false }); };
  const applySort = () => {
    const [key, dir] = draftSort.split(":");
    setSort({ key: key as SortKey, desc: dir === "desc" });
    setFilterOpen(false);
  };

  return (
    <div className="min-w-0 space-y-2 sm:space-y-4">
      <PageHeader icon={PageIcon} title="HM terakhir"
        description="HM = jam kerja mesin."
        actions={<span className="flex w-full min-w-0 flex-wrap items-stretch gap-1.5 sm:w-auto">
          <HeaderChip><span className="font-semibold tabular-nums text-ink">{shown.length.toLocaleString("id-ID")}</span> unit ditampilkan</HeaderChip>
          <HeaderChip><span className="font-semibold tabular-nums text-ink">{counts.ada.toLocaleString("id-ID")}</span> punya HM · <span className="font-semibold tabular-nums text-ink">{counts.belum.toLocaleString("id-ID")}</span> belum punya HM</HeaderChip>
        </span>} />

      <div className="work-actions"><HmEntry/><HmEntry batch/><OfflineEntry/></div>
      <MobileDisclosure title="Ringkasan HM per status">
        <BentoGrid role="group" aria-label="Ringkasan HM" className="grid-cols-2 gap-2 lg:grid-cols-4 xl:gap-2">
        {stats.map((stat) => {
          const active = filter === stat.id;
          return (
            <KpiCard key={stat.id} pressed={active} onClick={() => setFilter(active && stat.id !== "semua" ? "semua" : stat.id)}
              icon={stat.icon} tone={stat.tone} label={stat.label} value={counts[stat.id].toLocaleString("id-ID")} unit="unit" hint={stat.hint} />
          );
        })}
      </BentoGrid>
      </MobileDisclosure>

      <section aria-label="Pencarian dan filter HM" className="md:sticky top-[5.95rem] shadow-[0_8px_16px_-12px_rgb(0_0_0/0.35)] z-30 min-w-0 space-y-2 lg:static">
        <div className="rounded-2xl border border-line bg-card p-2.5">
          <Toolbar className="[&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0 [&_button]:w-full"            search={<label className="relative block min-w-0">
              <span className="sr-only">Cari unit, kategori, atau bagian</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input className="w-full pl-9" type="search" placeholder="Cari unit / kategori" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>}
            filters={<><SectionMultiPicker value={selectedSections} options={sectionOptions(rows)} onChange={setSelectedSections} /><Picker label="Kondisi HM" value={filter} placeholder="Semua unit" options={[
                { value: "semua", label: "Semua unit" },
                { value: "ada", label: "Punya HM tercatat" },
                { value: "belum", label: "Belum punya HM" },
                { value: "syarat", label: "Cukup untuk perkiraan" },
              ]} onChange={(value) => setFilter(value as Filter)} /></>}
            actions={<>
              <button type="button" className={`${btnSecondary} w-full min-w-0 justify-center`} title="Atur ulang semua filter" aria-label="Atur ulang filter HM" onClick={resetFilters}>
                <RotateCcw className="size-4 shrink-0" aria-hidden="true" /> Atur ulang
              </button>
              <Picker label="Urutkan" value={`${sort.key}:${sort.desc?"desc":"asc"}`} placeholder="Nomor unit" options={sortOptions} onChange={v=>{const [k,d]=v.split(":");setSort({key:k as SortKey,desc:d==="desc"});}} />
            </>}
          />
          {filter !== "semua" || query.trim() || selectedSections.length ? (
            <ChipRow className="mt-2 border-t border-line pt-2">
              <span className="text-xs font-semibold text-muted">Filter aktif:</span>
              {filter !== "semua" ? (
                <button type="button" aria-label="Hapus filter status HM" onClick={() => setFilter("semua")}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-medium text-ink hover:bg-soft">
                  {filter === "ada" ? "Punya HM tercatat" : filter === "belum" ? "Belum punya HM" : "Cukup untuk perkiraan"}
                  <X className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                </button>
              ) : null}
              {selectedSections.length ? (
                <button type="button" aria-label={`Hapus filter ${sectionFilterLabel(selectedSections)}`} onClick={() => setSelectedSections([])}
                  title={sectionFilterLabel(selectedSections)}
                  className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-medium text-ink hover:bg-soft">
                  <span className="min-w-0 break-words text-left">{sectionFilterLabel(selectedSections)}</span>
                  <X className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                </button>
              ) : null}
              {query.trim() ? (
                <button type="button" aria-label={`Hapus filter Cari: ${query.trim()}`} onClick={() => setQuery("")}
                  title={`Cari: ${query.trim()}`}
                  className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-medium text-ink hover:bg-soft">
                  <span className="min-w-0 break-words text-left">Cari: {query.trim()}</span>
                  <X className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                </button>
              ) : null}
            </ChipRow>
          ) : null}
        </div>
      </section>


      <section aria-label="Daftar HM per unit" className="min-w-0 space-y-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base">
            <PageIcon className="h-4 w-4 text-steel" aria-hidden="true" /> Daftar HM unit
          </h2>
          <p className="mt-0.5 break-words text-xs text-muted">{shown.length.toLocaleString("id-ID")} hasil · HM terbaru</p>
        </div>
        <HmList key={`${q}|${filter}|${selectedSections.join(",")}|${sort.key}|${sort.desc}`} rows={shown} />
      </section>
    </div>
  );
}

/** Badge singkat 1 baris; arti penuh di title/aria-label. */
function HmBadge({ row }: { row: HmRow }) {
  const label = row.qualifies ? "Cukup" : row.hmTerakhir == null ? "Belum ada HM" : "Belum cukup";
  const full = row.qualifies ? "Cukup untuk perkiraan jadwal" : row.hmTerakhir == null ? "Belum punya HM tercatat" : row.status || "Belum cukup untuk perkiraan jadwal";
  return <Badge tone={row.qualifies ? "ok" : "warning"} className="shrink-0 whitespace-nowrap" title={full} aria-label={full}><span className="truncate">{label}</span></Badge>;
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
  const th = "whitespace-nowrap";
  const td = "text-[13px]";

  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
        <div className="space-y-1.5 bg-soft/50 p-2 md:hidden" aria-label="Daftar HM unit mobile">
          {visible.map((row) => (
            <ListRow key={row.cn}
              title={<Link to="/unit/$cn" params={{ cn: row.cn }} className={`${inlineTouchLinkClass} break-all font-mono text-steel hover:underline`}>{row.cn}</Link>}
              meta={<><span className="block truncate" title={`${row.kategori || "Tanpa kategori"} · ${row.section || "-"}`}>{row.kategori || "Tanpa kategori"} · {row.section || "-"}</span><span className="block truncate tabular-nums">Tanggal HM {formatDate(row.tglTerakhir)} · {row.readings.toLocaleString("id-ID")}× update</span></>}
              value={<span className={row.hmTerakhir == null ? "text-danger" : undefined}>{formatHm(row.hmTerakhir)}</span>}
              valueLabel="HM"
              badge={<HmBadge row={row} />}
              onOpen={() => setSelected(row)} openLabel={`Lihat detail HM ${row.cn}`}
            />
          ))}
          {!visible.length ? <EmptyState compact message="0 unit sesuai filter." /> : null}
        </div>
        <div className="hidden min-w-0 overflow-x-auto md:block" role="region" aria-label="Tabel HM unit" tabIndex={0}>
          <Table className="w-full min-w-[34rem] table-fixed text-left lg:min-w-[46rem] xl:min-w-[54rem]"><colgroup><col className="hidden w-12 lg:table-column"/><col/><col/><col className="hidden xl:table-column"/><col className="w-28"/><col className="w-28"/><col className="hidden w-20 xl:table-column"/><col className="w-24"/><col className="hidden w-24 2xl:table-column"/><col className="w-40"/><col className="w-10"/></colgroup>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className={`${th} hidden lg:table-cell`}>No</TableHead>
                <TableHead scope="col" className={th}>Kode unit</TableHead>
                <TableHead scope="col" className={th}>Kategori</TableHead>
                <TableHead scope="col" className={`${th} hidden xl:table-cell`}>Bagian</TableHead>
                <TableHead scope="col" className={`${th} text-right`}>HM terakhir</TableHead>
                <TableHead scope="col" className={th} title="Tanggal HM terakhir">Tanggal HM</TableHead>
                <TableHead scope="col" className={`${th} hidden text-right xl:table-cell`} title="Kali update HM">Update</TableHead>
                <TableHead scope="col" className={`${th} text-right`} title="HM/hari untuk jadwal">HM/hari</TableHead>
                <TableHead scope="col" className={`${th} hidden text-right 2xl:table-cell`} title="HM/hari dari catatan">HM/hari cat.</TableHead>
                <TableHead scope="col" className={th} title="Status data HM">Status HM</TableHead>
                <TableHead scope="col" className={`${th} w-10 px-2`}><span className="sr-only">Detail</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((row, index) => (
                <TableRow key={row.cn} className="cursor-pointer" onClick={() => setSelected(row)} title={`Lihat detail HM ${row.cn}`}>
                  <TableCell className={`${td} hidden tabular-nums text-muted lg:table-cell`}>{start + index}</TableCell>
                  <TableCell className={`${td} min-w-0 font-mono font-bold text-steel`}><Link to="/unit/$cn" params={{ cn: row.cn }} className="block min-h-8 truncate leading-8 hover:underline" title={row.cn} onClick={(event) => event.stopPropagation()}>{row.cn}</Link></TableCell>
                  <TableCell className={`${td} truncate text-muted`} title={row.kategori || undefined}>{row.kategori || "Tanpa kategori"}</TableCell>
                  <TableCell className={`${td} hidden truncate text-muted xl:table-cell`} title={row.section || undefined}>{row.section || "-"}</TableCell>
                  <TableCell className={`${td} whitespace-nowrap text-right font-bold tabular-nums ${row.hmTerakhir == null ? "text-danger" : "text-ink"}`}>{row.hmTerakhir == null ? "—" : <>{formatHm(row.hmTerakhir)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                  <TableCell className={`${td} whitespace-nowrap tabular-nums`}>{formatDate(row.tglTerakhir)}</TableCell>
                  <TableCell className={`${td} hidden text-right tabular-nums xl:table-cell`}>{row.readings}</TableCell>
                  <TableCell className={`${td} whitespace-nowrap text-right font-semibold tabular-nums`}>{row.avgUsed == null ? "—" : formatAvg(row.avgUsed)}</TableCell>
                  <TableCell className={`${td} hidden whitespace-nowrap text-right tabular-nums 2xl:table-cell`}>{row.avgLog == null ? "—" : formatAvg(row.avgLog)}</TableCell>
                  <TableCell className={td}><HmBadge row={row} /></TableCell>
                  <TableCell className={`${td} px-2 text-muted`}><ChevronRight className="size-4" aria-hidden="true" /></TableCell>
                </TableRow>
              ))}
              {!visible.length ? <TableRow><TableCell colSpan={11} className="p-2.5"><EmptyState compact message="0 unit sesuai filter." /></TableCell></TableRow> : null}
            </TableBody>
          </Table>
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 sm:px-4">
          <p className="min-w-0 text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {rows.length.toLocaleString("id-ID")} unit</p>
          <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} sizes={[10, 20, 50]} noun="Baris" onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
        </div>
      </div>
      <HmDetail selected={selected} onClose={() => setSelected(null)} />
    </>
  );
}

/** Detail HM: popup lebar di desktop supaya tabel histori SPO muat utuh
 *  (header tidak tumpang tindih, kolom Mekanik tidak terpotong);
 *  di HP tetap drawer bawah lewat Modal. Judul + X, footer simetris. */
function HmDetail({ selected, onClose }: { selected: HmRow | null; onClose: () => void }) {
  const wide = useMediaQuery("(min-width: 768px)");
  if (!selected) return null;
  const title = `Detail HM · ${selected.cn}`;
  const description = [selected.kategori, selected.section].filter(Boolean).join(" · ") || undefined;
  const footer = (
    <DialogFooter className="mt-0 px-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:px-3">
      <button type="button" className={btnSecondary} onClick={onClose}>Tutup</button>
      <Link to="/unit/$cn" params={{ cn: selected.cn }} className={btnPrimary} onClick={onClose}>Lihat unit</Link>
    </DialogFooter>
  );
  const content = (
    <div className="space-y-2">
      <div className="rounded-xl border border-line bg-soft/50 p-2.5">
        <p className="text-xs text-muted">HM terakhir</p>
        <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{formatHm(selected.hmTerakhir)} <span className="text-sm font-normal text-muted">HM</span></p>
        <p className="mt-1 text-xs text-muted">Dicatat: {formatDate(selected.tglTerakhir)}</p>
      </div>
      <dl className="grid grid-cols-2 items-stretch gap-2 text-xs lg:grid-cols-3 [&>*]:h-full">
        <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="truncate text-muted">Update</dt><dd className="font-semibold tabular-nums">{selected.readings} <span className="font-normal text-muted">catatan</span></dd></div>
        <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="break-words text-muted">HM/hari jadwal</dt><dd className="font-semibold tabular-nums">{formatAvg(selected.avgUsed)} <span className="font-normal text-muted">HM/hari</span></dd></div>
        <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="break-words text-muted">HM/hari catatan</dt><dd className="font-semibold tabular-nums">{formatAvg(selected.avgLog)} <span className="font-normal text-muted">HM/hari</span></dd></div>
        <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="break-words text-muted">Rentang</dt><dd className="break-words font-semibold tabular-nums">{selected.firstDate ? formatDate(selected.firstDate) : "-"} – {selected.lastDate ? formatDate(selected.lastDate) : "-"}</dd></div>
        <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="truncate text-muted" title="Cukup untuk perkiraan jadwal?">Perkiraan</dt><dd className="break-words font-semibold" title={selected.qualifies ? "Cukup untuk perkiraan jadwal" : selected.reason || "Belum cukup"}>{selected.qualifies ? "Ya, cukup" : selected.hmTerakhir == null ? "Belum, belum punya HM" : selected.reason || "Belum cukup"}</dd></div>
        <div className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="break-words text-muted">Sumber jadwal</dt><dd className="break-words font-semibold">{selected.avgUsedSource === "unit" ? "Khusus unit" : selected.avgUsedSource === "kategori" ? "Kategori" : "Belum ada"}</dd></div>
        <div className="col-span-2 min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><dt className="truncate text-muted">Keterangan</dt><dd className="break-words font-semibold" title={selected.status}>{selected.status}</dd></div>
      </dl>
      <UnitSpoHistory cn={selected.cn} />
      <p className="border-t border-line pt-3 text-xs leading-relaxed text-muted">HM terakhir dari catatan terbaru. HM/hari catatan perlu 2 update berjarak 7 hari; jadwal memakai HM/hari unit/kategori.</p>
    </div>
  );
  if (!wide) {
    return (
      <Modal open title={title} description={description} onClose={onClose}>
        {content}
        {footer}
      </Modal>
    );
  }
  return (
    <Dialog open onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className="w-[calc(100vw-1rem)] min-w-0 max-h-[90dvh] sm:max-w-[60rem]">
        <DialogHeader>
          <DialogTitle className="min-w-0 break-words">{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <DialogBody className="min-w-0 overflow-x-hidden">{content}</DialogBody>
        {footer}
      </DialogContent>
    </Dialog>
  );
}

function OfflineEntry(){
  const admin=useIsAdmin();
  return admin?<a className="work-btn" href="/hm-offline/index.html" target="_blank" rel="noopener">Form offline ↗</a>:null;
}
