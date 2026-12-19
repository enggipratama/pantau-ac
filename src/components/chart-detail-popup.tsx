import { useState } from "react";
import { ArrowLeft, ChevronRight, Search } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Modal, StatusBadge } from "@/components/ui";
import type { ChartDetail } from "@/lib/chart-detail";

const num = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });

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
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
      <div className="shrink-0 space-y-2">
        {group!==null&&<button type="button" aria-label="Kembali ke ringkasan" className="-ml-1 inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-sm font-semibold text-steel hover:bg-soft hover:underline lg:min-h-[40px]" onClick={()=>{setGroup(null);setQuery(summaryQuery);}}><ArrowLeft className="h-4 w-4" aria-hidden="true"/>Ringkasan</button>}
        <div className="grid grid-cols-2 items-stretch gap-2 [&>*]:min-w-0">
          <div className="min-w-0 rounded-xl border border-line bg-soft/60 px-3 py-2"><p className="text-left text-xs text-muted">Total {unit}</p><p className="break-words font-semibold tabular-nums">{num(selected.length)} {unit}</p></div>
          <div className="min-w-0 rounded-xl border border-line bg-soft/60 px-3 py-2"><p className="text-left text-xs text-muted">{group===null&&detail.metric?detail.metric.label:summary?groupLabel:"Jumlah unit"}</p><p className="break-words font-semibold tabular-nums">{group===null&&detail.metric?detail.metric.value:summary?num(ordered.length):num(new Set(selected.map(r=>r.cn)).size)+" Unit"}</p></div>
        </div>
        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-field bg-card px-2.5 focus-within:border-steel focus-within:ring-2 focus-within:ring-steel/20"><Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/><input type="search" aria-label={summary?"Cari kategori":"Cari rincian"} placeholder={summary?"Cari "+groupLabel.toLowerCase()+"...":"Cari kode unit..."} className="h-[44px] w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted lg:h-[40px] lg:text-sm" value={query} onChange={e=>setQuery(e.target.value)}/></div>
        <div className="flex flex-wrap justify-between gap-1 text-xs"><span className="font-semibold">{summary?groupLabel:"Rincian data"}</span><span aria-live="polite" className="text-muted">{summary?num(shownGroups.length)+" dari "+num(ordered.length):num(shownRows.length)+" dari "+num(selected.length)+" "+unit}</span></div>
      </div>
      <div key={group??"summary"} role="region" aria-label="Rincian grafik" tabIndex={0} className="min-h-0 min-w-0 flex-1 space-y-2 overflow-x-hidden overflow-y-auto overscroll-contain pr-1">
        {summary?shownGroups.map(g=><button key={g.name} type="button" title={g.name} className="flex min-h-[48px] w-full min-w-0 items-center gap-2 rounded-xl border border-line bg-card px-3 py-2.5 text-left text-sm hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" onClick={()=>{setSummaryQuery(query);setQuery("");setGroup(g.name);}}><span className="min-w-0 flex-1 break-words font-semibold">{g.name}</span><span className="shrink-0 font-semibold tabular-nums">{num(g.count)} {unit}</span><ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/></button>):shownRows.map(r=><div key={r.id} className="min-w-0 break-words rounded-xl border border-line bg-card p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><Link to="/unit/$cn" params={{cn:r.cn}} title={r.cn} className="-ml-1 inline-flex min-h-[44px] min-w-0 items-center break-all rounded-lg px-2 font-mono font-semibold text-steel hover:bg-soft hover:underline lg:min-h-[40px]">{r.cn}</Link>{r.status!==undefined&&<StatusBadge status={r.status}/>}</div><dl className="mt-2 grid grid-cols-2 gap-1.5"><div className="min-w-0 rounded-lg border border-line bg-soft/50 px-2.5 py-1.5"><dt className="text-left text-xs text-muted">Part</dt><dd className="break-words font-medium leading-snug">{r.title}</dd></div><div className="min-w-0 rounded-lg border border-line bg-soft/50 px-2.5 py-1.5"><dt className="text-left text-xs text-muted">Keterangan</dt><dd className="break-words font-medium leading-snug">{r.description||"-"}</dd></div>{r.note?<div className="col-span-2 min-w-0 rounded-lg border border-line bg-soft/50 px-2.5 py-1.5"><dt className="text-left text-xs text-muted">Catatan</dt><dd className="break-words font-medium leading-snug">{r.note}</dd></div>:null}</dl></div>)}
        {(summary?shownGroups.length:shownRows.length)===0&&<p className="px-3 py-5 text-left text-sm text-muted">{needle?"Tidak ada hasil pencarian.":"Tidak ada data pada pilihan ini."}</p>}
      </div>
      {summary&&shownGroups.length>0&&<p className="shrink-0 text-left text-xs text-muted">Pilih kategori untuk melihat rincian.</p>}
    </div>
  </Modal>;
}
