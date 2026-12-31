import { missingPartDataText, partPlanRateText, absolutePartTarget, partTargetDateLabel } from "@/lib/part-data-label";
import { displaySisaHm } from "@/lib/part-display";
import { STATUS_SHORT_LABEL } from "@/lib/status-label";
import { filterTriggerLabel } from "@/lib/filter-label";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PackageSearch, Download, CalendarRange, Layers3, AlertTriangle, Wrench, SlidersHorizontal, RotateCcw } from "lucide-react";
import { useSnapshot, useSiteKode } from "@/lib/role";
import { activeUnitInstalledParts } from "@/lib/operational-parts";
import { partitionPartNeed } from "@/lib/part-need";
import { monthKey, monthLabel, isRealIsoDate, type PartRow } from "@/lib/engine";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { BentoGrid } from "@/components/ui/bento-grid";
import { Modal, Picker, FormGrid } from "@/components/ui";
import { DatePicker } from "@/components/date-picker";
import { DialogFooter } from "@/components/ui/dialog";
import { PageControls } from "@/components/ui/page-controls";
import { Panel } from "@/components/viz";
import { EmptyState } from "@/components/empty-state";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { partDetailRows } from "@/lib/chart-detail";
import { AnalyticsChart } from "@/components/ui/chart";
import { ChartDetailList } from "@/components/excel-charts";
import { SectionMultiPicker, matchesSections, sectionFilterLabel, sectionOf, sectionOptions } from "@/components/section-filter";

