import { missingPartDataText, partDataAction } from "@/lib/part-data-label";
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
  missingData?: string;
  fixData?: string;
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

export function partDetailRows(rows: PartRow[], mode: "plan" | "install" | "lifetime" | "history" = "plan"): ChartDetailRow[] {
  return rows.map(p => ({
    id: p.id, group: p.komponen.trim() || "Lainnya", cn: p.cn, title: p.komponen,
    description: [p.model, p.section].filter(Boolean).join(" · "),
    note: mode === "plan" ? "Sisa HM aktual: "+(p.spoHm==null||p.aktual==null ? "Belum tersedia" : p.spoHm-p.aktual<0 ? "Lewat "+formatHm(p.aktual-p.spoHm)+" HM" : formatHm(p.spoHm-p.aktual)+" HM")+" · Perkiraan tanggal ganti: "+(p.tglPlan ? formatDate(p.tglPlan) : "Belum tersedia")
      : mode === "lifetime" ? "SPO: "+(p.spoHm == null ? "—" : formatHm(p.spoHm)+" HM")+" · Umur riwayat: "+(p.lifetimeRiwayat == null ? "—" : formatHm(p.lifetimeRiwayat)+" HM")+" · Umur aktual: "+(p.aktual == null ? "—" : formatHm(p.aktual)+" HM")
      : (mode === "history" ? "Tanggal ganti: " : "Pemasangan: ")+formatDate(p.tglGanti)+" · HM: "+(p.hmGanti == null ? "—" : formatHm(p.hmGanti)+" HM")+" · "+p.ket+(p.problem ? " · "+p.problem : ""),
    ...(p.aktif && mode !== "history" ? {status:p.status} : {}),
    ...(p.aktif && mode !== "history" && (p.status == null || (mode === "plan" && !p.tglPlan)) ? {missingData:missingPartDataText(p),fixData:partDataAction(p)} : {}),
  }));
}
export function eventDetailRows(rows: EventRec[], groupByUnit = false): ChartDetailRow[] {
  return rows.map(e => {
    const title=e.jenis === "UPDATE HM" ? "Catatan HM" : e.komponen || "Part tidak dicatat";
    return {id:e.id,cn:e.cn,group:groupByUnit ? e.cn : title,title,description:formatDate(e.tanggal)+" · "+(e.hm==null?"HM —":formatHm(e.hm)+" HM"),note:[e.problem,e.mechanicNameDisplay ?? e.mechanicName].filter(Boolean).join(" · ")};
  });
}


/** Drill from work category into the original work label, then each part record. */
export function workCategoryDetailRows(rows: EventRec[]): ChartDetailRow[] {
  return eventDetailRows(rows).map((row, index) => ({
    ...row,
    group: rows[index].problem?.trim() || "Jenis pekerjaan belum diisi",
  }));
}
