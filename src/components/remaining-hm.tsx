import { formatHm } from "@/lib/format";
import type { StatusName } from "@/lib/engine";

/** Display actual and projected values without changing monitoring math or status. */
export function RemainingHm({ actual, estimate, status, date, inline = false }: { actual: number | null; estimate: number | null; status: StatusName | null; date?: string; inline?: boolean }) {
  const stale = estimate != null || status === "CEK HM";
  const actualTone = actual == null ? "text-muted" : actual <= 0 ? "text-danger" : stale ? "text-ink" : status === "URGENT PREPARE" ? "text-s-urgent" : status === "PREPARE PART" ? "text-s-prepare-ink" : status === "AMAN" ? "text-ok" : "text-ink";
  const label = (value: number) => `${value < 0 ? "Lewat" : "Sisa"} ${formatHm(Math.abs(value))} HM`;
  return <span data-slot="remaining-hm" className={inline?"flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-left leading-tight":"block min-w-0 text-right leading-tight"}>
    <span title={actual==null?"Sisa HM belum tersedia: lihat data yang kurang pada detail part":date ? `Tanggal dasar HM aktual: ${date}` : "Tanggal dasar HM aktual"} className={`block font-semibold tabular-nums ${inline?"text-[13px]":""} ${actualTone}`}>{actual == null ? "Sisa HM belum ada" : label(actual)}</span>
    {stale ? <span className="block text-[11px] font-medium text-hm-ink">{date ? `HM per ${date}` : "Update HM"}</span> : null}
    {estimate != null ? <span className={`${inline?"":"mt-0.5"} block break-words text-[11px] tabular-nums ${estimate < 0 ? "font-semibold text-s-urgent" : "font-normal text-muted"}`} title="Estimasi, bukan pembacaan HM aktual">Estimasi {estimate < 0 ? "lewat" : "sisa"} <span className="whitespace-nowrap">{formatHm(Math.abs(estimate))} HM</span></span> : null}
  </span>;
}
