import { cn } from "@/lib/cn";
import { formatDate, formatHm } from "@/lib/format";
import type { PartRow } from "@/lib/engine";

/** The date and HM of this replacement record, never the latest meter reading
 * or estimated next replacement. Keep visible even in compact previews. */
export function PartChangeStamp({ part, stacked = false, className }: {
  part: Pick<PartRow,"tglGanti"|"hmGanti">; stacked?: boolean; className?: string;
}) {
  const date=part.tglGanti ? formatDate(part.tglGanti) : "Belum diisi";
  const hm=part.hmGanti == null ? "HM ganti kosong" : formatHm(part.hmGanti)+" HM";
  return <span data-slot="part-change-stamp" className={cn("min-w-0 text-xs leading-snug tabular-nums",stacked?"flex flex-col gap-0.5":"flex flex-wrap items-baseline gap-x-1 gap-y-0.5",className)}>
    <span className="whitespace-nowrap">{!stacked&&<span className="text-muted">Ganti | </span>}<strong className="font-semibold text-ink">{date}</strong></span>
    <span className="whitespace-nowrap text-[11px] text-muted">{stacked&&part.hmGanti!=null?"HM ganti: ":!stacked?"· ":""}{hm}</span>
  </span>;
}
