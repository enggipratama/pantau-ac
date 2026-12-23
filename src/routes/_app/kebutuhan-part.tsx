import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PackageSearch, Download, CalendarRange, Layers3, AlertTriangle, Wrench, SlidersHorizontal, RotateCcw } from "lucide-react";
import { useSnapshot, useSiteKode } from "@/lib/role";
import { monthKey, monthLabel, isRealIsoDate, type PartRow } from "@/lib/engine";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { BentoGrid } from "@/components/ui/bento-grid";
import { Modal, Picker, ChipRow, FormGrid } from "@/components/ui";
import { DatePicker } from "@/components/date-picker";
import { DialogFooter } from "@/components/ui/dialog";
import { PageControls } from "@/components/ui/page-controls";
import { Panel } from "@/components/viz";
import { EmptyState } from "@/components/empty-state";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { partDetailRows } from "@/lib/chart-detail";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { SectionMultiPicker, matchesSections, sectionFilterLabel, sectionOf, sectionOptions } from "@/components/section-filter";

export const Route = createFileRoute("/_app/kebutuhan-part")({ component: ForecastPage });
const num = (n:number) => n.toLocaleString("id-ID");
const valid = (p:PartRow) => !!p.tglPlan && isRealIsoDate(p.tglPlan);
function ForecastPage() {
  const { parts, today } = useSnapshot();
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
  const filterCount = Number(sections.length>0)+Number(!!model)+Number(!!part);
  const monthOptions = Array.from({length:120},(_,i)=>{const d=new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7))-1+i,1));const value=d.toISOString().slice(0,7);return {value,label:monthLabel(value)};});
  const resetFilters = ()=>{setPeriod("monthly");setMonth(today.slice(0,7));setLastMonth(today.slice(0,7));setCustomStart(today);setCustom(today);setSections([]);setModel("");setPart("");setPage(1);};
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const active = parts.filter(p=>p.aktif);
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
  const future = rangeOK ? scoped.filter(p=>valid(p)&&p.tglPlan!>=today&&p.tglPlan!>=begin&&p.tglPlan!<=end) : [];
  const overdue = scoped.filter(p=>valid(p)&&p.tglPlan!<today);
  const unknown = scoped.filter(p=>!valid(p));
  const total = future.length + overdue.length;
  const names = Array.from(new Set([...future,...overdue].map(p=>p.komponen))).sort((a,b)=>a.localeCompare(b,"id"));
  const groups = names.map(name=>({name, future:future.filter(p=>p.komponen===name), overdue:overdue.filter(p=>p.komponen===name)})).sort((a,b)=>(b.future.length+b.overdue.length)-(a.future.length+a.overdue.length)||b.overdue.length-a.overdue.length);
  const palette = ["var(--color-steel)","var(--color-s-prepare)","var(--color-s-aman)","var(--color-s-urgent)","color-mix(in srgb, var(--color-steel) 55%, white)","var(--color-prepare)","color-mix(in srgb, var(--color-ok) 60%, white)","var(--color-danger)","color-mix(in srgb, var(--color-s-prepare) 55%, white)","var(--color-muted)"];
  const series = names.map((name,i)=>({name,key:"part"+i,color:palette[i%palette.length]}));
  const config: ChartConfig = Object.fromEntries(series.map(s=>[s.key,{label:s.name,color:s.color}]));
  const chartRow = (label:string, rows:PartRow[], detailKey:string) => ({label,detailKey,total:rows.length,...Object.fromEntries(series.map(s=>[s.key,rows.filter(p=>p.komponen===s.name).length]))});
  const months = [
    ...(overdue.length?[chartRow("Jadwal sudah lewat",overdue,"__overdue")]:[]),
    ...Array.from(new Set(future.map(p=>monthKey(p.tglPlan!)))).sort().map(key=>chartRow(monthLabel(key),future.filter(p=>monthKey(p.tglPlan!)===key),"__month:"+key)),
  ];
  const biggest = months.length ? [...months].sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,"id"))[0] : null;
  const seriesTotal = (name:string) => [...future,...overdue].filter(p=>p.komponen===name).length;
  const selectedMonth = detail?.startsWith("__month:") ? detail.slice(8) : null;
  const selected = detail==="__unknown" ? unknown : detail==="__overdue" ? overdue : selectedMonth ? future.filter(p=>monthKey(p.tglPlan!)===selectedMonth) : [...future,...overdue].filter(p=>p.komponen===detail);
  const detailTitle = detail==="__unknown" ? "Belum ada estimasi" : detail==="__overdue" ? "Jadwal ganti sudah lewat" : selectedMonth ? monthLabel(selectedMonth) : detail??"";
  const modalDescription = "Kebutuhan part · Site "+site+" · "+(rangeOK?formatDate(begin)+" – "+formatDate(end):"periode belum benar")+" · dihitung dari estimasi ganti berikutnya tiap part terpasang.";
  const pageCount = Math.max(1,Math.ceil(groups.length/perPage));
  const current = Math.min(page,pageCount);
  async function download(){
    setBusy(true);setError("");
    try {
      const X = await import("xlsx");
      const book = X.utils.book_new();
      const append = (name:string, rows:(string|number)[][]) => {const sheet=X.utils.aoa_to_sheet(rows);sheet["!cols"]=rows[0].map(()=>({wch:22}));X.utils.book_append_sheet(book,sheet,name);};
      append("Ringkasan",[["Site",site],["Periode",begin,end],["Tanggal acuan jadwal lewat",today],["Part","Jadwal mendatang (part)","Jadwal sudah lewat (part)","Total kebutuhan (part)"],...groups.map(g=>[g.name,g.future.length,g.overdue.length,g.future.length+g.overdue.length]),["TOTAL",future.length,overdue.length,total]]);
      const header=["Kode unit (unit)","Model","Section","Part","Sisa HM (HM)","Estimasi ganti","Status"];
      const row=(p:PartRow)=>[p.cn,p.model,p.section,p.komponen,p.sisaHm??"",p.tglPlan??"",p.status??""];
      append("Kebutuhan",[header,...future.map(row)]);
      append("Jadwal sudah lewat",[header,...overdue.map(row)]);
      append("Belum ada estimasi",[header,...unknown.map(row)]);
      X.writeFile(book,"MEKTEK-Kebutuhan-Part-"+site+"-"+begin+"_"+end+".xlsx");
    } catch {setError("Excel tidak bisa dibuat. Coba lagi.");} finally {setBusy(false);}
  }
  return <div className="min-w-0 space-y-2">
    <PageHeader icon={PackageSearch} eyebrow="Perencanaan" title="Kebutuhan Part" description="Estimasi ganti berikutnya di site yang dipilih." actions={<button type="button" className={btnPrimary+" !min-h-9 w-full sm:w-auto justify-center whitespace-nowrap px-3 text-[13px] md:!min-h-8"} aria-label="Unduh Excel" title="Unduh Excel" disabled={busy||!rangeOK} onClick={()=>void download()}><Download className="size-4 shrink-0" aria-hidden="true"/>{busy?"Menyiapkan…":"Unduh Excel"}</button>}/>
    <section aria-label="Filter kebutuhan part" className="min-w-0 rounded-2xl border border-line bg-card p-3">
      <div className="grid min-w-0 grid-cols-2 items-end gap-2 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] [&>*]:min-w-0 max-lg:[&>*:last-child:nth-child(odd)]:col-span-2">
        <div className="min-w-0"><Picker label="Periode" value={period} options={[{value:"monthly",label:"Bulanan"},{value:"range",label:"Multi-bulan"},{value:"custom",label:"Rentang tanggal"}]} onChange={v=>{setPeriod(v);setPage(1);}}/></div>
        {period!=="custom"&&<div className="min-w-0"><Picker label={period==="range"?"Bulan awal":"Bulan"} value={month} options={monthOptions} onChange={v=>{setMonth(v);if(lastMonth<v)setLastMonth(v);setPage(1);}}/></div>}
        {period==="range"&&<div className="min-w-0"><Picker label="Bulan akhir" value={lastMonth} options={monthOptions.filter(o=>o.value>=month)} onChange={v=>{setLastMonth(v);setPage(1);}}/></div>}
        {period==="custom"&&<><div className="min-w-0"><DatePicker label="Tanggal awal" value={customStart} onChange={v=>{setCustomStart(v);if(custom<v)setCustom(v);setPage(1);}}/></div><div className="min-w-0"><DatePicker label="Tanggal akhir"  value={custom} onChange={v=>{setCustom(v);setPage(1);}}/></div></>}
        <button type="button" className={btnSecondary+" w-full min-w-0 justify-center"} aria-label="Filter" title="Filter" onClick={()=>{setDraft({sections,model,part});setFiltersOpen(true);}}><SlidersHorizontal className="size-4 shrink-0" aria-hidden="true"/><span className="truncate">Filter{filterCount?" ("+filterCount+")":""}</span></button>
        <button type="button" className={btnSecondary+" w-full min-w-0 justify-center"} onClick={resetFilters} aria-label="Atur ulang filter" title="Atur ulang filter"><RotateCcw className="size-4 shrink-0" aria-hidden="true"/><span className="truncate">Atur ulang</span></button>
      </div>
      <p className="mt-2 text-xs text-muted">Periode <span className="font-semibold text-ink">{rangeOK?formatDate(begin)+" – "+formatDate(end):"rentang belum benar"}</span> · Jadwal ganti sebelum {formatDate(today)} yang sudah lewat tetap dihitung.</p>
      {filterCount>0&&<ChipRow className="mt-2">{[sections.length?sectionFilterLabel(sections):"",model&&"Model: "+model,part&&"Part: "+part].filter(Boolean).map(v=><span key={v} title={v} className="inline-flex min-h-8 max-w-full items-center rounded-lg border border-steel/40 bg-soft px-2.5 text-xs font-medium text-steel"><span className="truncate">{v}</span></span>)}</ChipRow>}
    </section>
    <Modal open={filtersOpen} title="Filter kebutuhan part" onClose={()=>setFiltersOpen(false)}>
      <form className="space-y-2.5" onSubmit={e=>{e.preventDefault();setSections(draft.sections);setModel(draft.model);setPart(draft.part);setPage(1);setFiltersOpen(false);}}>
        <FormGrid className="grid-cols-2 gap-2">
        <SectionMultiPicker value={draft.sections} options={sectionOptions(active)} onChange={v=>setDraft(d=>({...d,sections:v}))}/>
        <Picker label="Model" value={draft.model} options={options(active.map(p=>p.model))} onChange={v=>setDraft(d=>({...d,model:v}))}/>
        <div className="col-span-2"><Picker label="Part" value={draft.part} options={options(active.map(p=>p.komponen))} onChange={v=>setDraft(d=>({...d,part:v}))}/></div>
        </FormGrid>
        <DialogFooter><button type="button" className={btnSecondary} onClick={()=>setDraft({sections:[],model:"",part:""})}>Atur ulang</button><button type="submit" className={btnPrimary} aria-label="Terapkan filter" title="Terapkan filter">Terapkan</button></DialogFooter>
      </form>
    </Modal>
    {error&&<p role="alert" className="w-full rounded-xl border border-danger/40 bg-danger-bg px-3 py-2.5 text-[13px] text-danger">{error}</p>}
    <BentoGrid className="grid-cols-2 gap-2 sm:gap-2 lg:grid-cols-4">
      <KpiCard icon={Layers3} tone="ok" label="Total kebutuhan" value={rangeOK?num(total):"—"} unit="part" hint="Jadwal mendatang + sudah lewat"/>
      <KpiCard icon={CalendarRange} tone="steel" label="Jadwal mendatang" value={num(future.length)} unit="part" hint="Dalam periode dipilih"/>
      <KpiCard icon={Wrench} tone="danger" label="Jadwal sudah lewat" value={num(overdue.length)} unit="part" hint="Tanggal perkiraan sudah lewat" onClick={()=>openDetail("__overdue")}/>
      <KpiCard icon={AlertTriangle} tone="prepare" label="Belum ada perkiraan jadwal" value={num(unknown.length)} unit="part" hint="Periksa HM / target umur part" onClick={()=>openDetail("__unknown")}/>
    </BentoGrid>
    <div className="grid min-w-0 items-stretch gap-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] [&>*]:h-full">
    <Panel title="Per bulan" note="Tinggi batang = jumlah part (skala absolut mulai 0, sumbu dalam part). Ketuk batang untuk total, rincian jenis part, dan daftar unitnya." compact>
      {months.length?<><ChartContainer key={JSON.stringify(months)+names.join("|")} config={config} touchTooltip={false} className="h-60 touch-pan-y sm:h-56"><BarChart data={months} margin={{top:20,right:8,left:0,bottom:0}}><XAxis dataKey="label" tick={({x,y,payload}: {x:number;y:number;payload:{value:string}})=>{const words=String(payload.value).split(" ");const first=words[0]??"";const second=words.slice(1).join(" ");return <text x={x} y={y+10} textAnchor="middle" fontSize={10} fill="var(--color-muted)"><title>{String(payload.value)}</title><tspan x={x}>{first}</tspan>{second?<tspan x={x} dy={12}>{second}</tspan>:null}</text>;}} interval={0} height={42} tickLine={false}/><YAxis allowDecimals={false} width={40} domain={[0,"dataMax"]} tickFormatter={(value:number)=>value.toLocaleString("id-ID")} label={{value:"part",angle:-90,position:"insideLeft",fontSize:10,fill:"var(--color-muted)"}}/>{series.map((item,i)=><Bar key={item.key} dataKey={item.key} stackId="parts" className="cursor-pointer" onClick={(entry,index)=>{const key=entry?.payload?.detailKey??months[index]?.detailKey;if(typeof key==="string")openDetail(key);}} fill={item.color} maxBarSize={44} isAnimationActive={false}>{i===series.length-1?<LabelList dataKey="total" position="top" fontSize={11} formatter={(value:number)=>num(value)+" part"}/>:null}</Bar>)}</BarChart></ChartContainer><ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted" aria-label="Keterangan warna jenis part">{series.map(item=><li key={item.key} className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5" title={item.name}><span className="h-3 w-3 shrink-0 rounded-[4px]" style={{backgroundColor:item.color}} aria-hidden="true"/><span className="break-words">{item.name}</span><span className="shrink-0 font-semibold tabular-nums text-ink">{num(seriesTotal(item.name))} part · {total>0?(seriesTotal(item.name)/total*100).toLocaleString("id-ID",{maximumFractionDigits:1}):"0"}%</span></li>)}</ul>
      <p className="mt-1 text-[11px] leading-snug text-muted">Warna = jenis part; persen legenda = bagian dari total kebutuhan {num(total)} part. Kelompok “Jadwal sudah lewat” bukan bulan — isinya part yang perkiraan gantinya sebelum {formatDate(today)}.</p>
      <dl className="mt-auto grid grid-cols-3 items-stretch gap-2 border-t border-line pt-2 text-[11px]">
        <div className="min-w-0"><dt className="break-words text-muted">Total kebutuhan</dt><dd className="text-sm font-bold tabular-nums text-ink">{num(total)} part</dd></div>
        <div className="min-w-0"><dt className="break-words text-muted">Jadwal sudah lewat</dt><dd className="text-sm font-bold tabular-nums text-danger">{num(overdue.length)} part{total>0?<span className="block text-[11px] font-normal text-muted">{(overdue.length/total*100).toLocaleString("id-ID",{maximumFractionDigits:1})}% dari total kebutuhan</span>:null}</dd></div>
        <div className="min-w-0"><dt className="break-words text-muted">Kelompok terbesar</dt><dd className="break-words text-sm font-bold tabular-nums text-ink">{biggest ? (biggest.label==="Jadwal sudah lewat" ? `sudah lewat jadwal (${num(biggest.total)} part)` : `${biggest.label} (${num(biggest.total)} part)`) : "-"}</dd></div>
      </dl></>:<EmptyState compact message="Tidak ada estimasi di periode ini."/>}
    </Panel>
    <Panel title="Per jenis part" note="Total kebutuhan = jadwal mendatang + jadwal sudah lewat." compact>
      <div className="min-w-0 overflow-x-auto rounded-2xl border border-line bg-card lg:max-h-[24rem] lg:overflow-auto">
      <table className="w-full min-w-[17.5rem] table-fixed text-left text-[13px] sm:min-w-[24rem]"><colgroup><col/><col className="hidden w-28 sm:table-column"/><col className="w-24"/><col className="w-24"/></colgroup>
        <thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted"><tr>
          <th className="h-10 px-3 py-2 font-semibold">Part</th>
          <th className="hidden h-10 px-3 py-2 text-right font-semibold sm:table-cell">Mendatang (part)</th>
          <th className="h-10 px-3 py-2 text-right font-semibold" title="Jadwal ganti sudah lewat">Jadwal lewat (part)</th>
          <th className="h-10 px-3 py-2 text-right font-semibold">Total (part)</th>
        </tr></thead>
        <tbody>
        {groups.slice((current-1)*perPage,current*perPage).map(g=><tr key={g.name} className="cursor-pointer border-t border-line/70 even:bg-soft/30 hover:bg-soft" onClick={()=>openDetail(g.name)}>
          <td className="px-3 py-2 font-semibold"><button type="button" className="flex min-h-9 w-full items-center break-words text-left font-semibold" title={g.name} aria-label={"Lihat detail kebutuhan "+g.name} onClick={(e)=>{e.stopPropagation();openDetail(g.name);}}>{g.name}</button></td>
          <td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums text-steel sm:table-cell">{num(g.future.length)} <span className="text-[11px] font-normal text-muted">part</span></td>
          <td className={`whitespace-nowrap px-3 py-2 text-right tabular-nums sm:px-3 ${g.overdue.length>0?"font-bold text-danger":"text-muted"}`}>{num(g.overdue.length)} <span className="text-[11px] font-normal text-muted">part</span></td>
          <td className="whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums sm:px-3">{num(g.future.length+g.overdue.length)} <span className="text-[11px] font-normal text-muted">part</span></td>
        </tr>)}
        </tbody>
        {groups.length>0&&<tfoot><tr className="border-t border-line bg-soft/50 text-[13px] font-bold">
          <td className="truncate px-3 py-2" title="Total semua jenis">Semua jenis part</td>
          <td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums sm:table-cell">{num(future.length)} <span className="text-[11px] font-normal text-muted">part</span></td>
          <td className={`whitespace-nowrap px-2.5 py-2.5 text-right tabular-nums sm:px-3 ${overdue.length>0?"text-danger":""}`}>{num(overdue.length)} <span className="text-[11px] font-normal text-muted">part</span></td>
          <td className="whitespace-nowrap px-2.5 py-2.5 text-right tabular-nums sm:px-3">{num(total)} <span className="text-[11px] font-normal text-muted">part</span></td>
        </tr></tfoot>}
      </table>
      </div>
      {!groups.length&&<EmptyState compact message="Tidak ada kebutuhan."/>}
      {groups.length>0&&<div className="mt-auto grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-1 py-2 [&_[data-slot=page-controls]]:w-full [&_[data-slot=page-controls]]:justify-end border-t border-line">
        <p className="text-xs tabular-nums text-muted">{Math.min(groups.length,(current-1)*perPage+1).toLocaleString("id-ID")}–{Math.min(current*perPage,groups.length).toLocaleString("id-ID")} dari {groups.length.toLocaleString("id-ID")} jenis</p>
        <PageControls page={current} pageCount={pageCount} perPage={perPage} sizes={[10,20,50]} onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}} noun="Part"/>
      </div>}
    </Panel>
    </div>
    <dl className="grid min-w-0 grid-cols-2 items-stretch gap-2 rounded-xl border border-line bg-soft px-3 py-2.5 text-xs sm:grid-cols-3 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
      <div className="flex h-full min-w-0 flex-col"><dt className="font-medium text-muted">Cakupan</dt><dd className="mt-0.5 font-semibold text-ink">1 ganti berikutnya per part terpasang</dd></div>
      <div className="flex h-full min-w-0 flex-col"><dt className="font-medium text-muted">Bukan</dt><dd className="mt-0.5 font-semibold text-ink">Pengadaan bersih</dd></div>
      <div className="flex h-full min-w-0 flex-col"><dt className="font-medium text-muted">Tanpa estimasi</dt><dd className="mt-0.5 font-semibold text-ink">Bukan kebutuhan nol</dd></div>
    </dl>
    <ChartDetailPopup detail={detail===null?null:{title:detailTitle,description:modalDescription,rows:partDetailRows([...selected].sort((a,b)=>(a.tglPlan??"9999").localeCompare(b.tglPlan??"9999"))),unit:"part",groupLabel:"Jenis Part",grouped:true}} onClose={()=>setDetail(null)}/>
  </div>;
}
