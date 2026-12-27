import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ClipboardCheck, ChevronRight } from "lucide-react";
import { Modal, SectionCard } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/empty-state";
import { PageControls } from "@/components/ui/page-controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useIsAdmin } from "@/lib/role";
import { buttonClass } from "@/lib/button-style";
import { formatDate, formatHm } from "@/lib/format";
import type { EventRec, UnitRec } from "@/lib/engine";
import type { ValidationRow } from "@/lib/data-validation";

const filters = { all:"Semua temuan",hm:"HM",duplicate:"Duplikasi",master:"Master",work:"Jenis pekerjaan",date:"Tanggal" } as const;
type Filter = keyof typeof filters;
const subject = (e:EventRec|undefined) => e ? e.jenis==="UPDATE HM"?"Update HM":e.komponen||"Ganti part" : "Master unit";
export function DataValidationPanel({rows,events,units,unitDetail=false}:{rows:ValidationRow[];events:EventRec[];units:UnitRec[];unitDetail?:boolean}){
  const admin=useIsAdmin();
  const [filter,setFilter]=useState<Filter>("all"),[page,setPage]=useState(1),[perPage,setPerPage]=useState(4),[selected,setSelected]=useState<string|null>(null);
  const matches=(r:ValidationRow,f:Filter)=>f==="all"||r.issues.some(i=>i.kind===f);
  const visible=rows.filter(r=>matches(r,filter));
  const pageCount=Math.max(1,Math.ceil(visible.length/perPage)),p=Math.min(page,pageCount);
  const selectedRow=rows.find(r=>r.key===selected);
  const count=rows.filter(r=>r.event).length, master=rows.length-count;
  const byId=new Map(events.map(e=>[e.id,e])),byUnit=new Map(units.map(u=>[u.cn,u]));
  return <div id="catatan-dicek" aria-label="Validasi catatan dan master" className="min-w-0 scroll-mt-24">
    <SectionCard className="h-auto" title={<span className="flex min-w-0 items-center gap-2"><ClipboardCheck className="size-4 shrink-0 text-steel"/>Validasi data</span>}
      actions={<Badge tone={rows.length?"warning":"ok"}>{rows.length?"Perlu dicek":"Tidak ada temuan"}</Badge>}>
      <div className="grid min-w-0 grid-cols-1 gap-1.5 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center"><div className="grid w-full min-w-0 grid-cols-2 gap-1.5 lg:col-start-1 lg:row-start-1 lg:max-w-[34rem]">
        {[[ "Catatan perlu dicek",count+" catatan"],["Master perlu dicek",master+" unit"]].map(([label,value])=><div key={label} className="min-w-0 rounded-lg border border-line bg-soft/40 px-2.5 py-1.5"><p className="text-xs text-muted">{label}</p><p className="text-[13px] font-semibold text-ink tabular-nums">{value}</p></div>)}
      </div>
      {rows.length>0?<div className="w-full min-w-0 lg:col-start-2 lg:row-start-1 lg:w-auto lg:justify-self-end">
        <Select value={filter} onValueChange={v=>{setFilter(v as Filter);setPage(1);}}>
          <SelectTrigger aria-label="Filter validasi data" className="w-full lg:w-56"><SelectValue>{filters[filter]} ({visible.length})</SelectValue></SelectTrigger>
          <SelectContent>{Object.entries(filters).map(([key,label])=><SelectItem key={key} value={key}>{label} ({rows.filter(r=>matches(r,key as Filter)).length})</SelectItem>)}</SelectContent>
        </Select>
      </div>:null}
      {visible.length?<ul className="compact-record-grid compact-record-grid--short gap-1.5 lg:col-span-full lg:row-start-2">
        {visible.slice((p-1)*perPage,p*perPage).map(row=><li key={row.key} className="min-w-0">
          <button type="button" aria-label={`Periksa ${row.cn} ${subject(row.event)} ${row.event?.id??"master"}`} onClick={()=>setSelected(row.key)}
            className="ui-interactive flex w-full min-w-0 items-center gap-2 rounded-xl border border-line bg-card px-2.5 py-1.5 text-left">
            <span className="min-w-0 flex-1">
              {!unitDetail&&<span className="block truncate font-mono text-xs font-semibold text-ink" title={row.cn}>{row.cn}</span>}
              <span className="block truncate text-[13px] font-semibold text-ink" title={subject(row.event)}>{subject(row.event)}</span>
              <span className="block truncate text-xs text-muted">{row.event?`${formatDate(row.event.tanggal)} · ${row.event.hm==null?"HM kosong":formatHm(row.event.hm)+" HM"}`:byUnit.get(row.cn)?.section||"Section belum diisi"}</span>
              <span className="block truncate text-xs text-s-urgent" title={row.issues.map(i=>i.label).join(" · ")}>{row.issues[0].label}{row.issues.length>1?` +${row.issues.length-1}`:""}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted"/>
          </button>
        </li>)}
      </ul>:<div className="lg:col-span-full lg:row-start-2"><EmptyState compact message={rows.length?"Tidak ada temuan untuk filter ini.":"Tidak ada temuan dari aturan validasi."}/></div>}
      {visible.length>4&&<div className="flex min-w-0 justify-end lg:col-start-3 lg:row-start-1"><PageControls page={p} pageCount={pageCount} perPage={perPage} onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}} sizes={[4,8,12,24]} noun="Temuan"/></div>}
      </div>
    </SectionCard>
    {selectedRow&&<Modal open title={`Periksa data · ${selectedRow.cn}`} description={subject(selectedRow.event)} onClose={()=>setSelected(null)}>
      <div className="min-w-0 space-y-2">
        {selectedRow.event&&<div className="min-w-0 rounded-lg border border-line p-2 text-xs"><p className="font-semibold text-ink">{formatDate(selectedRow.event.tanggal)} · {selectedRow.event.hm==null?"HM kosong":formatHm(selectedRow.event.hm)+" HM"}</p><p className="break-words text-muted">{selectedRow.event.problem||subject(selectedRow.event)}</p><p className="text-muted">Catatan #{selectedRow.event.id}</p></div>}
        {selectedRow.issues.map((i)=><div key={i.label} className="min-w-0 rounded-lg border border-line p-2">
          <p className="break-words text-[13px] font-semibold text-ink">{i.label}</p>
          {i.detail&&<p className="mt-0.5 break-words text-xs text-muted">{i.detail}</p>}
          {i.relatedIds?.length?<ul className="mt-1 space-y-1">{i.relatedIds.map(id=>{const e=byId.get(id);return e?<li key={id} className="flex min-w-0 items-center justify-between gap-2 text-xs"><span className="min-w-0 break-words text-muted">#{id} · {formatDate(e.tanggal)} · {e.hm==null?"HM kosong":formatHm(e.hm)+" HM"}</span>{admin&&<Link to="/input" search={{edit:id}} className={buttonClass("secondary",{size:"sm"})+" shrink-0"}>Ubah</Link>}</li>:null;})}</ul>:null}
          {i.master&&<Link to="/master" search={{tab:i.master.tab,q:i.master.q}} className="mt-1 inline-flex text-xs font-semibold text-steel underline underline-offset-2">Lihat Master</Link>}
        </div>)}
        <div className="flex min-w-0 flex-wrap justify-end gap-1.5">
          {admin&&selectedRow.event&&<Link to="/input" search={{edit:selectedRow.event.id}} className={buttonClass("primary",{size:"sm"})}>Ubah catatan</Link>}
          {!unitDetail&&byUnit.has(selectedRow.cn)&&<Link to="/unit/$cn" params={{cn:selectedRow.cn}} className={buttonClass("secondary",{size:"sm"})}>Detail unit</Link>}
          <button type="button" className={buttonClass("secondary",{size:"sm"})} onClick={()=>setSelected(null)}>Tutup</button>
        </div>
      </div>
    </Modal>}
  </div>;
}
