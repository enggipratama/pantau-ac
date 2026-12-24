import { formatDate, formatHm } from "@/lib/format";
import type { EventRec, PartRow, StatusName } from "@/lib/engine";

export type ChartDetailRow = {
  id: number | string;
  group: string;
  cn: string;
  title: string;
  description?: string;
  note?: string;
  status?: StatusName | null;
};
export type ChartDetail = {
  title: string;
  description?: string;
  rows: ChartDetailRow[];
  unit?: string;
  grouped?: boolean;
  metric?: { label: string; value: string };
  groupLabel?: string;
};

export function partDetailRows(rows: PartRow[], mode: "plan" | "install" | "lifetime" = "plan"): ChartDetailRow[] {
  return rows.map(p => ({
    id: p.id, group: p.komponen.trim() || "Lainnya", cn: p.cn, title: p.komponen,
    description: [p.model, p.section].filter(Boolean).join(" · "),
    note: mode === "plan" ? "Sisa HM aktual: "+(p.spoHm==null||p.aktual==null ? "—" : p.spoHm-p.aktual<0 ? "Lewat "+formatHm(p.aktual-p.spoHm)+" HM" : formatHm(p.spoHm-p.aktual)+" HM")+" · Perkiraan tanggal ganti: "+(p.tglPlan ? formatDate(p.tglPlan) : "—")
      : mode === "lifetime" ? "SPO: "+(p.spoHm == null ? "—" : formatHm(p.spoHm)+" HM")+" · Umur riwayat: "+(p.lifetimeRiwayat == null ? "—" : formatHm(p.lifetimeRiwayat)+" HM")+" · Umur aktual: "+(p.aktual == null ? "—" : formatHm(p.aktual)+" HM")
      : "Pemasangan: "+formatDate(p.tglGanti)+" · HM: "+(p.hmGanti == null ? "—" : formatHm(p.hmGanti))+" · "+p.ket+(p.problem ? " · "+p.problem : ""),
    ...(p.aktif ? {status:p.status} : {}),
  }));
}
export function eventDetailRows(rows: EventRec[], groupByUnit = false): ChartDetailRow[] {
  return rows.map(e => {
    const title=e.jenis === "UPDATE HM" ? "Catatan HM" : e.komponen || "Part tidak dicatat";
    return {id:e.id,cn:e.cn,group:groupByUnit ? e.cn : title,title,description:formatDate(e.tanggal)+" · "+(e.hm==null?"HM —":formatHm(e.hm)+" HM"),note:[e.problem,e.mechanicNameDisplay ?? e.mechanicName].filter(Boolean).join(" · ")};
  });
}

