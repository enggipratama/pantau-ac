import { listBacklogs } from "@/lib/backlog-api";
import { BentoGrid } from "@/components/ui/bento-grid";
import { monthAxisProps } from "@/lib/chart-axis";
import { EmptyState } from "@/components/empty-state";
import { DialogFooter } from "@/components/ui/dialog";
import { HeaderChip, PageHeader } from "@/components/page-header";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { Activity, CalendarRange, Layers3, RotateCcw, SlidersHorizontal, TrendingUp as PageIcon, BarChart3 } from "lucide-react";
import { useMemo, useState } from "react";
import { useSiteKode, useSnapshot } from "@/lib/role";
import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Line, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { WrapTick } from "@/components/excel-charts";
import { wrapAxis } from "@/lib/wrap-label";
import { FitBox } from "@/components/fit-chart";
import type { PeriodSpan } from "@/components/period-picker";
import { Modal, Picker } from "@/components/ui";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { CardGrid, Panel } from "@/components/viz";
import { percent, trendSentence, trendStats, withAverage, yearCounts, allYearCounts } from "@/lib/insights";
import { monthLabel, addMonthsISO } from "@/lib/engine";


export const Route = createFileRoute("/_app/tren")({
  component: TrenPage,
});

function TrenPage() {
  const { events, components, today } = useSnapshot();
  const [komponen, setKomponen] = useState("");
  const [allOpen, setAllOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftComponent, setDraftComponent] = useState("");
  const [draftMonth, setDraftMonth] = useState(1);
  const todayYear = Number(today.slice(0, 4));
  const years = useMemo(() => {
    const found = new Set<number>([todayYear]);
    for (const event of events) found.add(Number(event.tanggal.slice(0, 4)));
    return [...found].filter((item) => item > 2000 && item < 2100).sort((a, b) => a - b);
  }, [events, todayYear]);
  const [year, setYear] = useState(todayYear);
  const [span, setSpan] = useState<PeriodSpan>("tahun");
  const [monthNum, setMonthNum] = useState(Number(today.slice(5, 7)) || 1);
  const picked = `${year}-${String(monthNum).padStart(2, "0")}`;
  const activeAdvancedCount = Number(Boolean(komponen)) + Number(span === "bulan");
  function openFilters() {
    setDraftComponent(komponen);
    setDraftMonth(monthNum);
    setFiltersOpen(true);
  }
  function applyFilters() {
    setKomponen(draftComponent);
    setMonthNum(draftMonth);
    setFiltersOpen(false);
  }
  function resetFilters() {
    setSpan("tahun");
    setYear(todayYear);
    setMonthNum(Number(today.slice(5, 7)) || 1);
    setKomponen("");
  }

  const gantiDates = events
    .filter((event) => event.jenis === "GANTI KOMPONEN" && (!komponen || event.komponen === komponen))
    .map((event) => event.tanggal);
  const points = withAverage(span === "semua" ? allYearCounts(gantiDates) : yearCounts(gantiDates, year));
  const stats = trendStats(points);
  const hmDates = events.filter((event) => event.jenis === "UPDATE HM").map((event) => event.tanggal);
  const hmShown = withAverage(span === "semua" ? allYearCounts(hmDates) : yearCounts(hmDates, year));
  const hmStats = trendStats(hmShown);
  const monthEvents = events.filter(
    (event) => event.jenis === "GANTI KOMPONEN" && event.tanggal.slice(0, 7) === picked && (!komponen || event.komponen === komponen),
  );
  const monthShare = new Map<string, number>();
  for (const event of monthEvents) {
    if (!event.komponen) continue;
    monthShare.set(event.komponen, (monthShare.get(event.komponen) ?? 0) + 1);
  }
  const monthBars = [...monthShare.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"))
    .slice(0, 8);
  const axisOf = (width: number) => wrapAxis(width, monthBars.map((row) => row.name));

  const shareMap = new Map<string, number>();
  for (const event of events) {
    if (event.jenis !== "GANTI KOMPONEN" || !event.komponen) continue;
    if (span !== "semua" && event.tanggal.slice(0, 4) !== String(year)) continue;
    if (span === "bulan" && event.tanggal.slice(0, 7) !== picked) continue;
    shareMap.set(event.komponen, (shareMap.get(event.komponen) ?? 0) + 1);
  }
  const ranking = [...shareMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"));
  const shareTotal = ranking.reduce((sum, row) => sum + row.count, 0);
  const maxShare = Math.max(1, ...ranking.map((row) => row.count));
  const top = ranking[0];

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <PageHeader icon={PageIcon} eyebrow="Analisis part" title="Tren ganti part"
        description={<>{trendSentence(stats, "catatan ganti part", span === "semua" ? "tahun" : "bulan")}</>}
        actions={<>
          <HeaderChip><span className="font-semibold tabular-nums text-ink">{stats.total.toLocaleString("id-ID")}</span> kali ganti · {span === "semua" ? "Semua tahun" : span === "bulan" ? monthLabel(picked) : year}</HeaderChip>
        </>} />

      <section aria-label="Filter tren" className="min-w-0 space-y-2">
        <div className="rounded-2xl border border-line bg-card p-2.5 shadow-sm sm:p-3.5">
          <div className="flex min-w-0 flex-wrap items-end gap-2 sm:flex-nowrap">
            <div className="min-w-0 flex-[1_1_10rem]">
              <Picker label="Periode" value={span} placeholder="Periode" options={[
                { value: "semua", label: "Semua tahun" },
                { value: "tahun", label: "Per tahun" },
                { value: "bulan", label: "Per bulan" },
              ]} onChange={(value) => setSpan(value as PeriodSpan)} />
            </div>
            <div className="min-w-0 flex-[1_1_8rem]">
              <Picker label="Tahun" value={String(year)} placeholder="Tahun" options={years.map((item) => ({ value: String(item), label: String(item) }))}
                onChange={(value) => setYear(Number(value))} />
            </div>
            <div className="flex shrink-0 items-center gap-2 pb-px">
              <button type="button" className={`${btnSecondary} min-w-0 px-2.5`} aria-label="Reset filter tren" title="Reset filter tren" onClick={resetFilters}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" className={`${btnSecondary} min-w-0 gap-1.5 px-2.5`} aria-haspopup="dialog" onClick={openFilters}>
                <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="text-xs">Filter lainnya</span>
                {activeAdvancedCount > 0 ? <span className="text-[10px]">({activeAdvancedCount})</span> : null}
              </button>
            </div>
          </div>
          {komponen || span === "bulan" ? (
            <p className="mt-2 border-t border-line pt-2 text-xs text-muted">
              {span === "bulan" ? monthLabel(picked) : span === "semua" ? "Semua tahun" : String(year)}
              {komponen ? ` · Part: ${komponen}` : ""}
            </p>
          ) : null}
        </div>
      </section>

      <Modal open={filtersOpen} size="md" title="Filter lanjutan" description="Sesuaikan grafik dan ringkasan tren." onClose={() => setFiltersOpen(false)}>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); applyFilters(); }}>
          <Picker label="Part" value={draftComponent} placeholder="Semua part"
            options={[{ value: "", label: "Semua komponen" }, ...components.map((item) => ({ value: item.nama, label: item.nama }))]}
            onChange={setDraftComponent} />
          {span === "bulan" ? (
            <Picker label="Bulan" value={String(draftMonth)} placeholder="Pilih bulan"
              options={["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"].map((label, index) => ({ value: String(index + 1), label }))}
              onChange={(value) => setDraftMonth(Number(value))} />
          ) : null}
          <DialogFooter>
            <button type="button" className={btnSecondary} onClick={() => { setDraftComponent(""); setDraftMonth(Number(today.slice(5,7)) || 1); }}>Reset</button>
            <button type="submit" className={btnPrimary}>Terapkan filter</button>
          </DialogFooter>
        </form>
      </Modal>

      <BentoGrid role="group" aria-label="Ringkasan tren ganti part" className="grid-cols-2 gap-2.5 xl:gap-3">
        <Stat label="Total ganti part" value={stats.total.toLocaleString("id-ID")} hint={komponen || "Semua part"} icon={Layers3} tone="steel" unit="kali" />
        <Stat label={span === "semua" ? "Rata-rata / tahun" : "Rata-rata / bulan"} value={formatAvg(stats.avg)} hint={`${stats.months} ${span === "semua" ? "tahun" : "bulan"}`} icon={Activity} tone="ok" unit={span === "semua" ? "kali/tahun" : "kali/bulan"} />
        <Stat label={span === "semua" ? "Tahun tersibuk" : "Bulan tersibuk"} value={stats.peak ? String(stats.peak.count) : "-"} hint={stats.peak?.label ?? "Belum ada data"} icon={BarChart3} tone="prepare" unit="kali" />
        <Stat label={span === "semua" ? "3 tahun terakhir" : "3 bulan terakhir"} value={stats.last3.toLocaleString("id-ID")} hint={stats.months >= 6 ? `Sebelumnya ${stats.prev3}` : "Data belum cukup"} icon={CalendarRange} tone="neutral" unit="kali" />
      </BentoGrid>

      <OperationalReport />
      <Panel
        title={span === "bulan" ? `Part apa yang diganti ${monthLabel(picked)}?` : span === "semua" ? "Tahun dengan ganti part terbanyak?" : komponen ? `Kapan ${komponen} diganti?` : `Kapan ganti part terbanyak di ${year}?`}
        note={span === "bulan" ? "Jumlah ganti pada bulan yang dipilih." : span === "semua" ? "Satu batang per tahun. Garis adalah rata-rata 3 tahun." : "Batang adalah jumlah ganti. Garis adalah rata-rata 3 bulan."}
      >
        {span === "bulan" ? (
          monthBars.length === 0 ? (
            <EmptyState compact message="Belum ada ganti part pada bulan ini. Buat catatan di menu Catat." />
          ) : (
            <FitBox>
              {(width) => (
                <ChartContainer config={{ count: { label: "Ganti", color: "var(--color-steel)" } }} style={{ height: Math.max(180, monthBars.length * 22 + axisOf(width).lines * 13 + 24) }}>
                    <BarChart layout="vertical" data={monthBars} margin={{ top: 4, right: 28, left: 4, bottom: 0 }}>
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={axisOf(width).axis}
                        tick={<WrapTick maxChars={axisOf(width).maxChars} mono={false} />}
                        interval={0}
                        axisLine={false}
                        tickLine={false}
                      />
                      <ChartTooltip content={<ChartTooltipContent />} cursor={{ fill: "var(--color-soft)" }} />
                      <Bar dataKey="count" name="Ganti" fill="var(--color-count)" radius={[0, 4, 4, 0]} minPointSize={2} isAnimationActive={false}>
                        <LabelList dataKey="count" position="right" offset={4} fontSize={11} fill="var(--color-muted)" />
                      </Bar>
                    </BarChart>
                </ChartContainer>
              )}
            </FitBox>
          )
        ) : points.every((point) => point.count === 0) ? (
          <EmptyState compact message="Belum ada ganti part pada periode ini. Coba periode lain atau catat aktivitas baru." />
        ) : (
          <YearChart data={points} barName="Ganti" barColor="var(--color-steel)" lineName={span === "semua" ? "Rata-rata 3 tahun" : "Rata-rata 3 bulan"} current={span === "semua" ? today.slice(0, 4) : today.slice(0, 7)} />
        )}
      </Panel>

      <CardGrid>
        <Panel
          title="Part apa yang paling sering diganti?"
          note={top ? `${top.name} ${percent(top.count, shareTotal)} dari seluruh catatan ganti part.` : "Belum ada data."}
        >
          {ranking.length === 0 ? (
            <EmptyState compact message="Belum ada catatan ganti part." />
          ) : (
            <>
              <RankingList rows={ranking.slice(0, RANK_TOP)} komponen={komponen} total={shareTotal} max={maxShare} onPick={setKomponen} />
              {ranking.length > RANK_TOP ? (
                <div className="mt-3">
                  <button type="button" className={btnSecondary} aria-haspopup="dialog" onClick={() => setAllOpen(true)}>
                    Lihat semua ({ranking.length})
                  </button>
                </div>
              ) : null}
              <Modal open={allOpen} title="Part paling sering diganti" description={`${ranking.length} jenis part, ${shareTotal.toLocaleString("id-ID")} kali ganti. Ketuk untuk menyaring.`} onClose={() => setAllOpen(false)}>
                <RankingList
                  rows={ranking}
                  komponen={komponen}
                  total={shareTotal}
                  max={maxShare}
                  onPick={(name) => {
                    setKomponen(name);
                    setAllOpen(false);
                  }}
                />
              </Modal>
            </>
          )}
        </Panel>

        <Panel title={span === "semua" ? "Kapan angka HM dicatat, semua tahun?" : `Kapan angka HM dicatat pada ${year}?`} note={`${trendSentence(hmStats, "catatan HM", span === "semua" ? "tahun" : "bulan")} Angka ini tidak mengikuti filter komponen.`}>
          {hmShown.every((point) => point.count === 0) ? (
            <EmptyState compact message="Belum ada catatan HM pada periode ini." />
          ) : (
            <YearChart data={hmShown} barName="Catatan HM" barColor={STEEL_TINT} lineName={span === "semua" ? "Rata-rata 3 tahun" : "Rata-rata 3 bulan"} current={span === "semua" ? today.slice(0, 4) : today.slice(0, 7)} />
          )}
        </Panel>
      </CardGrid>
    </div>
  );
}

