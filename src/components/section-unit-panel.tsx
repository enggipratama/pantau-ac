import { PanelListControls } from "@/components/panel-list-controls";
import { Badge } from "@/components/ui/badge";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Search, Truck } from "lucide-react";
import { SectionCard, Modal } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { PageControls } from "@/components/ui/page-controls";
import { EmptyState } from "@/components/empty-state";
import { sectionOf } from "@/components/section-filter";
import { sectionUnitSummary } from "@/lib/section-unit-summary";
import { formatDate, formatHm } from "@/lib/format";
import type { EventRec, PartRow, UnitRec } from "@/lib/engine";
import { buttonClass } from "@/lib/button-style";

const n = (v:number)=>v.toLocaleString("id-ID");

export function SectionUnitPanel({ units, events, parts }: {units: UnitRec[];events:EventRec[];parts:PartRow[]}) {
  const groups = useMemo(()=>sectionUnitSummary(units, events, parts, sectionOf),[units,events,parts]);
  const [selected,setSelected]=useState<string|null>(null);
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(1);
  const [perPage,setPerPage]=useState(10);
  const group=groups.find(g=>g.name===selected);
  const filtered=group?.units.filter(({unit})=>[unit.cn,unit.model,unit.eqType,unit.kategori,unit.status].join(" ").toLowerCase().includes(query.trim().toLowerCase()))??[];
  const pageCount=Math.max(1,Math.ceil(filtered.length/perPage));
  const current=Math.min(page,pageCount);
  const visible=filtered.slice((current-1)*perPage,current*perPage);
  const open=(name:string)=>{setSelected(name);setQuery("");setPage(1);setPerPage(10);};
  return (
    <SectionCard title={<span className="flex items-center gap-2"><Truck className="size-4 text-steel" aria-hidden="true"/>Unit per Section</span>} description="Pilih Section untuk melihat unit dan riwayatnya." className="h-auto">
      {groups.length ? <div className="compact-record-grid compact-record-grid--five gap-1.5">
        {groups.map(g=><button key={g.name} type="button" onClick={()=>open(g.name)} aria-label={`Lihat ${n(g.total)} unit di Section ${g.name}`} className="flex min-w-0 items-center gap-2 rounded-xl border border-line px-2.5 py-2 text-left hover:bg-soft">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-ink" title={g.name}>{g.name}</span>
            <span className="block break-words text-[11px] text-muted">{n(g.active)} unit aktif · {n(g.total-g.active)} unit nonaktif · {n(g.recorded)} unit tercatat</span>
          </span>
          <span className="shrink-0 text-right text-xs font-semibold text-steel tabular-nums">{n(g.total)} unit<ChevronRight className="ml-1 inline size-4 align-middle text-muted" aria-hidden="true"/></span>
        </button>)}
      </div>:<EmptyState compact message="Belum ada unit pada Section yang dipilih."/>}
      <Modal open={Boolean(group)} title={group?`Unit · ${group.name}`:"Daftar unit"} description={group?`${n(group.total)} unit terdaftar · ${n(group.active)} unit aktif · ${n(group.total-group.active)} unit nonaktif`:undefined} onClose={()=>setSelected(null)} size="lg">
        {group?<div className="min-w-0 space-y-2">
          <p className="rounded-lg bg-soft px-2.5 py-1.5 text-xs text-muted">{n(group.recorded)} unit pernah dicatat · {n(group.unrecorded)} unit belum pernah dicatat · {n(group.installed)} part terakhir tercatat · {n(group.followUp)} part pada unit aktif perlu tindak lanjut{group.unknown?` · ${n(group.unknown)} part pada unit aktif datanya belum lengkap`:""}</p>
          <div className="panel-list-inline">
            <PanelListControls filter={<label className="relative block min-w-0"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true"/><Input className="pl-9" type="search" aria-label="Cari unit di Section ini" placeholder="Cari kode unit, model, kategori…" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></label>} pagination={filtered.length>10?<PageControls compact page={current} pageCount={pageCount} perPage={perPage} sizes={[10,20,50]} noun="Baris" onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}}/>:null}/>
            <p className="mt-1 text-xs text-muted" aria-live="polite">{n(filtered.length)} unit sesuai pencarian</p>
          </div>
          <div className="min-w-0 rounded-xl border border-line divide-y divide-line">
            {visible.length?visible.map(row=><Link key={row.unit.cn} to="/unit/$cn" params={{cn:row.unit.cn}} onClick={()=>setSelected(null)} className="flex min-w-0 items-center gap-2 px-2.5 py-2 text-left hover:bg-soft" aria-label={`Lihat riwayat unit ${row.unit.cn}`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2"><span className="font-mono text-[13px] font-bold text-steel">{row.unit.cn}</span><Badge tone={row.unit.status==="Aktif"?"ok":"history"}>{row.unit.status}</Badge></div>
                <p className="break-words text-xs text-muted">{[row.unit.model,row.unit.kategori].filter(Boolean).join(" · ")||"Model/kategori belum diisi"}</p>
                <p className="break-words text-xs text-muted">{n(row.replacements)} catatan ganti · {n(row.hmUpdates)} catatan HM · {n(row.installed)} part terakhir tercatat</p>
                <p className="break-words text-xs text-ink">{row.latest?`Terakhir: ${row.latest.jenis==="UPDATE HM"?(row.latest.problem||"Catat HM"):`Ganti ${row.latest.komponen||"part"}`} · ${formatDate(row.latest.tanggal)} · ${row.latest.hm==null?"HM kosong":formatHm(row.latest.hm)+" HM"}`:"Belum pernah dicatat"}</p>
              </div>
              <div className="max-w-[5.5rem] shrink-0 text-right"><span className="block break-words text-[11px] font-semibold text-muted">{row.followUp? `${n(row.followUp)} part perlu tindak lanjut`:""}</span><ChevronRight className="ml-auto size-4 text-muted" aria-hidden="true"/></div>
            </Link>):<EmptyState compact message="Tidak ada unit sesuai pencarian."/>}
          </div>
          <Link to="/master" search={{ section:group.name }} onClick={()=>setSelected(null)} className={buttonClass("secondary")}>Buka Data Master</Link>
        </div>:null}
      </Modal>
    </SectionCard>
  );
}
