import { BentoGrid } from "@/components/ui/bento-grid";
import { PageControls } from "@/components/ui/page-controls";
import { HeaderChip, PageHeader } from "@/components/page-header";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { useMemo, useState } from "react";
import { ChevronRight, Building2 as PageIcon, CircleCheck, CircleDashed, Clock, Gauge, Layers3, OctagonX, RotateCcw, Search, ShieldCheck, SlidersHorizontal, TriangleAlert, X } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { pageTitle } from "@/lib/page-title";
import { Alert } from "@/components/alert";
import { ChipRow, Modal, Picker, Toolbar } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { btnSecondary } from "@/lib/button-style";
import { getCompare, type CompareRow } from "@/lib/session-api";
import { authErrorKind } from "@/lib/app-auth";

/** Compare site totals, read-only. Server-side permissions and calculations are unchanged. */
export const Route = createFileRoute("/_app/semua-site")({
  head: ({ matches }) => pageTitle(matches, "Semua site"),
  loader: async () => getCompare(),
  errorComponent: ({ error }) => (
    <Alert tone="danger" title="Tidak bisa dibuka">
      {authErrorKind(error) === "forbidden" ? "Super admin / akun Semua site saja." : "Data tidak termuat — muat ulang."}
    </Alert>
  ),
  component: CompareSites,
});

const n = (v: number) => v.toLocaleString("id-ID");
type SiteStatus = "semua" | "tindakan" | "overdue";
type SiteSort = "tindakan" | "nama" | "unit";
const needsAction = (row: CompareRow) => row.urgent + row.overdue;

/** Badge kartu mengikuti status terburuk yang benar-benar ada, bukan hanya Segera+Lewat.
 * Site tanpa part dengan status tampil "Belum ada data" netral, bukan Aman hijau. */
function worstStatus(row: CompareRow) {
  if (row.aman + row.prepare + row.urgent + row.cekHm + row.overdue === 0) return { label: "Belum ada data", title: "Site ini belum ada part terpasang yang berstatus", className: "bg-soft text-muted", Icon: CircleDashed };
  if (row.overdue > 0) return { label: `${n(row.overdue)} capai target`, title: `${n(row.overdue)} part mencapai target HM`, className: "bg-danger-bg text-danger", Icon: OctagonX };
  if (row.urgent > 0) return { label: `${n(row.urgent)} segera`, title: `${n(row.urgent)} part segera disiapkan (sesuai batas site)`, className: "bg-s-urgent text-white", Icon: TriangleAlert };
  if (row.prepare > 0) return { label: `${n(row.prepare)} siapkan`, title: `${n(row.prepare)} part perlu disiapkan (sesuai batas site)`, className: "bg-s-prepare-bg text-s-prepare-ink", Icon: Clock };
  if (row.cekHm > 0) return { label: `${n(row.cekHm)} perbarui HM`, title: `${n(row.cekHm)} part perlu perbarui HM (HM lama)`, className: "bg-s-cekhm text-white", Icon: Gauge };
  return { label: `${n(row.aman)} jadwal jauh`, title: `${n(row.aman)} part perkiraan jadwal jauh`, className: "bg-ok-bg text-ok", Icon: CircleCheck };
}

