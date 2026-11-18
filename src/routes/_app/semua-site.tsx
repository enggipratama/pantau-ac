import { Building2 as PageIcon } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { pageTitle } from "@/lib/page-title";
import { TableFrame } from "@/components/data-table";
import { Alert } from "@/components/alert";
import { getCompare, type CompareRow } from "@/lib/session-api";
import { tableClass, tdClass, tdFirstClass, tdNumClass, thClass, thFirstClass, trClass } from "@/lib/table-style";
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
      <TableFrame label="Perbandingan per site" total={rows.length} shown={rows.length} noun="site">
          <table className={`${tableClass} min-w-[40rem]`}>
            <thead>
              <tr>
                <th className={thFirstClass}>Site</th>
                <th className={`${thClass} text-right`}>Unit</th>
                <th className={`${thClass} text-right`}>Komponen aktif</th>
                <th className={`${thClass} text-right`}>Aman</th>
                <th className={`${thClass} text-right`}>Siapkan part</th>
                <th className={`${thClass} text-right`}>Segera siapkan</th>
                <th className={`${thClass} text-right`}>Lewat jadwal</th>
                <th className={`${thClass} text-right`}>Jatuh tempo sebulan</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.kode} className={trClass}>
                  <td className={`${tdFirstClass} font-medium`}>{r.nama}</td>
                  <td className={tdNumClass}>{n(r.units)}</td>
                  <td className={tdNumClass}>{n(r.partAktif)}</td>
                  <td className={tdNumClass}>{n(r.aman)}</td>
                  <td className={tdNumClass}>{n(r.prepare)}</td>
                  <td className={tdNumClass}>{n(r.urgent)}</td>
                  <td className={tdNumClass}>{n(r.overdue)}</td>
                  <td className={tdNumClass}>{n(r.urgent + r.overdue)}</td>
                </tr>
              ))}
              {rows.length > 1 ? (
                <tr className="bg-soft font-semibold">
                  <td className={`${tdFirstClass} bg-soft`}>Total</td>
                  <td className={tdNumClass}>{n(total.units)}</td>
                  <td className={tdNumClass}>{n(total.partAktif)}</td>
                  <td className={tdNumClass}>{n(total.aman)}</td>
                  <td className={tdNumClass}>{n(total.prepare)}</td>
                  <td className={tdNumClass}>{n(total.urgent)}</td>
                  <td className={tdNumClass}>{n(total.overdue)}</td>
                  <td className={tdNumClass}>{n(total.urgent + total.overdue)}</td>
                </tr>
              ) : null}
              {rows.length === 0 ? (
                <tr>
                  <td className={tdClass} colSpan={8}>
                    Belum ada site aktif.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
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