const RANK_TOP = 8;

function RankingList({
  rows,
  komponen,
  total,
  max,
  onPick,
}: {
  rows: { name: string; count: number }[];
  komponen: string;
  total: number;
  max: number;
  onPick: (name: string) => void;
}) {
  return (
    <ul className="space-y-2">
      {rows.map((row) => {
        const active = komponen === row.name;
        return (
          <li key={row.name}>
            <button
              type="button"
              onClick={() => onPick(active ? "" : row.name)}
              aria-pressed={active}
              className={`min-h-10 w-full rounded-md px-1 py-1.5 text-left ${active ? "bg-soft" : "hover:bg-soft"}`}
            >
              <span className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate">{row.name}</span>
                <span className="shrink-0 font-mono text-xs text-muted">
                  {row.count.toLocaleString("id-ID")} kali · {percent(row.count, total)}
                </span>
              </span>
              <span className="block h-2 rounded-full bg-soft">
                <span className="block h-2 rounded-full bg-steel" style={{ width: `${(row.count / max) * 100}%` }} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function YearChart({
  data,
  barName,
  barColor,
  lineName,
  current,
}: {
  data: { month: string; short: string; label: string; count: number; rata: number }[];
  barName: string;
  barColor: string;
  lineName: string;
  /** "2026-11" (or "2026" for the all-years view): this period and later are not complete yet. */
  current: string;
}) {
  // Average line: solid through the last complete period, dashed from there into the running/future ones.
  const rows = data.map((row, index) => {
    const done = row.month < current;
    const nextOpen = index + 1 < data.length && data[index + 1].month >= current;
    return { ...row, rataSelesai: done ? row.rata : null, rataBerjalan: !done || nextOpen ? row.rata : null };
  });
  const config: ChartConfig = {
    count: { label: barName, color: barColor },
    rataSelesai: { label: lineName, color: "var(--color-ink)" },
    rataBerjalan: { label: `${lineName} (periode berjalan)`, color: "var(--color-ink)" },
  };
  return (
    <FitBox>
      {(width) => {
        const narrow = width < 640;
        // Same month axis as the Hari ini charts (lib/chart-axis).
        return (
          <ChartContainer config={config} className={narrow ? "h-72" : "h-80"}>
              <ComposedChart data={rows} margin={{ top: 18, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="short" {...monthAxisProps(narrow)} />
                <YAxis allowDecimals={false} width={narrow ? 40 : 44} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <ChartTooltip
                  cursor={{ fill: "var(--color-soft)" }}
                  content={
                    <ChartTooltipContent
                      labelFormatter={(_, payload) => String(payload[0]?.payload?.label ?? "")}
                      valueFormatter={(value) => (typeof value === "number" ? value.toLocaleString("id-ID", { maximumFractionDigits: 1 }) : String(value ?? ""))}
                    />
                  }
                />
                <ChartLegend content={<LineLegend lineName={lineName} />} verticalAlign="bottom" />
                <Bar dataKey="count" name={barName} fill="var(--color-count)" radius={[4, 4, 0, 0]} minPointSize={(value) => ((value ?? 0) > 0 ? 3 : 0)} isAnimationActive={false}>
                  <LabelList
                    dataKey="count"
                    position="top"
                    offset={4}
                    fontSize={11}
                    fill="var(--color-muted)"
                    formatter={(value: number) => (value > 0 ? value.toLocaleString("id-ID") : "")}
                  />
                </Bar>
                <Line dataKey="rataSelesai" name={lineName} stroke="var(--color-rataSelesai)" strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
                <Line dataKey="rataBerjalan" name={`${lineName} (berjalan)`} stroke="var(--color-rataBerjalan)" strokeWidth={2} strokeDasharray="4 4" dot={false} connectNulls={false} isAnimationActive={false} legendType="none" />
              </ComposedChart>
          </ChartContainer>
        );
      }}
    </FitBox>
  );
}

/** Legend: bar swatch + solid line + dashed line explained in words (no colour-only meaning). */
function LineLegend({ lineName, payload }: { lineName: string; payload?: { value?: string; dataKey?: string | number; color?: string; type?: string }[] }) {
  const bar = payload?.find((entry) => entry.dataKey === "count");
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-2 text-xs text-muted">
      {bar ? (
        <li className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 shrink-0 rounded-sm border border-ink/40" style={{ background: bar.color }} aria-hidden="true" />
          {bar.value}
        </li>
      ) : null}
      <li className="inline-flex items-center gap-1.5">
        <span className="h-0.5 w-4 shrink-0 bg-ink" aria-hidden="true" />
        Garis = {lineName.toLowerCase()}
      </li>
      <li className="inline-flex items-center gap-1.5">
        <span className="w-4 shrink-0 border-t-2 border-dashed border-ink" aria-hidden="true" />
        putus-putus = periode belum selesai
      </li>
    </ul>
  );
}

/** Neutral second series (HM records next to part changes): a tint of the accent, never a status colour. */
const STEEL_TINT = "color-mix(in srgb, var(--color-steel) 50%, #ffffff)";

function formatAvg(value: number): string {
  if (!value) return "0";
  return Number.isInteger(value) ? String(value) : value.toLocaleString("id-ID", { maximumFractionDigits: 1 });
}

function Stat({ label, value, hint, unit, icon, tone }: { label: string; value: string; hint: string; unit: string; icon: typeof Layers3; tone: KpiTone }) {
  return <KpiCard label={label} value={value} unit={unit} hint={hint} icon={icon} tone={tone} />;
}

function OperationalReport() {
  const {events,components,units,today,parts}=useSnapshot();
  const site=useSiteKode();
  const [month,setMonth]=useState(today.slice(0,7));
  const [query,setQuery]=useState("");
  const [selectedMechanic,setSelectedMechanic]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const months=[...new Set([today.slice(0,7),...events.map(e=>e.tanggal.slice(0,7))])].sort().reverse();
  const replacements=events.filter(e=>e.jenis==="GANTI KOMPONEN"&&e.tanggal.slice(0,7)===month);
  const splitNames=(raw:string|null|undefined)=>[...new Map((raw??"").split(",").map(n=>n.trim().replace(/\s+/g," ")).filter(Boolean).map(n=>[n.toLocaleLowerCase("id"),n])).values()];
  const groups=new Map<string,{name:string;count:number;units:Set<string>;parts:Set<string>;missing:boolean}>();
  for(const e of replacements){
    const names=splitNames(e.mechanicName);
    for(const name of names.length?names:["Belum tercatat"]){
      const key=names.length?"name:"+name.toLocaleLowerCase("id"):"missing";
      const g=groups.get(key)??{name,count:0,units:new Set<string>(),parts:new Set<string>(),missing:!names.length};
      g.count++;g.units.add(e.cn);if(e.komponen)g.parts.add(e.komponen);groups.set(key,g);
    }
  }
  const mechanics=[...groups.values()].sort((a,b)=>Number(a.missing)-Number(b.missing)||b.count-a.count||a.name.localeCompare(b.name));
  const knownMechanics=mechanics.filter(g=>!g.missing);
  const involvement=knownMechanics.reduce((n,g)=>n+g.count,0);
  const standards=new Map(components.map(c=>[c.nama,c.spoHm]));
  const previous=new Map<string,typeof events[number]>();
  const seen=new Set<string>();
  const lifetimes:{part:string;cn:string;hm:number;spo:number;pct:number;installer:string;names:string[];date:string}[]=[];
  for(const e of [...events].filter(e=>e.jenis==="GANTI KOMPONEN"&&e.komponen).sort((a,b)=>a.tanggal.localeCompare(b.tanggal)||a.id-b.id)){
    const key=JSON.stringify([e.cn,e.komponen]), signature=JSON.stringify([key,e.tanggal,e.hm]);
    if(seen.has(signature))continue;seen.add(signature);
    const p=previous.get(key);previous.set(key,e);
    const spo=standards.get(e.komponen!)??0;
    if(e.tanggal.slice(0,7)!==month||!p||p.tanggal===e.tanggal||p.hm==null||e.hm==null||!Number.isFinite(p.hm)||!Number.isFinite(e.hm)||p.hm<0||e.hm<p.hm||spo<=0)continue;
    lifetimes.push({part:e.komponen!,cn:e.cn,hm:e.hm-p.hm,spo,pct:(e.hm-p.hm)/spo*100,installer:splitNames(p.mechanicName).join(", ")||"Belum tercatat",names:splitNames(p.mechanicName),date:e.tanggal});
  }
  const identity=(name:string)=>name.toLocaleLowerCase("id");
  const lifetimeGroups=new Map<string,{name:string;count:number;hm:number;pct:number;hit:number}>();
  for(const r of lifetimes)for(const name of r.names){
    const key=identity(name), g=lifetimeGroups.get(key)??{name,count:0,hm:0,pct:0,hit:0};
    g.count++;g.hm+=r.hm;g.pct+=r.pct;if(r.pct>=100)g.hit++;lifetimeGroups.set(key,g);
  }
  const individualNames=new Map(knownMechanics.map(g=>[identity(g.name),g.name]));
  for(const [key,g] of lifetimeGroups)if(!individualNames.has(key))individualNames.set(key,g.name);
  const individualRows=[...individualNames].map(([key,name])=>({key,name,activity:knownMechanics.find(g=>identity(g.name)===key),lifetime:lifetimeGroups.get(key)})).sort((a,b)=>(b.activity?.count??0)-(a.activity?.count??0)||a.name.localeCompare(b.name));
  const selectedJobs=replacements.filter(e=>splitNames(e.mechanicName).some(n=>identity(n)===selectedMechanic));
  const selectedLifetime=lifetimes.filter(r=>r.names.some(n=>identity(n)===selectedMechanic));
  const avg=lifetimes.length?lifetimes.reduce((n,r)=>n+r.pct,0)/lifetimes.length:null;
  const next=addMonthsISO(month+"-01",1).slice(0,7);
  const plans=parts.filter(p=>p.aktif&&p.tglPlan?.slice(0,7)===next);
  const backlogMonth=(iso:string)=>new Date(iso).toLocaleDateString("sv-SE",{timeZone:"Asia/Makassar"}).slice(0,7);
  async function download(){

    setBusy(true);setError("");
    try{
      const backlog=await listBacklogs({data:{site}});
      const created=backlog.items.filter(b=>backlogMonth(b.createdAt)===month);
      const active=backlog.items.filter(b=>b.workStatus==="open"||b.workStatus==="scheduled");
      const X=await import("xlsx");const book=X.utils.book_new();
      function sheet(name:string,rows:(string|number|null)[][]){const sh=X.utils.aoa_to_sheet(rows);sh["!cols"]=rows[0].map(h=>({wch:Math.max(18,String(h).length+3)}));X.utils.book_append_sheet(book,sh,name);}
      sheet("RINGKASAN",[["SITE","PERIODE","UNIT MASTER SAAT INI","PERGANTIAN","UNIT DITANGANI","LIFETIME VALID","RATA RATA SPO (%)","MEKANIK UNIK","KETERLIBATAN MEKANIK"],[site,month,units.length,replacements.length,new Set(replacements.map(e=>e.cn)).size,lifetimes.length,avg,knownMechanics.length,involvement]]);
      sheet("PERGANTIAN",[["UNIT","TANGGAL","HM","PART","PROBLEM","MEKANIK"],...replacements.map(e=>[e.cn,e.tanggal,e.hm,e.komponen,e.problem,e.mechanicName??""])]);
      sheet("MEKANIK",[["MEKANIK","KETERLIBATAN PERGANTIAN","UNIT","JENIS PART"],...mechanics.map(g=>[g.name,g.count,g.units.size,g.parts.size])]);
      sheet("LIFETIME MEKANIK",[["MEKANIK","INTERVAL VALID","RATA RATA HM","RATA RATA SPO (%)","MENCAPAI SPO"],...individualRows.map(r=>[r.name,r.lifetime?.count??0,r.lifetime?r.lifetime.hm/r.lifetime.count:null,r.lifetime?r.lifetime.pct/r.lifetime.count:null,r.lifetime?.hit??0])]);
      sheet("LIFETIME",[["PART","UNIT","TANGGAL GANTI","LIFETIME HM","SPO MASTER HM","PENCAPAIAN (%)","MEKANIK PEMASANG SEBELUMNYA"],...lifetimes.map(r=>[r.part,r.cn,r.date,r.hm,r.spo,r.pct,r.installer])]);
      sheet("PLAN BULAN DEPAN",[["UNIT","PART","TANGGAL PLAN SAAT INI","STATUS"],...plans.map(p=>[p.cn,p.komponen,p.tglPlan,p.status])]);
      const backlogRows=(items:typeof backlog.items)=>[["UNIT","PART","SECTION","DIBUAT (WITA)","STATUS PEKERJAAN SAAT INI","STATUS PART SAAT INI","KEBUTUHAN","DITERIMA","SATUAN","TARGET","PIC"],...items.map(b=>[b.cn,b.component,b.section,new Date(b.createdAt).toLocaleDateString("sv-SE",{timeZone:"Asia/Makassar"}),b.workStatus,b.procurementStatus,b.qtyNeeded,b.qtyReceived,b.unitName,b.targetDate,b.pic])];
      sheet("BACKLOG BULAN LAPORAN",backlogRows(created));
      sheet("BACKLOG AKTIF TERKINI",backlogRows(active));
      X.writeFile(book,"laporan-"+site+"-"+month+".xlsx");
    }catch{setError("Laporan gagal dibuat. Coba lagi.");}finally{setBusy(false);}
  }
  async function printReport(){
    const popup=window.open("","_blank");
    if(!popup){setError("Izinkan popup browser untuk mencetak laporan.");return;}
    setBusy(true);setError("");
    try{
      const backlog=await listBacklogs({data:{site}});
      const created=backlog.items.filter(b=>backlogMonth(b.createdAt)===month);
      const active=backlog.items.filter(b=>b.workStatus==="open"||b.workStatus==="scheduled");
      const esc=(v:unknown)=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
      const table=(headers:string[],rows:unknown[][])=>"<table><thead><tr>"+headers.map(h=>"<th>"+esc(h)+"</th>").join("")+"</tr></thead><tbody>"+rows.map(r=>"<tr>"+r.map(v=>"<td>"+esc(v)+"</td>").join("")+"</tr>").join("")+"</tbody></table>";
      const body="<h1>MEKTEK | Laporan Bulanan</h1><p>Site: "+esc(site)+" · Periode: "+esc(monthLabel(month))+"</p><h2>Ringkasan</h2>"+table(["Indikator","Nilai"],[["Unit master terkini",units.length],["Pergantian aktual",replacements.length],["Mekanik unik",knownMechanics.length],["Keterlibatan",involvement],["Interval valid",lifetimes.length],["Rata-rata SPO",avg==null?"—":avg.toFixed(1)+"%"],["Backlog dibuat bulan ini",created.length],["Backlog aktif terkini",active.length]])+"<h2>Aktivitas mekanik</h2>"+table(["Nama","Keterlibatan","Unit","Jenis part"],mechanics.map(g=>[g.name,g.count,g.units.size,g.parts.size]))+"<h2>Riwayat pergantian</h2>"+table(["Tanggal","Unit","Part","HM","Mekanik"],replacements.map(e=>[e.tanggal,e.cn,e.komponen,e.hm,e.mechanicName]))+"<h2>Backlog dibuat pada periode laporan</h2>"+table(["Unit","Part","Status pekerjaan terkini","Kebutuhan","Diterima"],created.map(b=>[b.cn,b.component,b.workStatus,b.qtyNeeded,b.qtyReceived]))+"<h2>Plan bulan depan (estimasi terkini)</h2>"+table(["Unit","Part","Tanggal plan","Status"],plans.map(p=>[p.cn,p.komponen,p.tglPlan,p.status]))+"<p>Backlog dan plan menggunakan status terkini, bukan snapshot historis. SPO memakai standar master saat ini.</p>";
      popup.document.open();popup.document.write('<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan MEKTEK</title><style>@page{size:A4;margin:14mm}body{font:11px Arial;color:#172b43}h1{font-size:20px}h2{font-size:14px;margin-top:20px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccd2d9;padding:5px;text-align:left;overflow-wrap:anywhere}th{background:#eef1f4}thead{display:table-header-group}tr{break-inside:avoid}</style></head><body>'+body+'</body></html>');popup.document.close();popup.focus();popup.print();
    }catch{popup.close();setError("Laporan gagal dibuat. Coba lagi.");}finally{setBusy(false);}
  }
  return <section className="min-w-0 space-y-3 rounded-2xl border border-line bg-card p-3 sm:p-4">
    <div className="flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-sm font-semibold">Dashboard Mekanik & Laporan Bulanan</h2><p className="text-xs text-muted">Aktivitas pergantian per site · periode laporan independen</p></div><button type="button" className={btnSecondary} disabled={busy} onClick={download}>{busy?"Memproses...":"Export laporan Excel"}</button><button type="button" className={btnSecondary} disabled={busy} onClick={printReport}>Cetak / Simpan PDF</button></div>
    <Picker label="Bulan laporan" value={month} options={months.map(value=>({value,label:monthLabel(value)}))} onChange={setMonth}/>
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{[["Mekanik tercatat",knownMechanics.length+" orang"],["Pergantian",replacements.length+" kali"],["Unit ditangani",new Set(replacements.map(e=>e.cn)).size+" unit"],["Rata-rata SPO",avg==null?"-":avg.toFixed(1)+"%"]].map(([label,value])=><div key={label} className="rounded-xl border border-line p-3"><p className="text-xs text-muted">{label}</p><p className="text-sm font-semibold">{value}</p></div>)}</div>
    <input className="w-full rounded-lg border border-field bg-card px-3 py-2 text-sm" placeholder="Cari mekanik..." value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="max-h-72 overflow-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b border-line"><th className="p-2">Mekanik</th><th className="p-2">Keterlibatan</th><th className="p-2">Unit</th><th className="p-2">Jenis part</th></tr></thead><tbody>{mechanics.filter(g=>g.name.toLowerCase().includes(query.toLowerCase())).map(g=><tr key={g.name} className="border-b border-line"><td className="p-2 font-medium">{g.name}</td><td className="p-2">{g.count} kali</td><td className="p-2">{g.units.size} unit</td><td className="p-2">{g.parts.size} part</td></tr>)}</tbody></table>{!mechanics.length?<p className="p-3 text-xs text-muted">Belum ada pergantian pada periode ini.</p>:null}</div>
    <div className="space-y-2"><h3 className="text-sm font-semibold">Lifetime per mekanik pemasang</h3><p className="text-xs text-muted">Interval berakhir pada bulan laporan. Mekanik pemasang sebelumnya dapat berbeda dari mekanik pergantian saat ini.</p><div className="max-h-72 overflow-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b border-line"><th className="p-2">Mekanik</th><th className="p-2">Interval</th><th className="p-2">Rata-rata HM</th><th className="p-2">SPO</th></tr></thead><tbody>{individualRows.filter(r=>r.name.toLowerCase().includes(query.toLowerCase())).map(r=><tr key={r.key} className="border-b border-line"><td className="p-2"><button type="button" className="font-medium underline" onClick={()=>setSelectedMechanic(r.key)}>{r.name}</button></td><td className="p-2">{r.lifetime?.count??0}</td><td className="p-2">{r.lifetime?(r.lifetime.hm/r.lifetime.count).toFixed(0)+" HM":"—"}</td><td className="p-2">{r.lifetime?(r.lifetime.pct/r.lifetime.count).toFixed(1)+"%":"—"}</td></tr>)}</tbody></table></div></div>
    <Modal open={selectedMechanic!==null} size="lg" title={individualNames.get(selectedMechanic??"")??"Detail mekanik"} description={"Periode "+monthLabel(month)} onClose={()=>setSelectedMechanic(null)}>
      <div className="space-y-3 max-h-[60vh] overflow-auto"><h3 className="text-sm font-semibold">Aktivitas ({selectedJobs.length} kali)</h3>{selectedJobs.map(e=><div key={e.id} className="rounded-lg border border-line p-2 text-xs"><strong>{e.cn} · {e.komponen}</strong><p>{e.tanggal} · {e.hm??"—"} HM</p><p>{e.mechanicName}</p></div>)}<h3 className="text-sm font-semibold">Lifetime pemasangan sebelumnya ({selectedLifetime.length} interval)</h3>{selectedLifetime.map((r,i)=><div key={i} className="rounded-lg border border-line p-2 text-xs"><strong>{r.cn} · {r.part}</strong><p>{r.date} · {r.hm} HM · {r.pct.toFixed(1)}% SPO</p><p>Tim pemasang: {r.installer}</p></div>)}</div>
    </Modal>
    <p className="text-xs text-muted">Total keterlibatan: {involvement} kali. Satu pergantian dapat melibatkan beberapa mekanik; total pergantian aktual tidak digandakan. SPO dihitung dari {lifetimes.length} interval valid menggunakan master saat ini; bukan penilaian kualitas mekanik. Plan menggunakan estimasi terkini, bukan snapshot historis.</p>
    {error?<p role="alert" className="text-xs text-red-600">{error}</p>:null}
  </section>;
}
