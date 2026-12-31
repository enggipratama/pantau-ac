import { PanelListControls } from "@/components/panel-list-controls";
import {useMemo,useState} from "react";
import {Link} from "@tanstack/react-router";
import {Activity,BarChart3,CalendarCheck,ClipboardCheck,ClipboardList,PackageCheck,Repeat2,Timer,Truck,UsersRound,AlertTriangle,type LucideIcon} from "lucide-react";
import {Modal} from "@/components/ui";
import {KpiCardContent,type KpiTone} from "@/components/ui/kpi-card";
import {kpiCardClass} from "@/lib/kpi-card-style";
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from "@/components/ui/select";
import {PageControls} from "@/components/ui/page-controls";
import {Input} from "@/components/ui/input";
import {EmptyState} from "@/components/empty-state";
import {monthLabel,type ComponentRec,type EventRec,type UnitRec} from "@/lib/engine";
import {buildOperationalKpis,kpiMonths,kpiNumber,type KpiKey,type KpiSources,type KpiDetailRow,type OperationalMetric} from "@/lib/operational-kpi";

const symbols:Record<KpiKey,LucideIcon>={psAchievement:CalendarCheck,psDone:ClipboardCheck,breakdown:Activity,repeat:Repeat2,lifetime:Timer,mechanic:UsersRound,backlog:ClipboardList,backlogLate:AlertTriangle,waiting:Truck,available:PackageCheck};
const tones:Record<KpiKey,KpiTone>={psAchievement:"steel",psDone:"ok",breakdown:"prepare",repeat:"danger",lifetime:"steel",mechanic:"neutral",backlog:"steel",backlogLate:"danger",waiting:"prepare",available:"ok"};
function KpiTile({metric,onClick}:{metric:OperationalMetric;onClick:()=>void}){
  return <button type="button" aria-label={`Detail KPI ${metric.title}`} onClick={onClick} className={kpiCardClass({interactive:true,className:"w-full min-w-0 self-stretch"})}>
    <KpiCardContent icon={symbols[metric.key]} tone={metric.unavailable?"neutral":tones[metric.key]} label={metric.title} value={metric.value==null?"—":kpiNumber(metric.value)} unit={metric.unit} hint={metric.hint||undefined}/>
  </button>;
}
function Details({metric,period,close}:{metric:OperationalMetric;period:string;close:()=>void}){
  const [query,setQuery]=useState(""),[page,setPage]=useState(1),[perPage,setPerPage]=useState(8),[employee,setEmployee]=useState<KpiDetailRow|null>(null);
  const sourceRows=employee?.children??metric.rows;
  const rows=sourceRows.filter(r=>[r.cn,r.title,r.meta,r.detail,r.note].join(" ").toLocaleLowerCase("id-ID").includes(query.trim().toLocaleLowerCase("id-ID")));
  const pages=Math.max(1,Math.ceil(rows.length/perPage)),p=Math.min(page,pages);
  return <Modal open title={employee?.title??metric.title} description={period} onClose={close} size="lg">
    <div className="min-w-0 space-y-2">
      {employee&&<button type="button" onClick={()=>{setEmployee(null);setPage(1);setQuery("")}} className="text-xs font-semibold text-steel underline underline-offset-2">Kembali ke daftar mekanik</button>}
      <div className="rounded-xl border border-line bg-soft/30 p-2.5">
        <p className="text-lg font-bold text-ink tabular-nums">{employee?employee.meta:metric.value==null?"—":kpiNumber(metric.value)+" "+metric.unit}</p>
        {!employee&&metric.hint&&<p className="text-xs font-medium text-muted">{metric.hint}</p>}
        <p className="mt-1 break-words text-xs text-muted">{metric.definition}</p>
      </div>
      {sourceRows.length>8&&<div className="panel-list-inline"><PanelListControls filter={<Input type="search" aria-label="Cari rincian KPI" placeholder="Cari rincian…" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/>} pagination={rows.length>8?<PageControls compact page={p} pageCount={pages} perPage={perPage} onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1)}} sizes={[8,16,32]} noun="Rincian"/>:null}/></div>}
      <div className="space-y-1.5">
        {rows.slice((p-1)*perPage,p*perPage).map(r=><div key={r.key} className="min-w-0 rounded-xl border border-line px-2.5 py-1.5">
          <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5"><p className="min-w-0 break-words text-[13px] font-semibold text-ink" title={r.title}>{r.title}</p>{r.cn&&<Link to="/unit/$cn" params={{cn:r.cn}} className="min-w-0 max-w-full break-words text-xs font-semibold text-steel underline underline-offset-2" title={r.cn}>{r.cn}</Link>}</div>
          <p className="mt-0.5 break-words text-xs text-muted">{r.meta}</p>
          {r.detail&&<p className="mt-0.5 break-words text-xs text-ink">{r.detail}</p>}
          {r.note&&<p className="mt-0.5 break-words text-xs text-muted">{r.note}</p>}
          {r.children&&<button type="button" onClick={()=>{setEmployee(r);setPage(1);setQuery("")}} className="mt-1 text-xs font-semibold text-steel underline underline-offset-2">Lihat catatan mekanik</button>}
        </div>)}
      </div>
      {!rows.length&&<EmptyState compact message={metric.unavailable?"Data belum tersedia.":query?"Tidak ada hasil pencarian.":"Belum ada data pada pilihan ini."}/>}
      {!rows.length&&query&&<button type="button" onClick={()=>{setQuery("");setPage(1)}} className="text-xs font-semibold text-steel underline">Atur ulang pencarian</button>}
      {rows.length>0&&<p className="text-xs text-muted tabular-nums">{Math.min((p-1)*perPage+1,rows.length)}–{Math.min(p*perPage,rows.length)} dari {rows.length} {employee?"catatan":metric.rowUnit}</p>}
    </div>
  </Modal>;
}
export function OperationalKpiPanel({units,events,components,today,sources,allEvents,selectedSections=[]}:{units:UnitRec[];events:EventRec[];components:ComponentRec[];today:string;sources:KpiSources;allEvents:EventRec[];selectedSections?:string[]}){
  const [month,setMonth]=useState(today.slice(0,7)),[selected,setSelected]=useState<KpiKey|null>(null);
  const months=useMemo(()=>kpiMonths(today,allEvents,sources),[today,allEvents,sources]);
  const data=useMemo(()=>buildOperationalKpis({units,events,components,today,month,sources}),[units,events,components,today,month,sources]);
  const detail=[...data.monthly,...data.backlog].find(m=>m.key===selected);
  return <section id="kpi-operasional" aria-label="KPI operasional" className="min-w-0 scroll-mt-24 space-y-2">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
      <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><BarChart3 className="size-4 shrink-0 text-steel" aria-hidden="true"/>KPI Operasional</h2>
      <Select value={data.period.month} onValueChange={v=>{if(v){setMonth(v);setSelected(null)}}}>
        <SelectTrigger aria-label="Periode KPI operasional" className="w-full sm:w-44"><SelectValue>{data.period.label}</SelectValue></SelectTrigger>
        <SelectContent>{months.map(m=><SelectItem value={m} key={m}>{monthLabel(m)}</SelectItem>)}</SelectContent>
      </Select>
    </div>
    <p className="text-xs text-muted">Periode {data.period.label} · {units.length.toLocaleString("id-ID")} unit dalam cakupan Section · ketuk KPI untuk dasar hitung.</p>
    <div className="equal-card-grid grid min-w-0 grid-cols-2 items-stretch gap-1.5 sm:grid-cols-3 xl:grid-cols-6">
      {data.monthly.map(m=><KpiTile key={m.key} metric={m} onClick={()=>setSelected(m.key)}/>)}
    </div>
    <div className="flex min-w-0 items-center justify-between gap-2"><h3 className="text-sm font-semibold text-ink">Backlog | Saat ini</h3><Link to="/backlog" search={{unit:undefined,part:undefined,create:undefined,section:selectedSections.join(",")||undefined}} className="text-xs font-semibold text-steel underline underline-offset-2">Lihat backlog</Link></div>
    <div className="equal-card-grid grid min-w-0 grid-cols-2 items-stretch gap-1.5 lg:grid-cols-4">
      {data.backlog.map(m=><KpiTile key={m.key} metric={m} onClick={()=>setSelected(m.key)}/>)}
    </div>
    {detail&&<Details key={detail.key+data.period.month} metric={detail} period={data.backlog.some(m=>m.key===detail.key)?"Status saat ini":data.period.label} close={()=>setSelected(null)}/>}
  </section>;
}
