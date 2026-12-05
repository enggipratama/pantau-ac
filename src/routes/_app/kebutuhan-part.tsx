import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { PackageSearch, Download, CalendarRange, Layers3, AlertTriangle, Wrench, SlidersHorizontal, RotateCcw, Search, ArrowLeft, ChevronRight } from "lucide-react";
import { useSnapshot, useSiteKode } from "@/lib/role";
import { monthKey, monthLabel, isRealIsoDate, type PartRow } from "@/lib/engine";
import { formatDate, formatHm } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { BentoGrid } from "@/components/ui/bento-grid";
import { Modal, Picker, StatusBadge } from "@/components/ui";
import { DatePicker } from "@/components/date-picker";
import { DialogFooter } from "@/components/ui/dialog";
import { PageControls } from "@/components/ui/page-controls";
import { Panel } from "@/components/viz";
import { EmptyState } from "@/components/empty-state";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";

export const Route = createFileRoute("/_app/kebutuhan-part")({ component: ForecastPage });
const num = (n:number) => n.toLocaleString("id-ID");
const valid = (p:PartRow) => !!p.tglPlan && isRealIsoDate(p.tglPlan);
function ForecastPage() {
  const { parts, today } = useSnapshot();
  const site = useSiteKode();
  const [period,setPeriod] = useState("monthly");
  const [month,setMonth] = useState(today.slice(0,7));
  const [lastMonth,setLastMonth] = useState(today.slice(0,7));
  const [customStart,setCustomStart] = useState(today);
  const [custom,setCustom] = useState(today);
  const [section,setSection] = useState("");
  const [model,setModel] = useState("");
  const [part,setPart] = useState("");
  const [detail,setDetail] = useState<string|null>(null);
  const [detailSearch,setDetailSearch] = useState("");
  const [detailPart,setDetailPart] = useState<string|null>(null);
  const [summarySearch,setSummarySearch] = useState("");
  const openDetail = (key:string) => {setDetailSearch("");setSummarySearch("");setDetailPart(null);setDetail(key);};
  const openPartDetail = (name:string) => {setSummarySearch(detailSearch);setDetailSearch("");setDetailPart(name);};
  const backToSummary = () => {setDetailPart(null);setDetailSearch(summarySearch);};
  const [page,setPage] = useState(1);
  const [perPage,setPerPage] = useState(10);
  const [filtersOpen,setFiltersOpen] = useState(false);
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
  const palette = ["#245563","#b88a36","#537b9e","#a45c50","#58836c","#82719b","#8c785e","#468b91","#bd7950","#65748c"];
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
  const showSummary = groupedDetail&&detailPart===null;
  const detailRows = detailPart===null ? selected : selected.filter(p=>p.komponen===detailPart);
  const counts = new Map<string,number>();
  for(const p of selected) counts.set(p.komponen,(counts.get(p.komponen)??0)+1);
  const detailGroups = Array.from(counts,([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,"id"));
  const query = detailSearch.trim().toLocaleLowerCase("id");
  const visibleGroups = detailGroups.filter(g=>!query||g.name.toLocaleLowerCase("id").includes(query));
  const visibleParts = showSummary ? [] : detailRows.filter(p=>!query||[p.cn,p.komponen,p.model,p.section].join(" ").toLocaleLowerCase("id").includes(query)).sort((a,b)=>(a.tglPlan??"9999").localeCompare(b.tglPlan??"9999"));
  const detailUnits = new Set(detailRows.map(p=>p.cn)).size;
  const modalTitle = showSummary ? "Ringkasan kebutuhan Part" : "Detail "+(detailPart??detailTitle);
  const modalDescription = groupedDetail ? detailTitle+" · "+site : site+" · "+(rangeOK?formatDate(begin)+" – "+formatDate(end):"");
  const pageCount = Math.max(1,Math.ceil(groups.length/perPage));
  const current = Math.min(page,pageCount);
  async function download(){
    setBusy(true);setError("");
    try {
      const X = await import("xlsx");
      const book = X.utils.book_new();
      const append = (name:string, rows:(string|number)[][]) => {const sheet=X.utils.aoa_to_sheet(rows);sheet["!cols"]=rows[0].map(()=>({wch:22}));X.utils.book_append_sheet(book,sheet,name);};
      append("Ringkasan",[["Site",site],["Periode",begin,end],["Tanggal acuan lewat jadwal",today],["Part","Kebutuhan mendatang","Lewat jadwal","Total kebutuhan"],...groups.map(g=>[g.name,g.future.length,g.overdue.length,g.future.length+g.overdue.length]),["TOTAL",future.length,overdue.length,total]]);
      const header=["Kode unit","Model","Section","Part","Sisa HM","Estimasi ganti","Status"];
      const row=(p:PartRow)=>[p.cn,p.model,p.section,p.komponen,p.sisaHm??"",p.tglPlan??"",p.status??""];
      append("Kebutuhan",[header,...future.map(row)]);
      append("Lewat jadwal",[header,...overdue.map(row)]);
      append("Belum ada estimasi",[header,...unknown.map(row)]);
      X.writeFile(book,"MEKTEK-Kebutuhan-Part-"+site+"-"+begin+"_"+end+".xlsx");
    } catch {setError("Excel tidak bisa dibuat. Coba lagi.");} finally {setBusy(false);}
  }
  return <div className="min-w-0 space-y-3 sm:space-y-4">
    <PageHeader icon={PackageSearch} eyebrow="Perencanaan" title="Kebutuhan Part" description="Estimasi kebutuhan pergantian berikutnya pada site aktif." actions={<button type="button" className={btnSecondary+" h-10 justify-center whitespace-nowrap"} disabled={busy||!rangeOK} onClick={()=>void download()}><Download className="h-4 w-4"/>{busy?"Menyiapkan…":"Export Excel"}</button>}/>
    <section aria-label="Filter kebutuhan part" className="min-w-0 rounded-2xl border border-line bg-card p-2.5 shadow-sm sm:p-3.5">
      <div className="grid min-w-0 grid-cols-2 items-end gap-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.3fr)]">
        <div className="col-span-2 min-w-0 lg:col-span-1"><Picker label="Periode" value={period} options={[{value:"monthly",label:"Bulanan"},{value:"range",label:"Beberapa bulan"},{value:"custom",label:"Custom"}]} onChange={v=>{setPeriod(v);setPage(1);}}/></div>
        <div className={`col-span-2 grid min-w-0 gap-2.5 lg:col-span-1 ${period==="monthly"?"grid-cols-1":"grid-cols-2"}`}>
        {period!=="custom"&&<Picker label={period==="range"?"Bulan awal":"Bulan dan tahun"} value={month} options={monthOptions} onChange={v=>{setMonth(v);if(lastMonth<v)setLastMonth(v);setPage(1);}}/>}
        {period==="range"&&<Picker label="Bulan akhir" value={lastMonth} options={monthOptions.filter(o=>o.value>=month)} onChange={v=>{setLastMonth(v);setPage(1);}}/>}
        {period==="custom"&&<><DatePicker label="Tanggal awal" value={customStart} onChange={v=>{setCustomStart(v);if(custom<v)setCustom(v);setPage(1);}}/><DatePicker label="Tanggal akhir" min={customStart>today?customStart:today} value={custom} onChange={v=>{setCustom(v);setPage(1);}}/></>}
        </div>
        <div className="col-span-2 grid min-w-0 grid-cols-2 items-center gap-2 lg:col-span-1">
          <button type="button" className={btnSecondary+" h-10 w-full min-w-0 justify-center px-2 text-xs"} onClick={()=>{setDraft({section,model,part});setFiltersOpen(true);}}><SlidersHorizontal className="h-4 w-4 shrink-0"/>Filter{filterCount?" ("+filterCount+")":""}</button>
          <button type="button" className={btnSecondary+" h-10 w-full min-w-0 justify-center px-2 text-xs"} onClick={resetFilters} aria-label="Reset filter"><RotateCcw className="h-4 w-4 shrink-0"/>Reset</button>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">{rangeOK?formatDate(begin)+" – "+formatDate(end):"Pilih rentang valid yang berakhir hari ini atau setelahnya."}</p>
      {filterCount>0&&<div className="mt-2 flex flex-wrap gap-1.5">{[section&&"Section: "+section,model&&"Model: "+model,part&&"Part: "+part].filter(Boolean).map(v=><span key={v} className="rounded-lg border border-line bg-soft px-2 py-1 text-xs text-muted">{v}</span>)}</div>}
    </section>
    <Modal open={filtersOpen} title="Filter kebutuhan part" onClose={()=>setFiltersOpen(false)}>
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();setSection(draft.section);setModel(draft.model);setPart(draft.part);setPage(1);setFiltersOpen(false);}}>
        <Picker label="Section" value={draft.section} options={options(active.map(p=>p.section))} onChange={v=>setDraft(d=>({...d,section:v}))}/>
        <Picker label="Model unit" value={draft.model} options={options(active.map(p=>p.model))} onChange={v=>setDraft(d=>({...d,model:v}))}/>
        <Picker label="Part" value={draft.part} options={options(active.map(p=>p.komponen))} onChange={v=>setDraft(d=>({...d,part:v}))}/>
        <DialogFooter><button type="button" className={btnSecondary} onClick={()=>setDraft({section:"",model:"",part:""})}>Reset</button><button type="submit" className={btnPrimary}>Terapkan filter</button></DialogFooter>
      </form>
    </Modal>
    {error&&<p role="alert" className="text-sm text-danger">{error}</p>}
    <BentoGrid className="grid-cols-2 gap-2.5 md:grid-cols-4">
      <KpiCard icon={Layers3} tone="ok" label="Total kebutuhan" value={rangeOK?num(total):"—"} unit="part" hint="Mendatang + lewat"/>
      <KpiCard icon={CalendarRange} tone="steel" label="Mendatang" value={num(future.length)} unit="part" hint="Dalam periode"/>
      <KpiCard icon={Wrench} tone="danger" label="Lewat jadwal" value={num(overdue.length)} unit="part" hint="Termasuk total" onClick={()=>openDetail("__overdue")}/>
      <KpiCard icon={AlertTriangle} tone="prepare" label="Tanpa estimasi" value={num(unknown.length)} unit="part" hint="Perlu diperiksa" onClick={()=>openDetail("__unknown")}/>
    </BentoGrid>
    <div className="grid min-w-0 items-stretch gap-3 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:[&>section:first-child]:flex xl:[&>section:first-child]:flex-col xl:[&>section:first-child>[data-slot=card-content]]:flex xl:[&>section:first-child>[data-slot=card-content]]:min-h-0 xl:[&>section:first-child>[data-slot=card-content]]:flex-1">
    <Panel title="Kebutuhan part per bulan" note="Klik atau sentuh batang untuk ringkasan per jenis Part. Lewat jadwal dihitung sebelum hari ini." compact>
      {months.length?<ChartContainer key={JSON.stringify(months)+names.join("|")} config={config} className="h-64 sm:h-72 xl:h-auto xl:min-h-80 xl:flex-1"><BarChart data={months} onClick={state=>{const row=months.find(m=>m.label===state?.activeLabel);if(row)openDetail(row.detailKey);}} margin={{top:24,right:8,left:0,bottom:0}}><XAxis dataKey="label" tick={({x,y,payload}: {x:number;y:number;payload:{value:string}})=>{const [first,second]=String(payload.value).split(" ");return <text x={x} y={y+10} textAnchor="middle" fontSize={9} fill="var(--color-muted)"><tspan x={x}>{first+" "}</tspan><tspan x={x} dy={12}>{second}</tspan></text>;}} interval={0} height={42} tickLine={false}/><YAxis allowDecimals={false} width={36}/><ChartTooltip content={<ChartTooltipContent valueFormatter={v=>num(Number(v))+" part"} extra={payload=><p className="mt-2 border-t border-line pt-1 font-semibold">Total: {num(Number(payload[0]?.payload?.total??0))} part</p>}/>} cursor={{fill:"var(--color-soft)"}}/>{series.map((item,i)=><Bar key={item.key} dataKey={item.key} stackId="parts" className="cursor-pointer" fill={item.color} maxBarSize={90} isAnimationActive={false}>{i===series.length-1?<LabelList dataKey="total" position="top" fontSize={10}/>:null}</Bar>)}</BarChart></ChartContainer>:<EmptyState compact message="Tidak ada estimasi kebutuhan pada periode ini."/>}
    </Panel>
    <Panel title="Ringkasan per jenis part" note="Total mencakup mendatang dan lewat jadwal." compact>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,3.8rem)_minmax(0,3.3rem)_minmax(0,2.6rem)] sm:grid-cols-[minmax(0,1fr)_4.5rem_4rem_3.5rem] gap-2 border-b border-line pb-2 text-xs text-muted"><span>Nama part</span><span className="text-right">Mendatang</span><span className="text-right">Lewat jadwal</span><span className="text-right">Total</span></div>
      {groups.slice((current-1)*perPage,current*perPage).map(g=><button key={g.name} type="button" onClick={()=>openDetail(g.name)} className="grid w-full grid-cols-[minmax(0,1fr)_minmax(0,3.8rem)_minmax(0,3.3rem)_minmax(0,2.6rem)] sm:grid-cols-[minmax(0,1fr)_4.5rem_4rem_3.5rem] items-center gap-1.5 border-b border-line py-2.5 text-left text-xs sm:text-sm hover:bg-soft"><span className="min-w-0 break-words font-semibold">{g.name}</span><span className="text-right tabular-nums">{num(g.future.length)}</span><span className="text-right tabular-nums text-danger">{num(g.overdue.length)}</span><span className="text-right font-bold tabular-nums">{num(g.future.length+g.overdue.length)}</span></button>)}
      {groups.length>0&&<div className="grid grid-cols-[minmax(0,1fr)_minmax(0,3.8rem)_minmax(0,3.3rem)_minmax(0,2.6rem)] sm:grid-cols-[minmax(0,1fr)_4.5rem_4rem_3.5rem] gap-2 border-t border-line py-3 text-xs font-bold"><span>Total semua jenis</span><span className="text-right">{num(future.length)}</span><span className="text-right">{num(overdue.length)}</span><span className="text-right">{num(total)}</span></div>}
      {!groups.length&&<EmptyState compact message="Tidak ada kebutuhan."/>}
      {groups.length>0&&<div className="mt-3 flex flex-wrap justify-end"><PageControls page={current} pageCount={pageCount} perPage={perPage} onPage={setPage} onPerPage={v=>{setPerPage(v);setPage(1);}} noun="Part"/></div>}
    </Panel>
    </div>
    <p className="rounded-lg bg-soft px-3 py-2 text-xs leading-relaxed text-muted">Estimasi satu pergantian berikutnya per part aktif. Bukan jumlah pengadaan bersih atau prediksi pergantian berulang. Part tanpa estimasi tidak dihitung sebagai kebutuhan nol.</p>
    <Modal open={detail!==null} title={modalTitle} description={modalDescription} onClose={()=>setDetail(null)} size="lg" scrollList>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <div className="shrink-0 space-y-2">
          {detailPart!==null&&<button type="button" className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-steel hover:underline" onClick={backToSummary}><ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true"/>Kembali ke ringkasan</button>}
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0 rounded-lg border border-line bg-soft px-3 py-2"><p className="text-xs text-muted">Total Part</p><p className="font-semibold tabular-nums">{num(detailRows.length)} Part</p></div>
            <div className="min-w-0 rounded-lg border border-line bg-soft px-3 py-2"><p className="text-xs text-muted">{showSummary?"Jenis Part":"Jumlah unit"}</p><p className="font-semibold tabular-nums">{showSummary?num(detailGroups.length)+" Jenis":num(detailUnits)+" Unit"}</p></div>
          </div>
          <div className="flex min-w-0 items-center gap-2 rounded-lg border border-line bg-card px-3 focus-within:ring-1 focus-within:ring-steel">
            <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/>
            <input type="search" aria-label={showSummary?"Cari nama Part":"Cari kode unit, model atau section"} placeholder={showSummary?"Cari nama Part...":"Cari kode unit..."} className="h-10 w-full min-w-0 bg-transparent text-sm outline-none" value={detailSearch} onChange={e=>setDetailSearch(e.target.value)}/>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs"><span className="font-semibold">{showSummary?"Nama Part":"Rincian unit"}</span><span aria-live="polite" className="text-muted">{showSummary?num(visibleGroups.length)+" dari "+num(detailGroups.length)+" Jenis":num(visibleParts.length)+" dari "+num(detailRows.length)+" Part"}</span></div>
        </div>
        <div key={JSON.stringify([detail,detailPart])} role="region" aria-label={showSummary?"Ringkasan jenis Part":"Daftar rincian Part"} tabIndex={0} className="min-h-0 min-w-0 flex-1 space-y-2 overflow-x-hidden overflow-y-auto overscroll-contain pr-1">
          {showSummary ? <>
            {visibleGroups.map(g=><button key={g.name} type="button" onClick={()=>openPartDetail(g.name)} className="flex min-h-12 w-full min-w-0 items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-left text-xs transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:outline-steel sm:text-sm"><span className="min-w-0 flex-1 break-words font-semibold">{g.name}</span><span className="shrink-0 font-semibold tabular-nums">{num(g.count)} Part</span><ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/></button>)}
            {!visibleGroups.length&&<p className="py-3 text-center text-xs text-muted">{detailGroups.length?"Tidak ada nama Part yang cocok.":"Tidak ada data."}</p>}
          </> : <>
            {visibleParts.map(p=><div key={p.id} className="min-w-0 break-words rounded-lg border border-line p-3 text-xs"><div className="flex flex-wrap items-center justify-between gap-2"><Link to="/unit/$cn" params={{cn:p.cn}} className="font-semibold text-steel">{p.cn}</Link><StatusBadge status={p.status}/></div><p className="mt-1">{p.model} · {p.section}</p><p className="mt-1 text-muted">Sisa HM: {p.sisaHm==null?"-":formatHm(p.sisaHm)+" HM"} · Estimasi: {p.tglPlan?formatDate(p.tglPlan):"-"}</p></div>)}
            {!visibleParts.length&&<p className="py-3 text-center text-xs text-muted">{detailRows.length?"Tidak ada Part yang cocok.":"Tidak ada data."}</p>}
          </>}
        </div>
        {showSummary&&visibleGroups.length>0&&<p className="shrink-0 text-center text-xs text-muted">Pilih nama Part untuk melihat rincian unit.</p>}
        <DialogFooter className="shrink-0"><button type="button" className={btnPrimary+" w-full justify-center lg:w-auto"} onClick={()=>setDetail(null)}>Tutup</button></DialogFooter>
      </div>
    </Modal>
  </div>;
}
