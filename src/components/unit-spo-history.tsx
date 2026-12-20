import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatHm } from "@/lib/format";
import { useSnapshot } from "@/lib/role";

/**
 * Histori SPO pergantian part satu unit, urut terbaru.
 * Hitungan sama persis dengan Riwayat pergantian (monitoring.tsx):
 * lifetime = HM ganti ini - HM ganti sebelumnya untuk unit+part yang sama
 * (null bila tanggal sama / HM kosong / HM mundur), SPO = SPO master saat
 * ini, pencapaian = lifetime / SPO x 100%.
 */
export function UnitSpoHistory({ cn }: { cn: string }) {
  const { events, components } = useSnapshot();
  const rows = useMemo(() => {
    const standards = new Map(components.map((c) => [c.nama, c.spoHm]));
    const previous = new Map<string, { sequence: number; hm: number | null; tanggal: string }>();
    return events
      .filter((e) => e.jenis === "GANTI KOMPONEN")
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.id - b.id)
      .map((e) => {
        const key = JSON.stringify([e.cn, e.komponen]);
        const prev = previous.get(key);
        const sequence = (prev?.sequence ?? 0) + 1;
        const lifetime = prev && prev.tanggal !== e.tanggal && prev.hm != null && e.hm != null && e.hm >= prev.hm ? e.hm - prev.hm : null;
        previous.set(key, { sequence, hm: e.hm, tanggal: e.tanggal });
        const spo = standards.get(e.komponen ?? "") ?? null;
        return { ...e, sequence, lifetime, spo, achievement: lifetime != null && spo != null && spo > 0 ? (lifetime / spo) * 100 : null };
      })
      .filter((e) => e.cn === cn)
      .reverse();
  }, [events, components, cn]);

  const achievementClass = (value: number | null) =>
    value == null ? "text-muted" : value < 50 ? "text-danger" : value < 100 ? "text-amber" : "text-ok";
  const mechanic = (row: (typeof rows)[number]) => (row.mechanicNameDisplay ?? row.mechanicName)?.trim() || "Belum diisi";

  return (
    <section className="min-w-0 space-y-1.5" aria-label={`Histori SPO pergantian part unit ${cn}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <h3 className="text-[13px] font-semibold text-ink">Histori SPO pergantian part</h3>
        <span className="text-[11px] tabular-nums text-muted">{rows.length.toLocaleString("id-ID")} kali ganti · terbaru di atas</span>
      </div>
      {rows.length === 0 ? (
        <EmptyState compact message="Belum ada pergantian part tercatat untuk unit ini." />
      ) : (
        <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
          <div className="max-h-[24rem] space-y-1.5 overflow-y-auto overscroll-contain bg-soft/30 p-2 md:hidden" aria-label="Histori SPO unit mobile">
            {rows.map((row) => (
              <div key={row.id} className="min-w-0 rounded-xl border border-line bg-card px-2.5 py-2">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-[13px] font-semibold leading-snug text-ink" title={row.komponen || undefined}>{row.komponen || "-"}</p>
                  <Badge tone="info" className="shrink-0 whitespace-nowrap">Ke-{row.sequence}</Badge>
                </div>
                <dl className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] leading-snug">
                  <div className="min-w-0"><dt className="text-muted">Tanggal ganti</dt><dd className="font-semibold tabular-nums text-ink">{formatDate(row.tanggal)}</dd></div>
                  <div className="min-w-0"><dt className="text-muted">HM saat ganti</dt><dd className="font-semibold tabular-nums text-ink">{row.hm == null ? "—" : `${formatHm(row.hm)} HM`}</dd></div>
                  <div className="min-w-0"><dt className="text-muted">Lifetime</dt><dd className="font-semibold tabular-nums text-ink">{row.lifetime == null ? "—" : `${formatHm(row.lifetime)} HM`}</dd></div>
                  <div className="min-w-0"><dt className="text-muted">SPO master saat ini</dt><dd className="font-semibold tabular-nums text-ink">{row.spo == null ? "—" : `${formatHm(row.spo)} HM`}</dd></div>
                  <div className="min-w-0"><dt className="text-muted">Pencapaian SPO</dt><dd className={`font-bold tabular-nums ${achievementClass(row.achievement)}`}>{row.achievement == null ? "—" : `${row.achievement.toFixed(1)}%`}</dd></div>
                  <div className="min-w-0"><dt className="text-muted">Mekanik</dt><dd className="break-words font-semibold text-ink" title={mechanic(row)}>{mechanic(row)}</dd></div>
                </dl>
              </div>
            ))}
          </div>
          <div className="hidden max-h-[24rem] min-w-0 overflow-auto overscroll-contain md:block" role="region" aria-label="Tabel histori SPO unit" tabIndex={0}>
            <Table className="w-full min-w-[34rem] table-fixed text-left lg:min-w-[46rem] [&_td:last-child]:w-auto [&_th:last-child]:w-auto">
              <colgroup><col /><col className="w-32" /><col className="w-32" /><col className="w-32" /><col className="w-40" /><col className="w-36" /><col className="hidden lg:table-column" /></colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className="whitespace-nowrap">Part</TableHead>
                  <TableHead scope="col" className="whitespace-nowrap">Tanggal ganti</TableHead>
                  <TableHead scope="col" className="whitespace-nowrap text-right">HM saat ganti</TableHead>
                  <TableHead scope="col" className="whitespace-nowrap text-right">Lifetime</TableHead>
                  <TableHead scope="col" className="whitespace-nowrap text-right">SPO master saat ini</TableHead>
                  <TableHead scope="col" className="whitespace-nowrap text-right">Pencapaian SPO</TableHead>
                  <TableHead scope="col" className="hidden whitespace-nowrap lg:table-cell">Mekanik</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="min-w-0"><span className="block line-clamp-2 break-words font-semibold text-ink" title={row.komponen || undefined}>{row.komponen || "-"}</span><span className="block text-[11px] text-muted">Ke-{row.sequence}</span></TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">{formatDate(row.tanggal)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{row.hm == null ? "—" : <>{formatHm(row.hm)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">{row.lifetime == null ? "—" : <>{formatHm(row.lifetime)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">{row.spo == null ? "—" : <>{formatHm(row.spo)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                    <TableCell className={`whitespace-nowrap text-right font-bold tabular-nums ${achievementClass(row.achievement)}`}>{row.achievement == null ? "—" : `${row.achievement.toFixed(1)}%`}</TableCell>
                    <TableCell className="hidden min-w-0 lg:table-cell"><span className="block line-clamp-2 break-words" title={mechanic(row)}>{mechanic(row)}</span></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
      <p className="text-[11px] leading-snug text-muted">Lifetime dihitung dari HM ganti sebelumnya untuk part yang sama di unit ini. SPO memakai SPO master saat ini, bukan SPO saat pergantian terjadi.</p>
    </section>
  );
}
