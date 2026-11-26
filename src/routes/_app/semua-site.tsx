import { BentoGrid } from "@/components/ui/bento-grid";
import { HeaderChip, PageHeader } from "@/components/page-header";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { useMemo, useState } from "react";
import { Activity, AlertTriangle, Building2 as PageIcon, ChevronLeft, ChevronRight, Eye, Layers3, RotateCcw, Search, ShieldCheck, SlidersHorizontal, Wrench } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { pageTitle } from "@/lib/page-title";
import { Alert } from "@/components/alert";
import { Modal, Picker } from "@/components/ui";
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
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <PageHeader icon={PageIcon} eyebrow="Site management / Overview" title="Semua site"
        description={<>Ringkasan operasional lintas site. Data hanya-baca dan mengikuti angka pada masing-masing site.</>}
        actions={<>
          <HeaderChip><strong className="font-semibold tabular-nums text-ink">{n(rows.length)}</strong> site · Lihat saja</HeaderChip>
        </>} />

      <BentoGrid role="group" aria-label="Ringkasan seluruh site" className="grid-cols-2 gap-2.5 xl:gap-3">
        <Stat label="Total unit" value={n(total.units)} hint="Semua site" icon={Layers3} tone="steel" />
        <Stat label="Part aktif" value={n(total.partAktif)} hint="Masih terpasang" icon={Wrench} tone="ok" />
        <Stat label="Perlu tindakan" value={n(total.urgent + total.overdue)} hint="Segera + lewat jadwal" icon={Activity} tone="prepare" />
        <Stat label="Lewat jadwal" value={n(total.overdue)} hint="Seluruh site" icon={AlertTriangle} tone="danger" />
      </BentoGrid>

      <section aria-label="Filter semua site" className="min-w-0 rounded-2xl border border-line bg-card p-2.5 shadow-sm sm:p-3.5">
        <div className="flex min-w-0 flex-wrap items-end gap-2 sm:flex-nowrap">
          <label className="relative min-w-0 flex-[1_1_100%] sm:flex-[1_1_18rem]">
            <span className="sr-only">Cari site</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input type="search" className="w-full pl-9" placeholder="Cari nama atau kode site..." value={query}
              onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
          </label>
          <div className="min-w-0 flex-[1_1_10rem] sm:max-w-56">
            <Picker label="Status" value={status} placeholder="Semua status"
              options={[{ value: "semua", label: "Semua status" }, { value: "tindakan", label: "Perlu tindakan" }, { value: "overdue", label: "Lewat jadwal" }]}
              onChange={(value) => { setStatus(value as SiteStatus); setPage(1); }} />
          </div>
          <div className="min-w-0 flex-[1_1_9rem] sm:max-w-48">
            <Picker label="Urutkan" value={sort} placeholder="Perlu tindakan"
              options={[{ value: "tindakan", label: "Perlu tindakan" }, { value: "nama", label: "Nama site" }, { value: "unit", label: "Unit terbanyak" }]}
              onChange={(value) => { setSort(value as SiteSort); setPage(1); }} />
          </div>
          <button type="button" className={`${btnSecondary} min-w-0 shrink-0 px-2.5`} aria-label="Reset filter" title="Reset filter" onClick={reset}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      <section aria-label="Perbandingan per site" className="min-w-0 space-y-3">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base">
              <SlidersHorizontal className="h-4 w-4 text-steel" aria-hidden="true" /> Perbandingan site
            </h2>
            <p className="mt-0.5 text-xs text-muted">{n(filtered.length)} hasil · Ringkasan per site</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-soft px-2.5 py-1.5 text-[11px] text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-steel" aria-hidden="true" /> Hanya lihat
          </span>
        </div>

        {visible.length ? (
          <div className="grid min-w-0 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((row) => (
              <article key={row.kode} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-2 px-3.5 pt-3.5 sm:px-4 sm:pt-4">
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words text-sm font-bold text-ink sm:text-base">{row.nama}</h3>
                    <p className="mt-0.5 font-mono text-[11px] text-muted">{row.kode}</p>
                  </div>
                  {needsAction(row) ? <span className="rounded-lg bg-amber-bg px-2 py-1 text-[11px] font-semibold tabular-nums text-amber">{n(needsAction(row))} tindakan</span>
                    : <span className="rounded-lg bg-ok-bg px-2 py-1 text-[11px] font-semibold text-ok">Aman</span>}
                </div>
                <div className="mx-3.5 mt-3 grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-soft/40 sm:mx-4">
                  <Metric label="Unit" value={n(row.units)} />
                  <Metric label="Part aktif" value={n(row.partAktif)} />
                </div>
                <div className="grid grid-cols-3 gap-2 px-3.5 py-3 text-xs sm:px-4">
                  <MetricMini label="Lewat jadwal" value={n(row.overdue)} color="text-danger" />
                  <MetricMini label="Segera" value={n(row.urgent)} color="text-amber" />
                  <MetricMini label="Aman" value={n(row.aman)} color="text-ok" />
                </div>
                <div className="mt-auto border-t border-line p-2.5 sm:p-3">
                  <button type="button" className={`${btnSecondary} w-full min-w-0 justify-center gap-2 text-xs sm:text-sm`} onClick={() => setSelected(row)} aria-haspopup="dialog">
                    <Eye className="h-4 w-4" aria-hidden="true" /> Lihat semua indikator
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-line bg-card px-4 py-8 text-center text-sm text-muted">
            {rows.length ? "Tidak ada site yang cocok dengan filter." : "Belum ada site aktif."}
          </p>
        )}

        {filtered.length > perPage ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-3 py-3 shadow-sm sm:px-4">
            <p className="text-xs tabular-nums text-muted">{n(start)}–{n(end)} dari {n(filtered.length)} site</p>
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted">
                <span className="sr-only">Site per halaman</span>
                <select aria-label="Site per halaman" className="h-9 rounded-lg border border-line bg-card px-2 text-xs text-ink"
                  value={perPage} onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}>
                  <option value={5}>5</option><option value={10}>10</option><option value={20}>20</option>
                </select>
              </label>
              <button type="button" aria-label="Halaman sebelumnya" disabled={currentPage === 1} onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-steel disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              <span className="min-w-12 text-center text-xs font-semibold tabular-nums">{currentPage} / {pageCount}</span>
              <button type="button" aria-label="Halaman selanjutnya" disabled={currentPage === pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-steel disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        ) : null}
      </section>

      <Modal open={selected !== null} size="lg" title={selected ? `Indikator · ${selected.nama}` : "Indikator site"}
        description={selected ? `Kode site: ${selected.kode} · Ringkasan hanya-baca` : undefined}
        onClose={() => setSelected(null)}>
        {selected ? (
          <div className="space-y-3">
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {([
                ["Unit", selected.units],
                ["Part aktif", selected.partAktif],
                ["Aman", selected.aman],
                ["Siapkan part", selected.prepare],
                ["Segera siapkan", selected.urgent],
                ["Lewat jadwal", selected.overdue],
                ["Jatuh tempo sebulan", selected.urgent + selected.overdue],
                ["Bulan depan", selected.bulanDepan],
              ] as [string, number][]).map(([label, value]) => (
                <div key={label} className="min-w-0 rounded-xl border border-line bg-soft/40 p-3">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="mt-1 text-lg font-bold tabular-nums text-ink">{n(value)} <span className="text-xs font-normal text-muted">{label === "Unit" ? "unit" : "part"}</span></dd>
                </div>
              ))}
            </dl>
            <p className="text-xs leading-relaxed text-muted">Angka diambil dari data site masing-masing. Untuk mencatat atau mengubah data, pilih site terkait pada pemilih site di header.</p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function Stat({ label, value, hint, icon, tone }: { label: string; value: string; hint: string; icon: typeof Layers3; tone: KpiTone }) {
  return <KpiCard label={label} value={value} unit={label === "Total unit" ? "unit" : "part"} hint={hint} icon={icon} tone={tone} />;
}
function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 px-3 py-2"><dt className="text-[11px] text-muted">{label}</dt><dd className="mt-1 text-sm font-bold tabular-nums text-ink">{value} <span className="text-[10px] font-normal text-muted">{label === "Unit" ? "unit" : "part"}</span></dd></div>;
}
function MetricMini({ label, value, color }: { label: string; value: string; color: string }) {
  return <div className="min-w-0"><dt className="text-[10px] leading-tight text-muted">{label}</dt><dd className={`mt-1 text-sm font-semibold tabular-nums ${color}`}>{value} <span className="text-[10px] font-normal">part</span></dd></div>;
}
