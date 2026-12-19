import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PackageSearch, Download, CalendarRange, Layers3, AlertTriangle, Wrench, SlidersHorizontal, RotateCcw, Search } from "lucide-react";
import { useSnapshot, useSiteKode, useSiteName } from "@/lib/role";
import { useMediaQuery } from "@/lib/use-media";
import { monthKey, monthLabel, isRealIsoDate, type PartRow } from "@/lib/engine";
import { formatDate, formatHm } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { BentoGrid } from "@/components/ui/bento-grid";
import { Modal, PaginationBar, Picker, ChipRow, FormGrid, StatusBadge } from "@/components/ui";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { RowAction } from "@/components/row-action";
import { DatePicker } from "@/components/date-picker";
import { Panel } from "@/components/viz";
import { EmptyState } from "@/components/empty-state";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";

export const Route = createFileRoute("/_app/kebutuhan-part")({ component: ForecastPage });
const num = (n:number) => n.toLocaleString("id-ID");
const valid = (p:PartRow) => !!p.tglPlan && isRealIsoDate(p.tglPlan);
function ForecastPage() {
  const { parts, today } = useSnapshot();
  const site = useSiteKode();
  const siteNama = useSiteName() || site;
  const wide = useMediaQuery("(min-width: 768px)");
  const [period,setPeriod] = useState("monthly");
  const [month,setMonth] = useState(today.slice(0,7));
  const [lastMonth,setLastMonth] = useState(today.slice(0,7));
  const [customStart,setCustomStart] = useState(today);
  const [custom,setCustom] = useState(today);
  const [section,setSection] = useState("");
  const [model,setModel] = useState("");
  const [part,setPart] = useState("");
  const [detail,setDetail] = useState<string|null>(null);
  const openDetail = (key:string) => { setDetailQuery(""); setDetail(key); };
  const [page,setPage] = useState(1);
  const [perPage,setPerPage] = useState(10);
  const [filtersOpen,setFiltersOpen] = useState(false);
  const [detailQuery,setDetailQuery] = useState("");
  const [draft,setDraft] = useState({section:"",model:"",part:""});
  const filterCount = Number(!!section)+Number(!!model)+Number(!!part);
  const monthOptions = Array.from({length:120},(_,i)=>{const d=new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7))-1+i,1));const value=d.toISOString().slice(0,7);return {value,label:monthLabel(value)};});
  const resetFilters = ()=>{setPeriod("monthly");setMonth(today.slice(0,7));setLastMonth(today.slice(0,7));setCustomStart(today);setCustom(today);setSection("");setModel("");setPart("");setPage(1);};
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const active = parts.filter(p=>p.aktif);
  const options = (values:string[]) => [{value:"",label:"Semua"},...Array.from(new Set(values.filter(Boolean))).sort((a,b)=>a.localeCompare(b,"id")).map(v=>({value:v,label:v}))];
  const scoped = active.filter(p=>(!section||p.section===section)&&(!model||p.model===model)&&(!part||p.komponen===part));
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
    ...(overdue.length?[chartRow("Lewat jadwal",overdue,"__overdue")]:[]),
    ...Array.from(new Set(future.map(p=>monthKey(p.tglPlan!)))).sort().map(key=>chartRow(monthLabel(key),future.filter(p=>monthKey(p.tglPlan!)===key),"__month:"+key)),
  ];
  const selectedMonth = detail?.startsWith("__month:") ? detail.slice(8) : null;
  const selected = detail==="__unknown" ? unknown : detail==="__overdue" ? overdue : selectedMonth ? future.filter(p=>monthKey(p.tglPlan!)===selectedMonth) : [...future,...overdue].filter(p=>p.komponen===detail);
  const detailTitle = detail==="__unknown" ? "Belum ada estimasi" : detail==="__overdue" ? "Lewat jadwal" : selectedMonth ? monthLabel(selectedMonth) : detail??"";
  const groupedDetail = !!selectedMonth||detail==="__overdue"||detail==="__unknown";
  const modalDescription = groupedDetail ? detailTitle+" · "+siteNama : siteNama+" · "+(rangeOK?formatDate(begin)+" – "+formatDate(end):"");
  const pageCount = Math.max(1,Math.ceil(groups.length/perPage));
  const current = Math.min(page,pageCount);
  async function download(){
    setBusy(true);setError("");
    try {
      const X = await import("xlsx");
      const book = X.utils.book_new();
      const append = (name:string, rows:(string|number)[][]) => {const sheet=X.utils.aoa_to_sheet(rows);sheet["!cols"]=rows[0].map(()=>({wch:22}));X.utils.book_append_sheet(book,sheet,name);};
      append("Ringkasan",[["Site",site],["Periode",begin,end],["Tanggal acuan lewat jadwal",today],["Part","Kebutuhan mendatang (item)","Lewat jadwal (item)","Total kebutuhan (item)"],...groups.map(g=>[g.name,g.future.length,g.overdue.length,g.future.length+g.overdue.length]),["TOTAL",future.length,overdue.length,total]]);
      const header=["Kode unit (unit)","Model","Section","Part","Sisa HM (HM)","Estimasi ganti","Status"];
      const row=(p:PartRow)=>[p.cn,p.model,p.section,p.komponen,p.sisaHm??"",p.tglPlan??"",p.status??""];
      append("Kebutuhan",[header,...future.map(row)]);
      append("Lewat jadwal",[header,...overdue.map(row)]);
      append("Belum ada estimasi",[header,...unknown.map(row)]);
      X.writeFile(book,"MEKTEK-Kebutuhan-Part-"+site+"-"+begin+"_"+end+".xlsx");
    } catch {setError("Excel tidak bisa dibuat. Coba lagi.");} finally {setBusy(false);}
  }
  return <div className="min-w-0 space-y-3">
    <PageHeader icon={PackageSearch} eyebrow="Perencanaan" title="Kebutuhan Part" description="Estimasi ganti berikutnya di site aktif." actions={<button type="button" className={btnPrimary+" justify-center whitespace-nowrap"} aria-label="Unduh Excel" title="Unduh Excel" disabled={busy||!rangeOK} onClick={()=>void download()}><Download className="size-4 shrink-0" aria-hidden="true"/>{busy?"Menyiapkan…":"Unduh Excel"}</button>}/>
    <section aria-label="Filter kebutuhan part" className="min-w-0 rounded-2xl border border-line bg-card p-2.5">
      <div className={`grid min-w-0 grid-cols-2 items-end gap-2 ${period==="monthly" ? "lg:grid-cols-4" : "lg:grid-cols-5"}`}>
        <div className="min-w-0"><Picker label="Periode" value={period} options={[{value:"monthly",label:"Bulanan"},{value:"range",label:"Multi-bulan"},{value:"custom",label:"Rentang tanggal"}]} onChange={v=>{setPeriod(v);setPage(1);}}/></div>
        {period!=="custom"&&<div className="min-w-0"><Picker label={period==="range"?"Bulan awal":"Bulan"} value={month} options={monthOptions} onChange={v=>{setMonth(v);if(lastMonth<v)setLastMonth(v);setPage(1);}}/></div>}
        {period==="range"&&<div className="min-w-0"><Picker label="Bulan akhir" value={lastMonth} options={monthOptions.filter(o=>o.value>=month)} onChange={v=>{setLastMonth(v);setPage(1);}}/></div>}
        {period==="custom"&&<><div className="min-w-0"><DatePicker label="Tanggal awal" value={customStart} onChange={v=>{setCustomStart(v);if(custom<v)setCustom(v);setPage(1);}}/></div><div className="min-w-0"><DatePicker label="Tanggal akhir"  value={custom} onChange={v=>{setCustom(v);setPage(1);}}/></div></>}
        <Popover open={filtersOpen} onOpenChange={(next)=>{if(next)setDraft({section,model,part});setFiltersOpen(next);}}><PopoverTrigger asChild><button type="button" className={btnSecondary+" h-11 min-w-0 w-full justify-center whitespace-nowrap px-3 md:h-10"} aria-label="Filter lainnya kebutuhan part"><SlidersHorizontal className="size-4 shrink-0" aria-hidden="true"/><span className="whitespace-nowrap">Filter lainnya{filterCount?" ("+filterCount+")":""}</span></button></PopoverTrigger>{wide ? <PopoverContent align="end" sideOffset={6} collisionPadding={8} className="z-50 w-[min(28rem,calc(100vw-1rem))] p-3">
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();setSection(draft.section);setModel(draft.model);setPart(draft.part);setPage(1);setFiltersOpen(false);}}>
        {wide ? <div className="min-w-0"><h3 className="text-[15px] font-semibold leading-snug text-ink">Filter lainnya</h3><p className="mt-0.5 text-[13px] leading-relaxed text-muted">Sesuaikan kebutuhan part.</p></div> : null}
        <FormGrid className="grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Picker label="Section" value={draft.section} options={options(active.map(p=>p.section))} onChange={v=>setDraft(d=>({...d,section:v}))}/>
        <Picker label="Model" value={draft.model} options={options(active.map(p=>p.model))} onChange={v=>setDraft(d=>({...d,model:v}))}/>
        <div className="min-w-0 sm:col-span-2"><Picker label="Part" value={draft.part} options={options(active.map(p=>p.komponen))} onChange={v=>setDraft(d=>({...d,part:v}))}/></div>
        </FormGrid>
        <div className="grid grid-cols-2 gap-2 border-t border-line pt-3 [&_button]:w-full [&_button]:whitespace-nowrap sm:flex sm:justify-end sm:[&_button]:w-auto"><button type="button" className={btnSecondary} onClick={()=>setDraft({section:"",model:"",part:""})}>Atur ulang</button><button type="submit" className={btnPrimary} aria-label="Terapkan filter kebutuhan part">Terapkan filter</button></div>
      </form>
    </PopoverContent> : null}</Popover>
        <button type="button" className={btnSecondary+` h-11 min-w-0 w-full justify-center whitespace-nowrap px-3 md:h-10 ${period==="monthly" ? "" : "col-span-2 lg:col-span-1"}`} onClick={resetFilters} aria-label="Atur ulang filter" title="Atur ulang filter"><RotateCcw className="size-4 shrink-0" aria-hidden="true"/><span className="whitespace-nowrap">Atur ulang</span></button>
      </div>
      {!wide ? (
        <Modal open={filtersOpen} title="Filter lainnya" description="Sesuaikan kebutuhan part." onClose={() => setFiltersOpen(false)}>
          <form className="space-y-3" onSubmit={e=>{e.preventDefault();setSection(draft.section);setModel(draft.model);setPart(draft.part);setPage(1);setFiltersOpen(false);}}>
        {wide ? <div className="min-w-0"><h3 className="text-[15px] font-semibold leading-snug text-ink">Filter lainnya</h3><p className="mt-0.5 text-[13px] leading-relaxed text-muted">Sesuaikan kebutuhan part.</p></div> : null}
        <FormGrid className="grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Picker label="Section" value={draft.section} options={options(active.map(p=>p.section))} onChange={v=>setDraft(d=>({...d,section:v}))}/>
        <Picker label="Model" value={draft.model} options={options(active.map(p=>p.model))} onChange={v=>setDraft(d=>({...d,model:v}))}/>
        <div className="min-w-0 sm:col-span-2"><Picker label="Part" value={draft.part} options={options(active.map(p=>p.komponen))} onChange={v=>setDraft(d=>({...d,part:v}))}/></div>
        </FormGrid>
        <div className="grid grid-cols-2 gap-2 border-t border-line pt-3 [&_button]:w-full [&_button]:whitespace-nowrap sm:flex sm:justify-end sm:[&_button]:w-auto"><button type="button" className={btnSecondary} onClick={()=>setDraft({section:"",model:"",part:""})}>Atur ulang</button><button type="submit" className={btnPrimary} aria-label="Terapkan filter kebutuhan part">Terapkan filter</button></div>
      </form>
        </Modal>
      ) : null}
      <p className="mt-2 text-[13px] text-muted">Periode <span className="font-semibold text-ink">{rangeOK?formatDate(begin)+" – "+formatDate(end):"rentang belum benar"}</span></p>
      {filterCount>0&&<ChipRow className="mt-2">{[section&&"Section: "+section,model&&"Model: "+model,part&&"Part: "+part].filter(Boolean).map(v=><span key={v} title={v} className="inline-flex min-h-11 max-w-full items-center rounded-lg border border-steel/40 bg-soft px-2.5 py-1 text-[13px] font-medium text-steel md:min-h-10"><span className="break-words">{v}</span></span>)}</ChipRow>}
    </section>
    {error&&<p role="alert" className="w-full rounded-xl border border-danger/40 bg-danger-bg px-3 py-2.5 text-[13px] text-danger">{error}</p>}
    <BentoGrid className="grid-cols-2 items-stretch gap-2.5 sm:gap-3 lg:grid-cols-4">
      <KpiCard icon={Layers3} tone="ok" label="Total" value={rangeOK?num(total):"—"} unit="part" hint={`${num(groups.length)} jenis part`}/>
      <KpiCard icon={CalendarRange} tone="steel" label="Mendatang" value={num(future.length)} unit="part" hint={rangeOK?`${formatDate(begin)} – ${formatDate(end)}`:"Dalam periode"}/>
      <KpiCard icon={Wrench} tone="danger" label="Lewat jadwal" value={num(overdue.length)} unit="part" hint={`Jadwal sebelum ${formatDate(today)}`} onClick={()=>openDetail("__overdue")}/>
      <KpiCard icon={AlertTriangle} tone="prepare" label="Tanpa estimasi" value={num(unknown.length)} unit="part" hint="Periksa data HM dan target" onClick={()=>openDetail("__unknown")}/>
    </BentoGrid>
    <div className="grid min-w-0 items-stretch gap-3 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:[&>section:first-child]:flex xl:[&>section:first-child]:flex-col xl:[&>section:first-child>[data-slot=card-content]]:flex xl:[&>section:first-child>[data-slot=card-content]]:min-h-0 xl:[&>section:first-child>[data-slot=card-content]]:flex-1">
    <Panel title="Per bulan" note="Pilih batang untuk rincian. Lewat jadwal: jadwal sebelum hari ini, tetap dihitung." compact>
      {months.length?<><ChartContainer key={JSON.stringify(months)+names.join("|")} config={config} touchTooltip={false} className="h-52 touch-pan-y sm:h-60 xl:h-auto xl:min-h-64 xl:flex-1"><BarChart data={months} margin={{top:24,right:16,left:0,bottom:0}} barCategoryGap="18%"><XAxis dataKey="label" tick={({x,y,payload}: {x:number;y:number;payload:{value:string}})=>{const [first,second]=String(payload.value).split(" ");return <text x={x} y={y+10} textAnchor="middle" fontSize={11} fill="var(--color-muted)"><tspan x={x}>{first+" "}</tspan><tspan x={x} dy={12}>{second}</tspan></text>;}} interval={0} height={42} tickLine={false}/><YAxis allowDecimals={false} width={36}/>{series.map((item,i)=><Bar key={item.key} dataKey={item.key} stackId="parts" className="cursor-pointer" onClick={(entry,index)=>{const key=entry?.payload?.detailKey??months[index]?.detailKey;if(typeof key==="string")openDetail(key);}} fill={item.color} maxBarSize={72} isAnimationActive={false}>{i===series.length-1?<LabelList dataKey="total" position="top" fontSize={11}/>:null}</Bar>)}</BarChart></ChartContainer><ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-line pt-2 text-[13px] text-muted" aria-label="Keterangan warna jenis part">{series.map(item=><li key={item.key} className="inline-flex min-w-0 max-w-full items-center gap-1.5" title={item.name}><span className="h-3 w-3 shrink-0 rounded-[4px]" style={{backgroundColor:item.color}} aria-hidden="true"/><span className="break-words">{item.name}</span></li>)}</ul></>:<EmptyState compact message="Tidak ada estimasi di periode ini."/>}
    </Panel>
    <Panel title="Per jenis part" note="Total adalah mendatang ditambah lewat jadwal." compact>
      <div className="max-h-[28rem] min-w-0 overflow-auto overscroll-contain rounded-xl border border-line">
      <table className="table-sticky-action w-full min-w-[21rem] table-fixed text-left text-[13px] sm:min-w-[25rem]"><colgroup><col/><col className="hidden w-[5.5rem] sm:table-column"/><col className="w-[6rem]"/><col className="w-[4.5rem]"/><col className="w-[6.75rem]"/></colgroup>
        <thead><tr className="text-xs text-muted">
          <th className="sticky top-0 z-20 h-10 bg-soft px-2.5 font-semibold leading-tight sm:px-3">Part</th>
          <th className="sticky top-0 z-20 hidden h-10 bg-soft px-2 text-right font-semibold leading-tight sm:table-cell">Mendatang (item)</th>
          <th className="sticky top-0 z-20 h-10 bg-soft px-2 text-right font-semibold leading-tight sm:px-2.5">Lewat jadwal (item)</th>
          <th className="sticky top-0 z-20 h-10 bg-soft px-2 text-right font-semibold leading-tight sm:px-2.5">Total (item)</th>
          <th className="sticky top-0 z-20 h-10 bg-soft px-2 text-right font-semibold leading-tight sm:px-2.5">Aksi</th>
        </tr></thead>
        <tbody>
        {groups.slice((current-1)*perPage,current*perPage).map(g=><tr key={g.name} className="border-t border-line even:bg-soft/30 hover:bg-soft">
          <td className="break-words px-2.5 py-2 font-semibold leading-snug [overflow-wrap:anywhere] sm:px-3">{g.name}</td>
          <td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums text-steel sm:table-cell">{num(g.future.length)} <span className="text-[11px] font-normal text-muted">item</span></td>
          <td className={`whitespace-nowrap px-2.5 py-2 text-right tabular-nums sm:px-3 ${g.overdue.length>0?"font-bold text-danger":"text-muted"}`}>{num(g.overdue.length)} <span className="text-[11px] font-normal text-muted">item</span></td>
          <td className="whitespace-nowrap px-2.5 py-2 text-right font-bold tabular-nums sm:px-3">{num(g.future.length+g.overdue.length)} <span className="text-[11px] font-normal text-muted">item</span></td>
          <td className="px-2.5 py-1.5 text-right sm:px-3"><RowAction className="justify-center" kind="view" aria-label={"Lihat detail kebutuhan "+g.name} onClick={()=>openDetail(g.name)}/></td>
        </tr>)}
        </tbody>
        {groups.length>0&&<tfoot><tr className="border-t border-line bg-soft/50 text-[13px] font-bold">
          <td className="break-words px-2.5 py-2.5 sm:px-3">Total</td>
          <td className="hidden whitespace-nowrap px-3 py-2.5 text-right tabular-nums sm:table-cell">{num(future.length)} <span className="text-[11px] font-normal text-muted">item</span></td>
          <td className={`whitespace-nowrap px-2.5 py-2.5 text-right tabular-nums sm:px-3 ${overdue.length>0?"text-danger":""}`}>{num(overdue.length)} <span className="text-[11px] font-normal text-muted">item</span></td>
          <td className="whitespace-nowrap px-2.5 py-2.5 text-right tabular-nums sm:px-3">{num(total)} <span className="text-[11px] font-normal text-muted">item</span></td>
          <td className="px-2.5 py-2.5 sm:px-3"/>
        </tr></tfoot>}
      </table>
      </div>
      {!groups.length&&<EmptyState compact message="Tidak ada kebutuhan."/>}
      {groups.length>0&&<PaginationBar className="mt-2.5 px-0" total={groups.length} start={Math.min(groups.length,(current-1)*perPage+1)} end={Math.min(current*perPage,groups.length)} noun="jenis part" page={current} pageCount={pageCount} perPage={perPage} sizes={[10,20,50]} onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}} />}
    </Panel>
    </div>
    <dl className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-line bg-soft px-3 py-2.5 text-[13px] lg:grid-cols-4">
      <div className="min-w-0"><dt className="font-medium text-muted">Cakupan</dt><dd className="mt-0.5 font-semibold text-ink">Satu ganti berikutnya untuk tiap part aktif</dd></div>
      <div className="min-w-0"><dt className="font-medium text-muted">Tidak termasuk</dt><dd className="mt-0.5 font-semibold text-ink">Stok gudang dan pengadaan bersih</dd></div>
      <div className="min-w-0"><dt className="font-medium text-muted">Periode</dt><dd className="mt-0.5 break-words font-semibold tabular-nums text-ink">{rangeOK?formatDate(begin)+" – "+formatDate(end):"Rentang belum benar"}</dd></div>
      <div className="min-w-0"><dt className="font-medium text-muted">Tanpa estimasi</dt><dd className="mt-0.5 font-semibold text-ink">Part tanpa jadwal tidak dihitung sebagai kebutuhan nol</dd></div>
    </dl>
    <Modal open={detail!==null} size="lg" title={groupedDetail?"Ringkasan kebutuhan part":detailTitle} description={modalDescription} onClose={()=>setDetail(null)}>
      {detail!==null ? <div className="min-w-0 space-y-2.5">
        <p className="break-words text-[13px] text-muted"><span className="font-semibold tabular-nums text-ink">{num(selected.length)} part</span> · {num(new Set(selected.map(row=>row.cn)).size)} unit{groupedDetail ? ` · ${num(new Set(selected.map(row=>row.komponen)).size)} jenis part` : ""}</p>
        <label className="relative block min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true"/>
          <Input className="pl-9" type="search" aria-label="Cari unit, model, atau section" placeholder="Cari unit / model / section" value={detailQuery} onChange={e=>setDetailQuery(e.target.value)}/>
        </label>
        <ul className="max-h-[55dvh] min-w-0 divide-y divide-line/70 overflow-y-auto overscroll-contain">
          {[...selected].sort((a,b)=>(a.tglPlan??"9999").localeCompare(b.tglPlan??"9999")||a.cn.localeCompare(b.cn,"id")).filter(row=>!detailQuery.trim()||[row.cn,row.model,row.section,groupedDetail?row.komponen:""].join(" ").toLowerCase().includes(detailQuery.trim().toLowerCase())).map(row=><li key={row.id} className="min-w-0 py-2.5">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 break-all font-mono text-[13px] font-semibold text-steel">{row.cn}</span>
              {row.aktif ? <StatusBadge status={row.status}/> : null}
            </div>
            {groupedDetail ? <p className="mt-1 break-words text-[13px] font-semibold leading-snug text-ink">{row.komponen}</p> : null}
            <p className="mt-0.5 break-words text-xs leading-relaxed text-muted">{[row.model,row.section].filter(Boolean).join(" · ") || "Model dan section belum diisi"}</p>
            <p className="mt-0.5 break-words text-xs tabular-nums text-muted">Sisa HM: <span className="font-semibold text-ink">{row.sisaHm==null?"—":formatHm(row.sisaHm)+" HM"}</span> · Estimasi ganti: <span className="font-semibold text-ink">{row.tglPlan?formatDate(row.tglPlan):"Belum ada"}</span></p>
          </li>)}
        </ul>
        {!selected.length ? <p className="py-4 text-center text-[13px] text-muted">Tidak ada data pada pilihan ini.</p> : null}
      </div> : null}
    </Modal>
  </div>;
}