function CompareSites() {
  const { rows } = Route.useLoaderData();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<SiteStatus>("semua");
  const [sort, setSort] = useState<SiteSort>("tindakan");
  const [selected, setSelected] = useState<CompareRow | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const total = useMemo(() => rows.reduce<Omit<CompareRow, "kode" | "nama">>(
    (acc, row) => ({
      units: acc.units + row.units,
      partAktif: acc.partAktif + row.partAktif,
      aman: acc.aman + row.aman,
      prepare: acc.prepare + row.prepare,
      urgent: acc.urgent + row.urgent,
      overdue: acc.overdue + row.overdue,
      cekHm: acc.cekHm + row.cekHm,
      bulanDepan: acc.bulanDepan + row.bulanDepan,
    }),
    { units: 0, partAktif: 0, aman: 0, prepare: 0, urgent: 0, overdue: 0, cekHm: 0, bulanDepan: 0 },
  ), [rows]);

  const filtered = useMemo(() => rows.filter((row) => {
    const text = query.trim().toLocaleLowerCase("id-ID");
    if (text && !(`${row.kode} ${row.nama}`).toLocaleLowerCase("id-ID").includes(text)) return false;
    if (status === "tindakan" && needsAction(row) === 0) return false;
    if (status === "overdue" && row.overdue === 0) return false;
    return true;
  }).sort((a, b) => {
    if (sort === "nama") return a.nama.localeCompare(b.nama, "id");
    if (sort === "unit") return b.units - a.units || a.nama.localeCompare(b.nama, "id");
    return needsAction(b) - needsAction(a) || a.nama.localeCompare(b.nama, "id");
  }), [rows, query, status, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = filtered.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, filtered.length);
  const visible = filtered.slice(start ? start - 1 : 0, end);

  const reset = () => { setQuery(""); setStatus("semua"); setSort("tindakan"); setPage(1); };

  return (
    <div className="min-w-0 space-y-2">
      <PageHeader icon={PageIcon} title="Semua site"
        description="Ringkasan kondisi part per site."
        actions={<>
          <HeaderChip><strong className="font-semibold tabular-nums text-ink">{n(rows.length)}</strong> site · <strong className="font-semibold tabular-nums text-ink">{n(total.units)}</strong> unit · <strong className="font-semibold tabular-nums text-ink">{n(total.partAktif)}</strong> part terpasang</HeaderChip>
        </>} />

      <div className="min-w-0 space-y-1.5">
        <p className="text-xs text-muted">Ringkasan seluruh site, sebelum filter pencarian.</p>
        <BentoGrid role="group" aria-label="Ringkasan seluruh site" className="status-kpi-grid gap-2">
          <Stat label="Jadwal jauh" value={n(total.aman)} unit="part" hint="Jadwal ganti masih jauh" icon={CircleCheck} tone="ok" />
          <Stat label="Siapkan part" value={n(total.prepare)} unit="part" hint="Sesuai aturan site" icon={Clock} tone="prepare" />
          <Stat label="Segera siapkan part" value={n(total.urgent)} unit="part" hint="Sesuai aturan site" icon={TriangleAlert} tone="urgent" />
          <Stat label="Perbarui HM" value={n(total.cekHm)} unit="part" hint="Perkiraan lewat, HM lama" icon={Gauge} tone="hm" />
          <Stat label="Target HM tercapai" value={n(total.overdue)} unit="part" hint="Umur mencapai target" icon={OctagonX} tone="danger" />
        </BentoGrid>
        <p className="text-xs tabular-nums text-ink/75">{n(total.aman + total.prepare + total.urgent + total.cekHm + total.overdue)}/{n(total.partAktif)} part dengan status{total.partAktif > total.aman + total.prepare + total.urgent + total.cekHm + total.overdue ? ` · ${n(total.partAktif-total.aman-total.prepare-total.urgent-total.cekHm-total.overdue)} status belum dihitung` : ""}</p>
      </div>

      <section aria-label="Filter semua site" className="sticky top-[6.75rem] shadow-[0_8px_16px_-12px_rgb(0_0_0/0.35)] z-30 min-w-0 rounded-2xl border border-line bg-card p-2.5 sm:p-3 md:top-[3.75rem] lg:static">
        <Toolbar
          search={
            <label className="block min-w-0">
              <span className="mb-1 block text-[13px] font-medium text-ink">Cari site</span>
              <span className="relative block min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <Input type="search" className="w-full pl-9" placeholder="Nama atau kode site" value={query}
                  onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
              </span>
            </label>
          }
          filters={<>
            <div className="min-w-0">
              <Picker label="Kondisi site" value={status} placeholder="Semua status"
                options={[{ value: "semua", label: "Semua status" }, { value: "tindakan", label: "Ada prioritas segera" }, { value: "overdue", label: "Target HM tercapai" }]}
                onChange={(value) => { setStatus(value as SiteStatus); setPage(1); }} />
            </div>
            <div className="min-w-0">
              <Picker label="Urutkan" value={sort} placeholder="Prioritas segera terbanyak"
                options={[{ value: "tindakan", label: "Prioritas segera terbanyak" }, { value: "nama", label: "Nama site" }, { value: "unit", label: "Unit terbanyak" }]}
                onChange={(value) => { setSort(value as SiteSort); setPage(1); }} />
            </div>
          </>}
          actions={(query.trim() || status!=="semua" || sort!=="tindakan") ?
            <div className="flex min-w-0 flex-col">
              <span aria-hidden="true" className="mb-1 invisible block text-[13px] font-medium">Aksi</span>
              <button type="button" aria-label="Atur ulang filter" title="Atur ulang filter" className={`${btnSecondary} w-full min-w-0 justify-center`} onClick={reset}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Atur ulang
              </button>
            </div> : null
          } />
        {query.trim() || status !== "semua" || sort !== "tindakan" ? (
          <ChipRow className="mt-1.5 border-t border-line pt-1.5" label="Filter semua site yang aktif">
            {query.trim() ? (
              <button type="button" className="inline-flex min-h-9 max-w-full items-center gap-1.5 truncate rounded-md border border-steel bg-soft px-1.5 text-[11px] font-semibold text-steel"
                aria-label={`Hapus pencarian ${query.trim()}`} onClick={() => { setQuery(""); setPage(1); }}>
                <span className="truncate">Cari: {query.trim()}</span> <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            ) : null}
            {status !== "semua" ? (
              <button type="button" className="inline-flex min-h-9 max-w-full items-center gap-1.5 truncate rounded-md border border-steel bg-soft px-1.5 text-[11px] font-semibold text-steel"
                aria-label="Hapus filter status" onClick={() => { setStatus("semua"); setPage(1); }}>
                <span className="truncate">Status: {status === "tindakan" ? "Ada prioritas segera" : "Target HM tercapai"}</span> <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            ) : null}
            {sort !== "tindakan" ? (
              <button type="button" className="inline-flex min-h-9 max-w-full items-center gap-1.5 truncate rounded-md border border-steel bg-soft px-1.5 text-[11px] font-semibold text-steel"
                aria-label="Hapus urutan" onClick={() => { setSort("tindakan"); setPage(1); }}>
                <span className="truncate">Urut: {sort === "nama" ? "Nama" : "Unit"}</span> <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            ) : null}
          </ChipRow>
        ) : null}
      </section>

      <section aria-label="Perbandingan per site" className="min-w-0 space-y-2">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-ink sm:text-base">
              <SlidersHorizontal className="h-4 w-4 text-steel" aria-hidden="true" /> Perbandingan site
            </h2>
            <p className="mt-0.5 text-xs tabular-nums text-muted">{n(filtered.length)} dari {n(rows.length)} site</p>
          </div>
          <Badge tone="info"><ShieldCheck aria-hidden="true" />Lihat saja</Badge>
        </div>

        {visible.length ? (
          <div className={`site-comparison-grid grid min-w-0 items-stretch gap-2 ${visible.length===1?"site-single":visible.length===2?"sm:grid-cols-2":"sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"}`}>
            {visible.map((row) => (
              <article key={row.kode} className="relative flex h-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl border border-line bg-card transition-colors hover:border-steel/50 focus-within:border-steel"><button type="button" aria-haspopup="dialog" aria-label={`Lihat semua indikator ${row.nama}`} onClick={() => setSelected(row)} className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" />
                <header className="pointer-events-none relative z-[1] flex min-w-0 items-start justify-between gap-2 border-b border-line px-2.5 py-1.5 sm:px-3">
                  <div className="min-w-0 flex-1">
                    <h3 title={row.nama} className="line-clamp-2 hyphens-none text-[15px] font-semibold leading-snug text-ink [overflow-wrap:normal] [word-break:normal]">{row.nama}</h3>
                    <p title={row.kode} className="mt-0.5 break-words font-mono text-[11px] text-muted">{row.kode}</p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1"><SiteBadge row={row} /><ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" /></span>
                </header>
                <dl className="pointer-events-none relative z-[1] mx-2.5 mb-2.5 mt-auto min-w-0 divide-y divide-line overflow-hidden rounded-xl border border-line bg-soft/50 sm:mx-3 sm:mb-3">
                  <div className="grid grid-cols-2 divide-x divide-line">
                    <Metric label="Unit" value={n(row.units)} />
                    <Metric label="Part terpasang" value={n(row.partAktif)} />
                  </div>
                  {row.aman + row.prepare + row.urgent + row.cekHm + row.overdue === 0 ? (
                    <p className="px-2.5 py-1.5 text-xs leading-relaxed text-ink/75">Status part belum dapat dihitung.</p>
                  ) : (
                  <div className="grid grid-cols-5 divide-x divide-line text-xs">
                    <MetricMini label="Jadwal jauh" value={row.aman} color="text-ok" />
                    <MetricMini label="Siapkan" value={row.prepare} color="text-prepare" />
                    <MetricMini label="Segera" value={row.urgent} color="text-s-urgent" />
                    <MetricMini label="Perbarui HM" value={row.cekHm} color="text-s-cekhm" />
                    <MetricMini label="Target HM tercapai" value={row.overdue} color="text-danger" />
                  </div>
                  )}
                  {row.partAktif > row.aman+row.prepare+row.urgent+row.cekHm+row.overdue ? <p className="px-2.5 py-1 text-[11px] text-muted">{n(row.partAktif-row.aman-row.prepare-row.urgent-row.cekHm-row.overdue)} part status belum dihitung</p> : null}
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-dashed border-line bg-card p-2.5 text-center sm:p-3">
            <Search className="h-5 w-5 text-muted" aria-hidden="true" />
            <p className="text-sm font-medium text-ink">{rows.length ? "0 site sesuai filter." : "Belum ada site aktif."}</p>
            {rows.length ? <>
              <p className="text-xs text-muted">Ubah kata cari atau filter.</p>
              <button type="button" aria-label="Atur ulang filter" className={`${btnSecondary} mt-1 w-full justify-center sm:w-auto`} onClick={reset}>
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" /> Atur ulang
              </button>
            </> : null}
          </div>
        )}

        {(pageCount > 1 || filtered.length > 10 || perPage !== 10) ? (
          <div className="flex min-w-0 flex-col gap-1.5 rounded-2xl border border-line bg-card p-2.5 sm:flex-row sm:items-center sm:justify-between sm:p-3">
            <p className="text-xs tabular-nums text-muted" aria-live="polite">{n(start)}–{n(end)} dari {n(filtered.length)} site</p>
            <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} sizes={[10, 20, 50]} noun="Site"
              onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
          </div>
        ) : null}
      </section>

      <Modal open={selected !== null} size="lg" title={selected ? `Indikator · ${selected.nama}` : "Indikator site"}
        description={selected ? `${selected.kode} · Lihat saja` : undefined}
        onClose={() => setSelected(null)}>
        {selected ? (
          <div className="space-y-2">
            <dl className="grid min-w-0 grid-cols-2 gap-1.5 sm:grid-cols-3">
              {([
                ["Unit", selected.units, "text-ink"],
                ["Part terpasang", selected.partAktif, "text-steel"],
                ["Jadwal jauh", selected.aman, selected.aman ? "text-ok" : "text-muted"],
                ["Siapkan part", selected.prepare, selected.prepare ? "text-prepare" : "text-muted"],
                ["Segera siapkan part", selected.urgent, selected.urgent ? "text-s-urgent" : "text-muted"],
                ["Perbarui HM", selected.cekHm, selected.cekHm ? "text-s-cekhm" : "text-muted"],
                ["Target HM tercapai", selected.overdue, selected.overdue ? "text-danger" : "text-muted"],
                ["Jadwal ganti bulan depan", selected.bulanDepan, "text-ink"],
              ] as [string, number, string][]).map(([label, value, color]) => (
                <div key={label} className="fact-tile">
                  <dt>{label}</dt>
                  <dd className={color} title={`${n(value)} ${label === "Unit" ? "unit" : "part"}`}>{n(value)} <span className="text-[11px] font-normal text-muted">{label === "Unit" ? "unit" : "part"}</span></dd>
                </div>
              ))}
            </dl>
            {selected.aman + selected.prepare + selected.urgent + selected.cekHm + selected.overdue === 0 ? <p className="text-xs leading-relaxed text-ink/75">Status part belum dapat dihitung.</p> : <p className="text-xs leading-relaxed text-ink/75">{n(selected.aman + selected.prepare + selected.urgent + selected.cekHm + selected.overdue)}/{n(selected.partAktif)} part dengan status. Ubah data lewat site di header.</p>}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function SiteBadge({ row }: { row: CompareRow }) {
  const { label, title, className, Icon } = worstStatus(row);
  return (
    <span title={title} aria-label={title} className={`inline-flex h-[20px] min-w-0 max-w-full items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0 text-[11px] font-semibold leading-none tabular-nums ${className}`}>
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" /><span className="truncate">{label}</span>
    </span>
  );
}
function Stat({ label, value, unit, hint, icon, tone }: { label: string; value: string; unit: string; hint: string; icon: typeof Layers3; tone: KpiTone }) {
  return <KpiCard label={label} value={value} unit={unit} hint={hint} icon={icon} tone={tone} />;
}
function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 px-2.5 py-1.5"><dt className="text-[11px] leading-tight text-muted">{label}</dt><dd className="mt-0.5 break-words text-[13px] font-semibold leading-snug tabular-nums text-ink" title={`${value} ${label === "Unit" ? "unit" : "part"}`}>{value} <span className="text-[11px] font-normal text-muted">{label === "Unit" ? "unit" : "part"}</span></dd></div>;
}
function MetricMini({ label, value, color }: { label: string; value: number; color: string }) {
  return <div className="flex min-w-0 flex-col px-1 py-1.5 text-center"><dt className="flex min-h-7 items-start justify-center hyphens-none text-[11px] leading-tight text-muted [overflow-wrap:normal] [word-break:normal]" title={`${label} (part)`}>{label}</dt><dd className={`mt-auto whitespace-nowrap text-[13px] font-semibold leading-snug tabular-nums ${value ? color : "text-muted"}`} title={`${n(value)} part ${label.toLowerCase()}`}>{n(value)}</dd></div>;
}
