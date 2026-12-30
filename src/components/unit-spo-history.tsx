import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/empty-state";
import { ListRow } from "@/components/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatHm } from "@/lib/format";
import { useSnapshot } from "@/lib/role";

/**
 * Riwayat umur pakai saat diganti satu unit, urut terbaru.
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
        const incompleteHm = e.hm==null || (previous.has(key)&&prev?.hm==null);
        const lifetime = prev && prev.tanggal !== e.tanggal && prev.hm != null && e.hm != null && e.hm >= prev.hm ? e.hm - prev.hm : null;
        previous.set(key, { sequence, hm: e.hm, tanggal: e.tanggal });
        const spo = standards.get(e.komponen ?? "") ?? null;
        return { ...e, sequence, lifetime, incompleteHm, spo, achievement: lifetime != null && spo != null && spo > 0 ? (lifetime / spo) * 100 : null };
      })
      .filter((e) => e.cn === cn)
      .reverse();
  }, [events, components, cn]);

  const achievementClass = (value: number | null) =>
    value == null ? "text-muted" : value < 50 ? "text-danger" : value < 100 ? "text-amber" : "text-ok";
  const mechanic = (row: (typeof rows)[number]) => (row.mechanicNameDisplay ?? row.mechanicName)?.trim() || "Belum diisi";

  return (
    <section className="min-w-0 space-y-1.5" aria-label={`Riwayat umur pakai saat diganti unit ${cn}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <h3 className="text-[13px] font-semibold text-ink">Riwayat umur pakai saat diganti</h3>
        <span className="text-[11px] tabular-nums text-muted">{rows.length.toLocaleString("id-ID")} kali ganti · terbaru di atas</span>
      </div>
      {rows.length === 0 ? (
        <EmptyState compact message="0 ganti part unit ini." />
      ) : (
        <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
          <div className="max-h-[24rem] space-y-1.5 overflow-y-auto overscroll-contain bg-soft/50 p-2 md:hidden" aria-label="Histori SPO unit mobile">
            {rows.map((row) => (
              <ListRow key={row.id}
                title={<span className="block break-words" title={row.komponen || undefined}>{row.komponen || "-"}</span>}
                meta={<><span className="whitespace-nowrap tabular-nums">{formatDate(row.tanggal)}</span> · HM ganti {row.hm == null ? "belum diisi" : `${formatHm(row.hm)} HM`} · Umur {row.lifetime == null ? row.incompleteHm?"HM belum lengkap":"—" : `${formatHm(row.lifetime)} HM`}<span className="block break-words" title={mechanic(row)}>Batas HM {row.spo == null ? "—" : `${formatHm(row.spo)} HM`} · {mechanic(row)}</span></>}
                value={<span className={achievementClass(row.achievement)}>{row.achievement == null ? "—" : `${row.achievement.toFixed(1)}%`}</span>}
                valueLabel="Dari target"
                badge={<Badge tone="history" className="shrink-0 whitespace-nowrap">Ke-{row.sequence}</Badge>}
              />
            ))}
          </div>
          <div className="hidden max-h-[24rem] min-w-0 overflow-auto overscroll-contain md:block" role="region" aria-label="Tabel histori SPO unit" tabIndex={0}>
            <Table className="w-full min-w-[47rem] table-auto text-left lg:min-w-[57rem]">
              <colgroup><col className="w-40" /><col className="w-28" /><col className="w-28" /><col className="w-28" /><col className="w-24" /><col className="w-28" /><col className="hidden lg:table-column" /></colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className="whitespace-nowrap">Part</TableHead>
                  <TableHead scope="col" className="whitespace-nowrap" title="Tanggal ganti">Tanggal ganti</TableHead>
                  <TableHead scope="col" className="whitespace-nowrap text-right" title="HM saat ganti">HM ganti</TableHead>
                  <TableHead scope="col" className="whitespace-nowrap text-right" title="Umur saat diganti">Umur</TableHead>
                  <TableHead scope="col" className="whitespace-nowrap text-right" title="Batas HM di Master saat ini">Target umur</TableHead>
                  <TableHead scope="col" className="whitespace-nowrap text-right" title="Umur saat diganti dibagi batas HM saat ini">Umur vs target</TableHead>
                  <TableHead scope="col" className="hidden whitespace-nowrap lg:table-cell">Mekanik</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="min-w-0"><span className="flex min-w-0 items-baseline gap-1.5"><span className="min-w-0 truncate font-semibold text-ink" title={row.komponen || undefined}>{row.komponen || "-"}</span><span className="shrink-0 whitespace-nowrap text-[11px] text-muted">Ke-{row.sequence}</span></span><span className="block truncate text-[11px] text-muted lg:hidden" title={mechanic(row)}>{mechanic(row)}</span></TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">{formatDate(row.tanggal)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{row.hm == null ? <span className="font-normal text-muted">Belum diisi</span> : <>{formatHm(row.hm)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">{row.lifetime == null ? row.incompleteHm?<span className="block whitespace-normal text-muted" title="HM ganti belum lengkap">HM belum lengkap</span>:"—" : <>{formatHm(row.lifetime)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">{row.spo == null ? "—" : <>{formatHm(row.spo)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                    <TableCell className={`whitespace-nowrap text-right font-bold tabular-nums ${achievementClass(row.achievement)}`}>{row.achievement == null ? "—" : `${row.achievement.toFixed(1)}%`}</TableCell>
                    <TableCell className="hidden min-w-0 truncate lg:table-cell" title={mechanic(row)}>{mechanic(row)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
      <p className="text-[11px] leading-snug text-muted">Umur = HM ganti ini − HM ganti sebelumnya (part sama) · HM kosong tidak dihitung · SPO master kini.</p>
    </section>
  );
}
