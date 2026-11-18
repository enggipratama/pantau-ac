import { Building2 as PageIcon } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { pageTitle } from "@/lib/page-title";
import { TableFrame } from "@/components/data-table";
import { Alert } from "@/components/alert";
import { getCompare, type CompareRow } from "@/lib/session-api";
import { authErrorKind } from "@/lib/app-auth";

/**
 * "Semua site": every site side by side, read-only (super admin and
 * "Semua site (lihat saja)"). The server refuses everyone else (403). Each
 * site's numbers come from the same per-site engine run as its own pages, so
 * per-site Excel parity is untouched; the total row only adds them up.
 */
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

function CompareSites() {
  const { rows } = Route.useLoaderData();
  const total = rows.reduce<Omit<CompareRow, "kode" | "nama">>(
    (acc, r) => ({
      units: acc.units + r.units,
      partAktif: acc.partAktif + r.partAktif,
      aman: acc.aman + r.aman,
      prepare: acc.prepare + r.prepare,
      urgent: acc.urgent + r.urgent,
      overdue: acc.overdue + r.overdue,
      bulanDepan: acc.bulanDepan + r.bulanDepan,
    }),
    { units: 0, partAktif: 0, aman: 0, prepare: 0, urgent: 0, overdue: 0, bulanDepan: 0 },
  );
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-steel"><PageIcon className="h-4 w-4" aria-hidden="true" /> Site management / Overview</p>
        <h1 className="text-2xl font-semibold">Semua site</h1>
        <p className="text-sm text-pretty text-muted">Lihat saja. Angka tiap site sama dengan halaman Hari ini di site itu. Untuk mencatat, pilih satu site di atas.</p>
      </div>
      <section className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="Total semua site">
        <Stat label="Jatuh tempo sebulan" value={n(total.urgent + total.overdue)} tone="text-amber" />
        <Stat label="Lewat jadwal" value={n(total.overdue)} tone="text-danger" />
        <Stat label="Komponen aktif" value={n(total.partAktif)} />
        <Stat label="Unit" value={n(total.units)} />
      </section>
      <TableFrame label="Perbandingan per site" total={rows.length} shown={rows.length} noun="site" maxHeight="">
        <ul className="grid min-w-0 gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => (
            <li key={r.kode} className="min-w-0 rounded-xl border border-line bg-card p-3">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-bold text-ink">{r.nama}</p>
                  <p className="text-xs text-muted">{n(r.units)} unit · {n(r.partAktif)} komponen aktif</p>
                </div>
                <span className="shrink-0 rounded-lg bg-soft px-2 py-1 text-xs font-bold text-steel">{n(r.urgent + r.overdue)} perlu tindakan</span>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                <div><dt className="text-muted">Lewat jadwal</dt><dd className="font-semibold tabular-nums text-danger">{n(r.overdue)}</dd></div>
                <div><dt className="text-muted">Segera</dt><dd className="font-semibold tabular-nums">{n(r.urgent)}</dd></div>
                <div><dt className="text-muted">Aman</dt><dd className="font-semibold tabular-nums">{n(r.aman)}</dd></div>
              </dl>
              <details className="group mt-3 rounded-lg border border-line bg-soft/40">
                <summary className="flex min-h-9 cursor-pointer items-center justify-between gap-2 px-3 text-xs font-semibold text-steel">Semua indikator <span className="text-muted group-open:rotate-180">⌄</span></summary>
                <dl className="grid grid-cols-2 gap-3 border-t border-line p-3 text-xs">
                  <div><dt className="text-muted">Unit</dt><dd>{n(r.units)}</dd></div>
                  <div><dt className="text-muted">Komponen aktif</dt><dd>{n(r.partAktif)}</dd></div>
                  <div><dt className="text-muted">Aman</dt><dd>{n(r.aman)}</dd></div>
                  <div><dt className="text-muted">Siapkan part</dt><dd>{n(r.prepare)}</dd></div>
                  <div><dt className="text-muted">Segera siapkan</dt><dd>{n(r.urgent)}</dd></div>
                  <div><dt className="text-muted">Lewat jadwal</dt><dd>{n(r.overdue)}</dd></div>
                  <div><dt className="text-muted">Jatuh tempo sebulan</dt><dd>{n(r.urgent + r.overdue)}</dd></div>
                </dl>
              </details>
            </li>
          ))}
          {rows.length === 0 ? <li className="text-sm text-muted">Belum ada site aktif.</li> : null}
        </ul>
        {rows.length > 1 ? <div className="border-t border-line bg-soft/40 px-4 py-3 text-sm font-semibold text-ink">Total: {n(total.units)} unit · {n(total.partAktif)} komponen aktif · {n(total.urgent + total.overdue)} perlu tindakan</div> : null}
      </TableFrame>
    </div>
  );
}

function Stat({ label, value, tone = "text-ink" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-3 py-2.5">
      <p className="text-xs text-muted">{label}</p>
      <p className={`text-xl font-medium tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}
