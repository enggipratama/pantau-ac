import { BentoGrid } from "@/components/ui/bento-grid";
import { RowAction } from "@/components/row-action";
import { PageControls } from "@/components/ui/page-controls";
import { PageHeader } from "@/components/page-header";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { useMemo, useState } from "react";
import { Activity, AlertTriangle, Building2 as PageIcon, CircleCheck, Clock, Layers3, OctagonX, RotateCcw, Search, ShieldCheck, SlidersHorizontal, TriangleAlert, Wrench, X } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { pageTitle } from "@/lib/page-title";
import { Alert } from "@/components/alert";
import { CardActions, ChipRow, Modal, Picker, Toolbar } from "@/components/ui";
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
      {authErrorKind(error) === "forbidden" ? "Halaman ini hanya untuk super admin dan akun Semua site (lihat saja)." : "Data tidak termuat. Muat ulang halaman."}
    </Alert>
  ),
  component: CompareSites,
});

const n = (v: number) => v.toLocaleString("id-ID");
type SiteStatus = "semua" | "tindakan" | "overdue";
type SiteSort = "tindakan" | "nama" | "unit";
const needsAction = (row: CompareRow) => row.urgent + row.overdue;

/** Badge kartu mengikuti status terburuk yang benar-benar ada, bukan hanya Segera+Lewat. */
function worstStatus(row: CompareRow) {
  if (row.overdue > 0) return { label: `${n(row.overdue)} Lewat`, title: `${n(row.overdue)} part lewat jadwal`, className: "bg-danger-bg text-danger", Icon: OctagonX };
  if (row.urgent > 0) return { label: `${n(row.urgent)} Segera`, title: `${n(row.urgent)} part segera disiapkan`, className: "bg-s-urgent text-white", Icon: TriangleAlert };
  if (row.prepare > 0) return { label: `${n(row.prepare)} Siapkan`, title: `${n(row.prepare)} part perlu disiapkan`, className: "bg-s-prepare-bg text-s-prepare-ink", Icon: Clock };
  return { label: row.aman > 0 ? `${n(row.aman)} Aman` : "Aman", title: row.aman > 0 ? `${n(row.aman)} part aman` : "Aman", className: "bg-ok-bg text-ok", Icon: CircleCheck };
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
      bulanDepan: acc.bulanDepan + row.bulanDepan,
    }),
    { units: 0, partAktif: 0, aman: 0, prepare: 0, urgent: 0, overdue: 0, bulanDepan: 0 },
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
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <PageHeader icon={PageIcon} eyebrow="Semua site" title="Semua site"
        description={<>Ringkasan lintas site, hanya lihat · {n(rows.length)} site.</>} />

      <BentoGrid role="group" aria-label="Ringkasan seluruh site" className="gap-2">
        <Stat label="Unit" value={n(total.units)} hint="Total unit di seluruh site" icon={Layers3} tone="steel" />
        <Stat label="Aktif" value={n(total.partAktif)} hint="Part aktif yang masih terpasang" icon={Wrench} tone="ok" />
        <Stat label="Tindakan" value={n(total.urgent + total.overdue)} hint="Perlu tindakan: segera + lewat" icon={Activity} tone="prepare" />
        <Stat label="Lewat" value={n(total.overdue)} hint="Part lewat jadwal di seluruh site" icon={AlertTriangle} tone="danger" />
      </BentoGrid>

      <section aria-label="Filter semua site" className="sticky top-16 z-30 min-w-0 rounded-2xl border border-line bg-card p-2 shadow-sm lg:top-[53px]">
        <Toolbar
          search={
            <label className="block min-w-0">
              <span className="mb-0.5 block text-xs font-medium text-muted">Cari</span>
              <span className="relative block min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <Input type="search" className="w-full pl-9" placeholder="Nama atau kode site" value={query}
                  onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
              </span>
            </label>
          }
          filters={<>
            <div className="min-w-0">
              <Picker label="Status" value={status} placeholder="Semua"
                options={[{ value: "semua", label: "Semua" }, { value: "tindakan", label: "Tindakan" }, { value: "overdue", label: "Lewat" }]}
                onChange={(value) => { setStatus(value as SiteStatus); setPage(1); }} />
            </div>
            <div className="min-w-0">
              <Picker label="Urutkan" value={sort} placeholder="Tindakan"
                options={[{ value: "tindakan", label: "Tindakan" }, { value: "nama", label: "Nama" }, { value: "unit", label: "Unit" }]}
                onChange={(value) => { setSort(value as SiteSort); setPage(1); }} />
            </div>
          </>}
          actions={
            <div className="min-w-0 self-end">
              <button type="button" aria-label="Atur ulang filter" title="Atur ulang filter" className={`${btnSecondary} min-h-10 w-auto min-w-0 shrink-0 justify-center gap-1.5 px-3`} onClick={reset}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset
              </button>
            </div>
          } />
        {query.trim() || status !== "semua" || sort !== "tindakan" ? (
          <ChipRow className="mt-2 border-t border-line pt-2.5" label="Filter semua site yang aktif">
            {query.trim() ? (
              <button type="button" className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border border-steel bg-soft px-2.5 text-xs font-semibold text-steel lg:min-h-10"
                aria-label={`Hapus pencarian ${query.trim()}`} onClick={() => { setQuery(""); setPage(1); }}>
                <span className="break-words text-left">Cari: {query.trim()}</span> <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            ) : null}
            {status !== "semua" ? (
              <button type="button" className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border border-steel bg-soft px-2.5 text-xs font-semibold text-steel lg:min-h-10"
                aria-label="Hapus filter status" onClick={() => { setStatus("semua"); setPage(1); }}>
                <span className="break-words text-left">Status: {status === "tindakan" ? "Tindakan" : "Lewat"}</span> <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            ) : null}
            {sort !== "tindakan" ? (
              <button type="button" className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border border-steel bg-soft px-2.5 text-xs font-semibold text-steel lg:min-h-10"
                aria-label="Hapus urutan" onClick={() => { setSort("tindakan"); setPage(1); }}>
                <span className="break-words text-left">Urutkan: {sort === "nama" ? "Nama" : "Unit"}</span> <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            ) : null}
          </ChipRow>
        ) : null}
      </section>

      <section aria-label="Perbandingan per site" className="min-w-0 space-y-3">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-ink sm:text-base">
              <SlidersHorizontal className="h-4 w-4 text-steel" aria-hidden="true" /> Perbandingan
            </h2>
            <p className="mt-0.5 text-xs tabular-nums text-muted">{n(filtered.length)} hasil</p>
          </div>
          <span title="Lihat saja" className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-2.5 text-xs text-muted">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-steel" aria-hidden="true" /> Lihat
          </span>
        </div>

        {visible.length ? (
          <div className="grid min-w-0 auto-rows-fr items-stretch gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 sm:max-lg:[&>*:last-child:nth-child(odd)]:col-span-2">
            {visible.map((row) => (
              <article key={row.kode} className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card">
                <header className="flex min-w-0 items-start justify-between gap-2 border-b border-line px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <h3 title={row.nama} className="break-words text-[15px] font-semibold leading-snug text-ink">{row.nama}</h3>
                    <p className="mt-0.5 break-words text-xs tabular-nums text-muted">{n(row.units)} unit · {n(row.partAktif)} aktif</p>
                  </div>
                  <SiteBadge row={row} />
                </header>
                <dl className="mx-3 my-2.5 grid min-w-0 auto-rows-fr grid-cols-3 overflow-hidden rounded-xl border border-line [&>*]:border-line [&>*:nth-child(-n+3)]:border-b [&>*:not(:nth-child(3n))]:border-r">
                  <Metric label="Unit" value={row.units} />
                  <Metric label="Aktif" value={row.partAktif} />
                  <Metric label="Aman" value={row.aman} color="text-ok" />
                  <Metric label="Siapkan" value={row.prepare} color="text-prepare" />
                  <Metric label="Segera" value={row.urgent} color="text-s-urgent" />
                  <Metric label="Lewat" value={row.overdue} color="text-danger" />
                </dl>
                <CardActions className="mt-auto">
                  <RowAction kind="view" onClick={() => setSelected(row)} aria-haspopup="dialog" aria-label={`Lihat semua indikator ${row.nama}`} />
                </CardActions>
              </article>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-card px-3 py-6 text-center">
            <Search className="h-5 w-5 text-muted" aria-hidden="true" />
            <p className="text-sm font-medium text-ink">{rows.length ? "Tidak ada site yang cocok" : "Belum ada site aktif"}</p>
            {rows.length ? <>
              <p className="text-xs text-muted">Ubah kata cari atau filter.</p>
              <button type="button" aria-label="Atur ulang filter" className={`${btnSecondary} mt-1 min-h-10 w-auto justify-center px-3`} onClick={reset}>
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" /> Reset
              </button>
            </> : null}
          </div>
        )}

        {filtered.length ? (
          <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-line bg-card px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs tabular-nums text-muted" aria-live="polite">{n(start)}–{n(end)} dari {n(filtered.length)} site</p>
            <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} sizes={[10, 20, 50]} noun="Site"
              onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
          </div>
        ) : null}
      </section>

      <Modal open={selected !== null} size="lg" title={selected ? `Indikator · ${selected.nama}` : "Indikator site"}
        description={selected ? `${selected.nama} · Lihat saja` : undefined}
        onClose={() => setSelected(null)}>
        {selected ? (
          <div className="space-y-3">
            <dl className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4">
              {([
                ["Unit", selected.units, "text-ink"],
                ["Aktif", selected.partAktif, "text-steel"],
                ["Aman", selected.aman, selected.aman ? "text-ok" : "text-muted"],
                ["Siapkan", selected.prepare, selected.prepare ? "text-prepare" : "text-muted"],
                ["Segera", selected.urgent, selected.urgent ? "text-s-urgent" : "text-muted"],
                ["Lewat", selected.overdue, selected.overdue ? "text-danger" : "text-muted"],
                ["Bulan depan", selected.bulanDepan, "text-ink"],
                ["Tindakan", selected.urgent + selected.overdue, selected.urgent + selected.overdue ? "text-danger" : "text-muted"],
              ] as [string, number, string][]).map(([label, value, color]) => (
                <div key={label} className="flex min-w-0 flex-col rounded-xl bg-soft/50 px-3 py-2.5">
                  <dt className="text-[11px] leading-tight text-muted">{label}</dt>
                  <dd className={`mt-0.5 break-words text-lg font-bold leading-snug tabular-nums ${color}`} title={`${n(value)} ${label === "Unit" ? "unit" : "part"}`}>{n(value)} <span className="text-xs font-normal text-muted">{label === "Unit" ? "unit" : "part"}</span></dd>
                </div>
              ))}
            </dl>
            <p className="text-xs leading-relaxed text-muted">Untuk ubah data, pilih site di header.</p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function SiteBadge({ row }: { row: CompareRow }) {
  const { label, title, className, Icon } = worstStatus(row);
  return (
    <span title={title} aria-label={title} className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold tabular-nums ${className}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {label}
    </span>
  );
}
function Stat({ label, value, hint, icon, tone }: { label: string; value: string; hint: string; icon: typeof Layers3; tone: KpiTone }) {
  return <KpiCard label={label} value={value} unit={label === "Unit" ? "unit" : "part"} hint={hint} icon={icon} tone={tone} />;
}
function Metric({ label, value, color }: { label: string; value: number; color?: string }) {
  return <div className="min-w-0 px-2 py-2 text-center"><dt className="whitespace-nowrap text-[11px] leading-tight text-muted">{label}</dt><dd className={`mt-0.5 whitespace-nowrap text-sm font-bold leading-snug tabular-nums ${value && color ? color : "text-ink"}`} title={`${n(value)} ${label === "Unit" ? "unit" : "part"}`}>{n(value)}</dd></div>;
}
