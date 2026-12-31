import { eventMechanics } from "@/lib/mechanic-identity";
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
      ...(p.aktif&&p.unitStatus!=="Nonaktif"&&(mode==="plan"||mode==="install")?[
        {label:"HM terakhir",value:hmText(p.hmTerakhir)},
        {label:"Tanggal HM",value:p.hmTerakhir==null?"Belum dicatat":formatDate(p.tglHm)},
        {label:"Target umur",value:hmText(p.spoHm&&p.spoHm>0?p.spoHm:null)},
        {label:"Umur | Aktual",value:hmText(p.aktif?p.aktual:null)},
        {label:"Target HM ganti",value:hmText(absolutePartTarget(p))},
        {label:"Sisa HM | Aktual",value:p.spoHm==null||p.aktual==null?"Belum tersedia":p.spoHm-p.aktual<0?"Lewat "+hmText(p.aktual-p.spoHm):hmText(p.spoHm-p.aktual)},
        {label:"HM/hari | Acuan",value:partPlanRateText(p)},
        {label:partTargetDateLabel(p),value:p.tglPlan&&isRealIsoDate(p.tglPlan)?formatDate(p.tglPlan):"Belum tersedia"},
      ]:mode==="lifetime"||!p.aktif||p.unitStatus==="Nonaktif"?[
        {label:"Target HM Master saat ini",value:hmText(p.spoHm&&p.spoHm>0?p.spoHm:null)},
        ...(p.aktif?[{label:"Umur | Aktual",value:hmText(p.aktual)}]:[{label:"Tanggal ganti berikutnya",value:p.lifetimeReplacementDate?formatDate(p.lifetimeReplacementDate):"Belum tersedia"},{label:"HM ganti berikutnya",value:hmText(p.lifetimeReplacementHm)},{label:"Umur sampai diganti",value:p.lifetimeRiwayat==null?(p.lifetimeIssue||"Belum tersedia"):hmText(p.lifetimeRiwayat)}]),
      ]:[{label:"Riwayat part",value:p.ket}]),
      {label:"Jenis pekerjaan",value:p.problem||"Belum diisi"},
      {label:"Mekanik",value:p.mechanicName||"Belum dicatat"},
    ],
    note: !p.aktif ? (p.ket==="Tanggal perlu dicek"?"Tanggal perlu dicek":"Sudah diganti")+" · "+(p.lifetimeRiwayat==null ? p.lifetimeIssue||"Umur belum tersedia" : "Umur sampai diganti: "+hmText(p.lifetimeRiwayat))
      : p.unitStatus==="Nonaktif" ? "Unit nonaktif · Tidak dijadwalkan" : mode === "plan" ? (p.hmQualityIssue?"HM perlu diperiksa: "+p.hmQualityIssue:"Sisa HM aktual: "+(p.spoHm==null||p.aktual==null ? "Belum tersedia" : p.spoHm-p.aktual<0 ? "Lewat "+formatHm(p.aktual-p.spoHm)+" HM" : formatHm(p.spoHm-p.aktual)+" HM")+" · "+partTargetDateLabel(p)+": "+(p.tglPlan ? formatDate(p.tglPlan) : "Belum tersedia"))
      : mode === "lifetime" ? "Target HM Master saat ini: "+hmText(p.spoHm)+" · Umur aktual: "+hmText(p.aktual)
      : (mode === "history" ? "Tanggal ganti: " : "Pemasangan: ")+formatDate(p.tglGanti)+" · HM: "+hmText(p.hmGanti)+" · "+p.ket+(p.problem ? " · "+p.problem : ""),
    ...(p.aktif && p.unitStatus!=="Nonaktif" && mode !== "history" ? {status:p.status} : {}),
    ...(p.aktif && p.unitStatus!=="Nonaktif" && mode !== "history" && (p.status == null || (mode === "plan" && (!p.tglPlan || !isRealIsoDate(p.tglPlan)))) ? {missingData:missingPartDataText(p),fixData:partDataAction(p)} : {}),
  }));
}
export function eventDetailRows(rows: EventRec[], groupByUnit = false): ChartDetailRow[] {
  return rows.map(e => {
    const team=eventMechanics(e).map(m=>m.label).join(", ");
    const title=e.jenis === "UPDATE HM" ? "Catatan HM" : e.komponen || "Part tidak dicatat";
    return {id:e.id,cn:e.cn,group:groupByUnit ? e.cn : title,title,description:formatDate(e.tanggal)+" · "+(e.hm==null?"HM —":formatHm(e.hm)+" HM"),note:[e.problem,team,e.note].filter(Boolean).join(" · "),
      facts:[{label:e.jenis==="UPDATE HM"?"Tanggal HM":"Tanggal ganti",value:formatDate(e.tanggal)},{label:e.jenis==="UPDATE HM"?"HM tercatat":"HM ganti",value:hmText(e.hm)},...(e.jenis==="GANTI KOMPONEN"||e.problem?[{label:"Jenis pekerjaan",value:e.problem||"Belum diisi"},...(team||e.jenis==="GANTI KOMPONEN"?[{label:"Mekanik",value:team||"Belum dicatat"}]:[])]:[]),...(e.note?[{label:"Catatan",value:e.note}]:[])]};
  });
}


/** Drill from work category into the original work label, then each part record. */
export function workCategoryDetailRows(rows: EventRec[]): ChartDetailRow[] {
  return eventDetailRows(rows).map((row, index) => ({
    ...row,
    group: rows[index].problem?.trim() || "Jenis pekerjaan belum diisi",
  }));
}