export const Route = createFileRoute("/_app/kebutuhan-part")({ component: ForecastPage });
const num = (n:number) => n.toLocaleString("id-ID");
const valid = (p:PartRow) => !!p.tglPlan && isRealIsoDate(p.tglPlan);
function ForecastPage() {
  const { parts, units, today } = useSnapshot();
  const site = useSiteKode().toLocaleUpperCase("id-ID");
  const [period,setPeriod] = useState("monthly");
  const [month,setMonth] = useState(today.slice(0,7));
  const [lastMonth,setLastMonth] = useState(today.slice(0,7));
  const [customStart,setCustomStart] = useState(today);
  const [custom,setCustom] = useState(today);
  const [sections,setSections] = useState<string[]>([]);
  const [model,setModel] = useState("");
  const [part,setPart] = useState("");
  const [detail,setDetail] = useState<string|null>(null);
  const openDetail = (key:string) => setDetail(key);
  const [page,setPage] = useState(1);
  const [perPage,setPerPage] = useState(10);
  const [filtersOpen,setFiltersOpen] = useState(false);
  const [draft,setDraft] = useState({sections:[] as string[],model:"",part:""});
  const filterLabels = [sections.length?sectionFilterLabel(sections):"",model&&"Model: "+model,part&&"Part: "+part].filter(Boolean);
  const monthOptions = Array.from({length:120},(_,i)=>{const d=new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7))-1+i,1));const value=d.toISOString().slice(0,7);return {value,label:monthLabel(value)};});
  const resetFilters = ()=>{setPeriod("monthly");setMonth(today.slice(0,7));setLastMonth(today.slice(0,7));setCustomStart(today);setCustom(today);setSections([]);setModel("");setPart("");setPage(1);};
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const active = activeUnitInstalledParts(parts,units);
  const outsideActive=parts.filter(p=>p.aktif).length-active.length;
  const options = (values:string[]) => [{value:"",label:"Semua"},...Array.from(new Set(values.filter(Boolean))).sort((a,b)=>a.localeCompare(b,"id")).map(v=>({value:v,label:v}))];
  const scoped = active.filter(p=>matchesSections(sectionOf(p),sections)&&(!model||p.model===model)&&(!part||p.komponen===part));
  const monthEnd = (m:string) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) return "";
    const [y,n]=m.split("-").map(Number);
    return m+"-"+String(new Date(Date.UTC(y,n,0)).getUTCDate()).padStart(2,"0");
  };
  const begin = period==="custom" ? customStart : month+"-01";
  const end = period==="custom" ? custom : monthEnd(period==="range"?lastMonth:month);
  const rangeOK = isRealIsoDate(begin)&&isRealIsoDate(end)&&end>=begin&&end>=today;
  const {future,confirmed:overdue,waiting,unknown} = partitionPartNeed(scoped,today,begin,end,rangeOK);
  const total = future.length + overdue.length;
  const needLabel = (p:PartRow) => overdue.includes(p) ? "Perlu ganti" : waiting.includes(p) ? "Cek HM" : future.includes(p) ? "Estimasi kebutuhan" : "Jadwal belum lengkap";
  const names = Array.from(new Set([...future,...overdue].map(p=>p.komponen))).sort((a,b)=>a.localeCompare(b,"id"));
  const groups = names.map(name=>({name, future:future.filter(p=>p.komponen===name), overdue:overdue.filter(p=>p.komponen===name)})).sort((a,b)=>(b.future.length+b.overdue.length)-(a.future.length+a.overdue.length)||b.overdue.length-a.overdue.length);
  const palette = ["#356a9a","#8759a7","#1b827e","#ae5d88","#5b69b1","#9b7655","#537c9e","#6e8c35","#9d577f","#4a8fa6","#7865a3","#a07e31","#397d68","#ab6a47"];
  const series = names.map((name,i)=>({name,key:"part"+i,color:palette[i]??`hsl(${(i*137.508)%360} 45% 45%)`}));
  const chartRow = (label:string, rows:PartRow[], detailKey:string) => ({label,detailKey,total:rows.length,...Object.fromEntries(series.map(s=>[s.key,rows.filter(p=>p.komponen===s.name).length]))});
  const months = [
    ...(overdue.length?[chartRow("Perlu ganti",overdue,"__overdue")]:[]),
    ...Array.from(new Set(future.map(p=>monthKey(p.tglPlan!)))).sort().map(key=>chartRow(monthLabel(key),future.filter(p=>monthKey(p.tglPlan!)===key),"__month:"+key)),
  ];
  const biggest = months.length ? [...months].sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,"id"))[0] : null;
  const seriesTotal = (name:string) => [...future,...overdue].filter(p=>p.komponen===name).length;
  const selectedMonth = detail?.startsWith("__month:") ? detail.slice(8) : null;
  const selected = detail==="__waiting" ? waiting : detail==="__unknown" ? unknown : detail==="__overdue" ? overdue : detail==="__future" ? future : detail==="__total" ? [...future,...overdue] : selectedMonth ? future.filter(p=>monthKey(p.tglPlan!)===selectedMonth) : [...future,...overdue].filter(p=>p.komponen===detail);
  const detailTitle = detail==="__waiting" ? "Perlu update HM" : detail==="__unknown" ? "Jadwal belum lengkap" : detail==="__overdue" ? "Perlu ganti" : detail==="__future" ? "Perkiraan dalam periode" : detail==="__total" ? "Total kebutuhan" : selectedMonth ? monthLabel(selectedMonth) : detail??"";
  const periodLabel = rangeOK?formatDate(begin)+" – "+formatDate(end):"periode belum benar";
  const modalDescription = "Site "+site+" · "+(detail==="__unknown"
    ? "Belum ada tanggal perkiraan · tidak dihitung dalam total."
    : detail==="__waiting" ? "Cek HM terbaru: estimasi telah tiba/lewat atau HM tidak valid. Di luar total."
    : detail==="__overdue" ? "HM aktual mencapai target, tanpa batas periode."
    : detail==="__future" || selectedMonth ? "Mendatang dalam periode "+(selectedMonth?monthLabel(selectedMonth):periodLabel)+"."
    : detail==="__total" ? "Estimasi "+periodLabel+" + semua HM mencapai target."
    : "Estimasi "+periodLabel+" + semua HM mencapai target.")+" · Unit aktif · satu penggantian berikutnya per part.";
  const pageCount = Math.max(1,Math.ceil(groups.length/perPage));
  const current = Math.min(page,pageCount);
  async function download(){
    setBusy(true);setError("");
    try {
      const X = await import("xlsx");
      const book = X.utils.book_new();
      const append = (name:string, rows:(string|number)[][]) => {const sheet=X.utils.aoa_to_sheet(rows);sheet["!cols"]=rows[0].map(()=>({wch:22}));X.utils.book_append_sheet(book,sheet,name);};
      append("Ringkasan",[["Site",site],["Periode",begin,end],["Tanggal acuan",today],["Cakupan","Unit aktif saja"],["Part di luar unit aktif",outsideActive],["Part","Estimasi periode (part)","Perlu ganti (part)","Total kebutuhan (part)"],...groups.map(g=>[g.name,g.future.length,g.overdue.length,g.future.length+g.overdue.length]),["TOTAL",future.length,overdue.length,total],["Perlu update HM",waiting.length],["Jadwal belum lengkap",unknown.length]]);
      const header=["Kode unit (unit)","Model","Section","Part","Tanggal ganti","HM saat ganti (HM)","HM terakhir (HM)","Tanggal HM terakhir","Target umur (HM)","HM target ganti (HM)","HM/hari | Acuan","Sisa HM aktual (HM)","Tanggal target","Dasar tanggal target","Status part","Klasifikasi kebutuhan","Data yang kurang"];
      const row=(p:PartRow)=>[p.cn,p.model,p.section,p.komponen,p.tglGanti,p.hmGanti??"",p.hmTerakhir??"",p.hmTerakhir==null?"":p.tglHm,p.spoHm??"",absolutePartTarget(p)??"",partPlanRateText(p),displaySisaHm(p,today)??"",p.tglPlan??"",partTargetDateLabel(p),p.status?STATUS_SHORT_LABEL[p.status]:"Data belum lengkap",needLabel(p),!valid(p)?missingPartDataText(p):""];
      append("Estimasi periode",[header,...future.map(row)]);
      append("Perlu ganti",[header,...overdue.map(row)]);
      append("Perlu update HM",[header,...waiting.map(row)]);
      append("Data jadwal belum lengkap",[header,...unknown.map(row)]);
      X.writeFile(book,"MEKTEK-Kebutuhan-Part-"+site+"-"+begin+"_"+end+".xlsx");
    } catch {setError("Excel tidak bisa dibuat. Coba lagi.");} finally {setBusy(false);}
  }
  return <div className="min-w-0 space-y-2">
    <PageHeader icon={PackageSearch} title="Kebutuhan Part" description="Unit aktif · berdasarkan HM aktual dan estimasi, bukan stok atau PO." actions={<button type="button" className={btnPrimary+" !min-h-9 w-full sm:w-auto justify-center whitespace-nowrap px-3 text-[13px] md:!min-h-8"} aria-label="Unduh Excel" title="Unduh Excel" disabled={busy||!rangeOK} onClick={()=>void download()}><Download className="size-4 shrink-0" aria-hidden="true"/>{busy?"Menyiapkan…":"Unduh Excel"}</button>}/>
    <section aria-label="Filter kebutuhan part" className="min-w-0 max-w-full lg:w-fit">
      <div className="grid min-w-0 grid-cols-2 items-end gap-2 lg:flex lg:flex-wrap lg:items-end lg:[&>div]:w-44 [&>*]:min-w-0 max-lg:[&>*:last-child:nth-child(odd)]:col-span-2">
        <div className="min-w-0"><Picker label="Periode" value={period} options={[{value:"monthly",label:"Bulanan"},{value:"range",label:"Multi-bulan"},{value:"custom",label:"Rentang tanggal"}]} onChange={v=>{setPeriod(v);setPage(1);}}/></div>
        {period!=="custom"&&<div className="min-w-0"><Picker label={period==="range"?"Bulan awal":"Bulan"} value={month} options={monthOptions} onChange={v=>{setMonth(v);if(lastMonth<v)setLastMonth(v);setPage(1);}}/></div>}
        {period==="range"&&<div className="min-w-0"><Picker label="Bulan akhir" value={lastMonth} options={monthOptions.filter(o=>o.value>=month)} onChange={v=>{setLastMonth(v);setPage(1);}}/></div>}
        {period==="custom"&&<><div className="min-w-0"><DatePicker label="Tanggal awal" value={customStart} onChange={v=>{setCustomStart(v);if(custom<v)setCustom(v);setPage(1);}}/></div><div className="min-w-0"><DatePicker label="Tanggal akhir"  value={custom} onChange={v=>{setCustom(v);setPage(1);}}/></div></>}
        <button type="button" className={btnSecondary+" w-full lg:w-auto min-w-0 justify-center"} aria-label="Filter" title={filterLabels.join(" · ")||"Filter kebutuhan"} onClick={()=>{setDraft({sections,model,part});setFiltersOpen(true);}}><SlidersHorizontal className="size-4 shrink-0" aria-hidden="true"/><span className="truncate">{filterTriggerLabel(filterLabels,"Filter lainnya")}</span></button>
        <button type="button" className={btnSecondary+" w-full lg:w-auto min-w-0 justify-center"} onClick={resetFilters} aria-label="Atur ulang filter" title="Atur ulang filter"><RotateCcw className="size-4 shrink-0" aria-hidden="true"/><span className="truncate">Atur ulang</span></button>
      </div>
      <p className="mt-2 text-xs text-muted">Periode <span className="font-semibold text-ink">{rangeOK?formatDate(begin)+" – "+formatDate(end):"rentang belum benar"}</span> · Perlu ganti: semua periode.{outsideActive>0?` ${num(outsideActive)} part di luar unit aktif tidak dihitung.`:""}</p>

    </section>
    <Modal open={filtersOpen} title="Filter kebutuhan part" onClose={()=>setFiltersOpen(false)}>
      <form className="space-y-2" onSubmit={e=>{e.preventDefault();setSections(draft.sections);setModel(draft.model);setPart(draft.part);setPage(1);setFiltersOpen(false);}}>
        <FormGrid className="grid-cols-2 gap-2">
        <SectionMultiPicker value={draft.sections} options={sectionOptions(active)} onChange={v=>setDraft(d=>({...d,sections:v}))}/>
        <Picker label="Model" value={draft.model} options={options(active.map(p=>p.model))} onChange={v=>setDraft(d=>({...d,model:v}))}/>
        <div className="col-span-2"><Picker label="Part" value={draft.part} options={options(active.map(p=>p.komponen))} onChange={v=>setDraft(d=>({...d,part:v}))}/></div>
        </FormGrid>
        <DialogFooter><button type="button" className={btnSecondary} onClick={()=>setDraft({sections:[],model:"",part:""})}>Atur ulang</button><button type="submit" className={btnPrimary} aria-label="Terapkan filter" title="Terapkan filter">Terapkan</button></DialogFooter>
      </form>
    </Modal>
    {error&&<p role="alert" className="w-full rounded-xl border border-danger/40 bg-danger-bg px-3 py-2.5 text-[13px] text-danger">{error}</p>}
    <BentoGrid layout="status">
      <KpiCard icon={Layers3} tone="ok" label="Kebutuhan | Total" value={rangeOK?num(total):"—"} unit="part" hint="Perlu ganti + estimasi" onClick={rangeOK?()=>openDetail("__total"):undefined}/>
      <KpiCard icon={CalendarRange} tone="steel" label="Estimasi | Periode" value={rangeOK?num(future.length):"—"} unit="part" hint={rangeOK?"Setelah hari ini":"Periode belum valid"} onClick={rangeOK?()=>openDetail("__future"):undefined}/>
      <KpiCard icon={Wrench} tone="danger" label="Perlu ganti" value={num(overdue.length)} unit="part" hint="Berdasarkan HM aktual" onClick={()=>openDetail("__overdue")}/>
      <KpiCard icon={AlertTriangle} tone="prepare" label="Perlu update HM" value={num(waiting.length)} unit="part" hint="Cek HM terbaru · di luar total" onClick={()=>openDetail("__waiting")}/>
      <KpiCard icon={AlertTriangle} tone="prepare" label="Jadwal belum lengkap" value={num(unknown.length)} unit="part" hint="Belum ada tanggal · di luar total" onClick={()=>openDetail("__unknown")}/>
    </BentoGrid>
    <div className="grid min-w-0 items-start gap-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
    <Panel naturalHeight title="Kebutuhan per bulan" note="Perlu ganti: semua periode · ketuk batang." compact>
      {months.length?<><AnalyticsChart label="Perkiraan kebutuhan part per bulan" labels={months.map(row=>row.label)} series={series.map(item=>({label:item.name,color:item.color,values:months.map(row=>Number((row as Record<string,unknown>)[item.key]??0))}))} totals={months.map(row=>row.total)} stacked unit="part" wrapDates maxBar={44} className="h-48 sm:h-56" onPick={index=>{const row=months[index];if(row)openDetail(row.detailKey);}} /><ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted" aria-label="Keterangan warna jenis part">{series.map(item=><li key={item.key} className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5" title={item.name}><span className="h-3 w-3 shrink-0 rounded-[4px]" style={{backgroundColor:item.color}} aria-hidden="true"/><span className="break-words">{item.name}</span><span className="shrink-0 font-semibold tabular-nums text-ink">{num(seriesTotal(item.name))} part · {total>0?(seriesTotal(item.name)/total*100).toLocaleString("id-ID",{maximumFractionDigits:1}):"0"}%</span></li>)}</ul><ChartDetailList items={months.map(row=>({key:row.detailKey,label:`${row.label} — ${num(row.total)} part`,onPick:()=>openDetail(row.detailKey)}))} />
      <dl className="mt-auto grid grid-cols-2 items-stretch gap-2 border-t border-line pt-2 text-[11px]">
        <div className="min-w-0"><dt className="break-words text-muted">Perlu ganti</dt><dd className="text-sm font-bold tabular-nums text-danger">{num(overdue.length)} part{total>0?<span className="block text-[11px] font-normal text-muted">{(overdue.length/total*100).toLocaleString("id-ID",{maximumFractionDigits:1})}% dari total kebutuhan</span>:null}</dd></div>
        <div className="min-w-0"><dt className="break-words text-muted">Kebutuhan terbesar</dt><dd className="break-words text-sm font-bold tabular-nums text-ink">{biggest ? (biggest.label==="Perlu ganti" ? `Perlu ganti (${num(biggest.total)} part)` : `${biggest.label} (${num(biggest.total)} part)`) : "-"}</dd></div>
      </dl></>:<EmptyState compact message="0 part sesuai periode." action={{label:"Atur ulang",onClick:resetFilters}}/>}
    </Panel>
    <Panel naturalHeight title="Kebutuhan per jenis" note="Estimasi periode + part perlu ganti." compact>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
      {groups.length ? <>
      <div className="min-w-0 overflow-x-auto lg:max-h-[24rem] lg:overflow-auto" role="region" aria-label="Tabel kebutuhan part per jenis" tabIndex={0}>
      <table className="readable-data-table w-full min-w-[20rem] table-auto text-left text-[13px] sm:min-w-[24rem]"><colgroup><col/><col className="w-[5rem] sm:w-24"/><col className="w-[4.5rem] sm:w-24"/><col className="w-[4.5rem] sm:w-20"/></colgroup>
        <thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted"><tr>
          <th scope="col" className="h-10 whitespace-nowrap px-3 py-2 font-semibold">Part</th>
          <th scope="col" className="h-10 whitespace-nowrap px-1.5 py-2 text-right font-semibold sm:px-3" title="Estimasi periode (part)">Estimasi</th>
          <th scope="col" className="h-10 whitespace-nowrap px-1.5 py-2 text-right font-semibold sm:px-3" title="Perlu ganti (part)">Perlu ganti</th>
          <th scope="col" className="h-10 whitespace-nowrap px-3 py-2 text-right font-semibold" title="Total kebutuhan (part)">Total</th>
        </tr></thead>
        <tbody>
        {groups.slice((current-1)*perPage,current*perPage).map(g=><tr key={g.name} className="cursor-pointer border-t border-line/70 even:bg-soft/50 hover:bg-soft" onClick={()=>openDetail(g.name)}>
          <td className="min-w-0 px-3 py-2 font-semibold"><button type="button" className="block min-h-8 w-full min-w-0 truncate text-left font-semibold leading-8" title={g.name} aria-label={"Lihat detail kebutuhan "+g.name} onClick={(e)=>{e.stopPropagation();openDetail(g.name);}}>{g.name}</button></td>
          <td className="whitespace-nowrap px-1.5 py-2 text-right tabular-nums text-steel sm:px-3">{num(g.future.length)} part</td>
          <td className={`whitespace-nowrap px-1.5 py-2 text-right tabular-nums sm:px-3 ${g.overdue.length>0?"font-bold text-danger":"text-muted"}`}>{num(g.overdue.length)} part</td>
          <td className="whitespace-nowrap px-1.5 py-2 text-right font-bold tabular-nums sm:px-3">{num(g.future.length+g.overdue.length)} part</td>
        </tr>)}
        </tbody>
        <tfoot><tr className="border-t border-line bg-soft/50 text-[13px] font-bold">
          <td className="truncate px-3 py-2" title="Total semua jenis part">Total</td>
          <td className="whitespace-nowrap px-1.5 py-2 text-right tabular-nums sm:px-3">{num(future.length)} part</td>
          <td className={`whitespace-nowrap px-1.5 py-2 text-right tabular-nums sm:px-3 ${overdue.length>0?"text-danger":""}`}>{num(overdue.length)} part</td>
          <td className="whitespace-nowrap px-1.5 py-2 text-right tabular-nums sm:px-3">{num(total)} part</td>
        </tr></tfoot>
      </table>
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 sm:px-4">
        <p className="min-w-0 text-xs tabular-nums text-muted" aria-live="polite">{Math.min(groups.length,(current-1)*perPage+1).toLocaleString("id-ID")}–{Math.min(current*perPage,groups.length).toLocaleString("id-ID")} dari {groups.length.toLocaleString("id-ID")} jenis</p>
        <PageControls page={current} pageCount={pageCount} perPage={perPage} sizes={[10,20,50]} onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}} noun="Baris"/>
      </div>
      </> : <EmptyState compact message="0 part sesuai filter." action={{label:"Atur ulang",onClick:resetFilters}} />}
      </div>
    </Panel>
    </div>
    <dl className="grid min-w-0 grid-cols-2 items-stretch gap-2 rounded-xl border border-line bg-soft px-3 py-2.5 text-xs sm:grid-cols-3 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
      <div className="flex min-w-0 flex-col"><dt className="font-medium text-muted">Cakupan</dt><dd className="mt-0.5 font-semibold text-ink">Satu penggantian berikutnya per part</dd></div>
      <div className="flex h-full min-w-0 flex-col"><dt className="font-medium text-muted">Perkiraan kebutuhan</dt><dd className="mt-0.5 font-semibold text-ink">Belum memperhitungkan stok atau PO</dd></div>
      <div className="flex h-full min-w-0 flex-col"><dt className="font-medium text-muted">Jadwal belum lengkap</dt><dd className="mt-0.5 font-semibold text-ink">Di luar total · buka rincian</dd></div>
    </dl>
    <ChartDetailPopup detail={detail===null?null:{title:detailTitle,description:modalDescription,rows:[...selected].sort((a,b)=>(a.tglPlan??"9999").localeCompare(b.tglPlan??"9999")).flatMap(p=>partDetailRows([p]).map(row=>({...row,facts:[{label:"Kebutuhan",value:needLabel(p)},...(row.facts??[])]}))),unit:"part",groupLabel:"Jenis Part",grouped:false}} onClose={()=>setDetail(null)}/>
  </div>;
}
