import { useState } from "react";
import { ArrowLeft, ChevronRight, Search } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Modal, StatusBadge } from "@/components/ui";
import { DialogFooter } from "@/components/ui/dialog";
import { btnPrimary } from "@/lib/button-style";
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

const num = (n: number) => n.toLocaleString("id-ID");
export function partDetailRows(rows: PartRow[], mode: "plan" | "install" | "lifetime" = "plan"): ChartDetailRow[] {
  return rows.map(p => ({
    id: p.id, group: p.komponen.trim() || "Lainnya", cn: p.cn, title: p.komponen,
    description: [p.model, p.section].filter(Boolean).join(" · "),
    note: mode === "plan" ? "Sisa HM: "+(p.sisaHm == null ? "—" : formatHm(p.sisaHm)+" HM")+" · Estimasi: "+(p.tglPlan ? formatDate(p.tglPlan) : "—")
      : mode === "lifetime" ? "SPO: "+(p.spoHm == null ? "—" : formatHm(p.spoHm)+" HM")+" · Umur riwayat: "+(p.lifetimeRiwayat == null ? "—" : formatHm(p.lifetimeRiwayat)+" HM")+" · Umur aktual: "+(p.aktual == null ? "—" : formatHm(p.aktual)+" HM")
      : "Pemasangan: "+formatDate(p.tglGanti)+" · HM: "+(p.hmGanti == null ? "—" : formatHm(p.hmGanti))+" · "+p.ket+(p.problem ? " · "+p.problem : ""),
    ...(p.aktif ? {status:p.status} : {}),
  }));
}
export function eventDetailRows(rows: EventRec[], groupByUnit = false): ChartDetailRow[] {
  return rows.map(e => {
    const title=e.jenis === "UPDATE HM" ? "Catatan HM" : e.komponen || "Part tidak dicatat";
    return {id:e.id,cn:e.cn,group:groupByUnit ? e.cn : title,title,description:formatDate(e.tanggal)+" · "+(e.hm==null?"HM —":formatHm(e.hm)+" HM"),note:[e.problem,e.mechanicName].filter(Boolean).join(" · ")};
  });
}

/** One dialog/drawer, two optional navigation levels and one internal scroll region. */
export function ChartDetailPopup({ detail, onClose }: { detail: ChartDetail | null; onClose: () => void }) {
  if (!detail) return null;
  return <DetailBody key={JSON.stringify([detail.title,detail.description])} detail={detail} onClose={onClose}/>;
}
function DetailBody({ detail, onClose }: { detail: ChartDetail; onClose: () => void }) {
  const [group,setGroup]=useState<string|null>(null);
  const [query,setQuery]=useState("");
  const [summaryQuery,setSummaryQuery]=useState("");
  const grouped=detail.grouped!==false;
  const summary=grouped&&group===null;
  const unit=detail.unit??"Part";
  const groupLabel=detail.groupLabel??"Jenis Part";
  const groups=new Map<string,number>();
  for(const row of detail.rows) groups.set(row.group,(groups.get(row.group)??0)+1);
  const ordered=Array.from(groups,([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,"id"));
  const selected=group===null?detail.rows:detail.rows.filter(row=>row.group===group);
  const needle=query.trim().toLocaleLowerCase("id");
  const shownGroups=ordered.filter(g=>g.name.toLocaleLowerCase("id").includes(needle));
  const shownRows=summary?[]:selected.filter(r=>[r.cn,r.title,r.description,r.note].join(" ").toLocaleLowerCase("id").includes(needle));
  return <Modal open title={group===null?detail.title:"Detail "+group} description={detail.description} onClose={onClose} size="lg" scrollList>
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <div className="shrink-0 space-y-2">
        {group!==null&&<button type="button" className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-steel hover:underline" onClick={()=>{setGroup(null);setQuery(summaryQuery);}}><ArrowLeft className="h-4 w-4" aria-hidden="true"/>Kembali ke ringkasan</button>}
        <div className="grid grid-cols-2 gap-2">
          <div className="min-w-0 rounded-lg border border-line bg-soft px-3 py-2"><p className="text-xs text-muted">Total {unit}</p><p className="break-words font-semibold tabular-nums">{num(selected.length)} {unit}</p></div>
          <div className="min-w-0 rounded-lg border border-line bg-soft px-3 py-2"><p className="text-xs text-muted">{group===null&&detail.metric?detail.metric.label:summary?groupLabel:"Jumlah unit"}</p><p className="break-words font-semibold tabular-nums">{group===null&&detail.metric?detail.metric.value:summary?num(ordered.length):num(new Set(selected.map(r=>r.cn)).size)+" Unit"}</p></div>
        </div>
        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-line bg-card px-3 focus-within:ring-1 focus-within:ring-steel"><Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/><input type="search" aria-label={summary?"Cari kategori":"Cari rincian"} placeholder={summary?"Cari "+groupLabel.toLowerCase()+"...":"Cari kode unit..."} className="h-10 w-full min-w-0 bg-transparent text-sm outline-none" value={query} onChange={e=>setQuery(e.target.value)}/></div>
        <div className="flex flex-wrap justify-between gap-1 text-xs"><span className="font-semibold">{summary?groupLabel:"Rincian data"}</span><span aria-live="polite" className="text-muted">{summary?num(shownGroups.length)+" dari "+num(ordered.length):num(shownRows.length)+" dari "+num(selected.length)+" "+unit}</span></div>
      </div>
      <div key={group??"summary"} role="region" aria-label="Rincian grafik" tabIndex={0} className="min-h-0 min-w-0 flex-1 space-y-2 overflow-x-hidden overflow-y-auto overscroll-contain pr-1">
        {summary?shownGroups.map(g=><button key={g.name} type="button" className="flex min-h-12 w-full min-w-0 items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-left text-xs hover:bg-soft sm:text-sm" onClick={()=>{setSummaryQuery(query);setQuery("");setGroup(g.name);}}><span className="min-w-0 flex-1 break-words font-semibold">{g.name}</span><span className="shrink-0 font-semibold tabular-nums">{num(g.count)} {unit}</span><ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/></button>):shownRows.map(r=><div key={r.id} className="min-w-0 break-words rounded-lg border border-line p-3 text-xs"><div className="flex flex-wrap items-center justify-between gap-2"><Link to="/unit/$cn" params={{cn:r.cn}} className="break-all font-semibold text-steel">{r.cn}</Link>{r.status!==undefined&&<StatusBadge status={r.status}/>}</div><p className="mt-1">{r.title}{r.description?" · "+r.description:""}</p>{r.note&&<p className="mt-1 text-muted">{r.note}</p>}</div>)}
        {(summary?shownGroups.length:shownRows.length)===0&&<p className="py-3 text-center text-xs text-muted">{needle?"Tidak ada hasil pencarian.":"Tidak ada data pada pilihan ini."}</p>}
      </div>
      {summary&&shownGroups.length>0&&<p className="shrink-0 text-center text-xs text-muted">Pilih kategori untuk melihat rincian.</p>}
      <DialogFooter className="shrink-0"><button type="button" className={btnPrimary+" w-full justify-center lg:w-auto"} onClick={onClose}>Tutup</button></DialogFooter>
    </div>
  </Modal>;
}
