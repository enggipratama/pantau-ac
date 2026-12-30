import { missingPartDataText, partDataAction, partPlanRateText, absolutePartTarget, partTargetDateLabel } from "@/lib/part-data-label";
import { formatDate, formatHm } from "@/lib/format";
import { isRealIsoDate, type EventRec, type PartRow, type StatusName } from "@/lib/engine";

export type ChartDetailRow = {
  id: number | string;
  group: string;
  cn: string;
  title: string;
  description?: string;
  note?: string;
  facts?: { label: string; value: string }[];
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

const hmText=(hm:number|null|undefined)=>hm==null?"Belum diisi":formatHm(hm)+" HM";

export function partDetailRows(rows: PartRow[], mode: "plan" | "install" | "lifetime" | "history" = "plan"): ChartDetailRow[] {
  return rows.map(p => ({
    id: p.id, group: p.komponen.trim() || "Lainnya", cn: p.cn, title: p.komponen,
    description: [p.model, p.section].filter(Boolean).join(" · "),
    facts: [
      {label:"Tanggal ganti",value:formatDate(p.tglGanti)},
      {label:"HM ganti",value:hmText(p.hmGanti)},
      {label:"Section",value:p.section||"Belum diisi"},
      {label:"Model",value:p.model||"Belum diisi"},
      ...(mode==="plan"||mode==="install"?[
        {label:"HM terakhir",value:hmText(p.hmTerakhir)},
        {label:"Tanggal HM",value:p.hmTerakhir==null?"Belum dicatat":formatDate(p.tglHm)},
        {label:"Target umur",value:hmText(p.spoHm&&p.spoHm>0?p.spoHm:null)},
        {label:"Umur | Aktual",value:hmText(p.aktif?p.aktual:null)},
        {label:"HM target ganti",value:hmText(absolutePartTarget(p))},
        {label:"Sisa HM | Aktual",value:p.spoHm==null||p.aktual==null?"Belum tersedia":p.spoHm-p.aktual<0?"Lewat "+hmText(p.aktual-p.spoHm):hmText(p.spoHm-p.aktual)},
        {label:"HM/hari | Acuan",value:partPlanRateText(p)},
        {label:partTargetDateLabel(p),value:p.tglPlan&&isRealIsoDate(p.tglPlan)?formatDate(p.tglPlan):"Belum tersedia"},
      ]:mode==="lifetime"?[
        {label:"Target umur",value:hmText(p.spoHm&&p.spoHm>0?p.spoHm:null)},
        {label:"Umur | Riwayat",value:p.lifetimeRiwayat==null?"Belum tersedia":hmText(p.lifetimeRiwayat)},
        {label:"Umur | Aktual",value:p.aktif&&p.aktual!=null?hmText(p.aktual):"—"},
      ]:[{label:"Riwayat part",value:p.ket}]),
      {label:"Jenis pekerjaan",value:p.problem||"Belum diisi"},
      {label:"Mekanik",value:p.mechanicName||"Belum dicatat"},
    ],
    note: mode === "plan" ? "Sisa HM aktual: "+(p.spoHm==null||p.aktual==null ? "Belum tersedia" : p.spoHm-p.aktual<0 ? "Lewat "+formatHm(p.aktual-p.spoHm)+" HM" : formatHm(p.spoHm-p.aktual)+" HM")+" · "+partTargetDateLabel(p)+": "+(p.tglPlan ? formatDate(p.tglPlan) : "Belum tersedia")
      : mode === "lifetime" ? "SPO: "+(p.spoHm == null ? "—" : formatHm(p.spoHm)+" HM")+" · Umur riwayat: "+(p.lifetimeRiwayat == null ? "—" : formatHm(p.lifetimeRiwayat)+" HM")+" · Umur aktual: "+(p.aktual == null ? "—" : formatHm(p.aktual)+" HM")
      : (mode === "history" ? "Tanggal ganti: " : "Pemasangan: ")+formatDate(p.tglGanti)+" · HM: "+(p.hmGanti == null ? "—" : formatHm(p.hmGanti)+" HM")+" · "+p.ket+(p.problem ? " · "+p.problem : ""),
    ...(p.aktif && mode !== "history" ? {status:p.status} : {}),
    ...(p.aktif && mode !== "history" && (p.status == null || (mode === "plan" && (!p.tglPlan || !isRealIsoDate(p.tglPlan)))) ? {missingData:missingPartDataText(p),fixData:partDataAction(p)} : {}),
  }));
}
export function eventDetailRows(rows: EventRec[], groupByUnit = false): ChartDetailRow[] {
  return rows.map(e => {
    const title=e.jenis === "UPDATE HM" ? "Catatan HM" : e.komponen || "Part tidak dicatat";
    return {id:e.id,cn:e.cn,group:groupByUnit ? e.cn : title,title,description:formatDate(e.tanggal)+" · "+(e.hm==null?"HM —":formatHm(e.hm)+" HM"),note:[e.problem,e.mechanicNameDisplay ?? e.mechanicName,e.note].filter(Boolean).join(" · "),
      facts:[{label:e.jenis==="UPDATE HM"?"Tanggal HM":"Tanggal ganti",value:formatDate(e.tanggal)},{label:e.jenis==="UPDATE HM"?"HM tercatat":"HM ganti",value:hmText(e.hm)},...(e.jenis==="GANTI KOMPONEN"||e.problem?[{label:"Jenis pekerjaan",value:e.problem||"Belum diisi"},{label:"Mekanik",value:(e.mechanicNameDisplay??e.mechanicName)||"Belum dicatat"}]:[]),...(e.note?[{label:"Catatan",value:e.note}]:[])]};
  });
}


/** Drill from work category into the original work label, then each part record. */
export function workCategoryDetailRows(rows: EventRec[]): ChartDetailRow[] {
  return eventDetailRows(rows).map((row, index) => ({
    ...row,
    group: rows[index].problem?.trim() || "Jenis pekerjaan belum diisi",
  }));
}
