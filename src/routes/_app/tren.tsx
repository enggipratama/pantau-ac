import { RowAction } from "@/components/row-action";
import { UsersRound, Truck, Search, Download, Printer, X } from "lucide-react";
import { Button } from "@/components/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { listBacklogs } from "@/lib/backlog-api";
import { BentoGrid } from "@/components/ui/bento-grid";
import { monthAxisProps } from "@/lib/chart-axis";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { Activity, CalendarRange, Layers3, RotateCcw, TrendingUp as PageIcon, BarChart3 } from "lucide-react";
import { useMemo, useState } from "react";
import { useSiteKode, useSnapshot } from "@/lib/role";
import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Line, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, type ChartConfig } from "@/components/ui/chart";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { eventDetailRows, type ChartDetail } from "@/lib/chart-detail";
import { WrapTick } from "@/components/excel-charts";
import { wrapAxis } from "@/lib/wrap-label";
import { FitBox } from "@/components/fit-chart";
import type { PeriodSpan } from "@/components/period-picker";
import { ChipRow, ListRow, Modal, Picker, Toolbar } from "@/components/ui";
import { btnSecondary } from "@/lib/button-style";
import { CardGrid, Panel } from "@/components/viz";
import { percent, trendSentence, trendStats, withAverage, yearCounts, allYearCounts } from "@/lib/insights";
import { monthLabel, addMonthsISO } from "@/lib/engine";


export const Route = createFileRoute("/_app/tren")({
  component: TrenPage,
});

function TrenPage() {
  const { events, components, today } = useSnapshot();
  const site=useSiteKode();
  const [chartDetail,setChartDetail]=useState<ChartDetail|null>(null);
  const [komponen, setKomponen] = useState("");
  const [allOpen, setAllOpen] = useState(false);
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
  // Span bulan: KPI/chip harus berasal dari bulan terpilih, bukan total tahun di `points`.
  const monthStats = (() => {
    const total = monthEvents.length;
    const daysInMonth = new Date(year, monthNum, 0).getDate();
    const currentMonth = today.slice(0, 7);
    const days = picked < currentMonth ? daysInMonth : picked === currentMonth ? Number(today.slice(8, 10)) : 0;
    const perDay = new Map<string, number>();
    for (const event of monthEvents) perDay.set(event.tanggal, (perDay.get(event.tanggal) ?? 0) + 1);
    const peakDay = [...perDay.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    return {
      total,
      days,
      avgPerDay: days ? total / days : 0,
      peak: peakDay ? { count: peakDay[1], label: `${Number(peakDay[0].slice(8, 10))} ${monthLabel(picked)}` } : null,
      kinds: monthShare.size,
    };
  })();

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
  const openEvents=(title:string,rows:typeof events,hm=false,grouped=true,metric?:ChartDetail["metric"])=>setChartDetail({title,description:site,rows:eventDetailRows(rows,hm),unit:"Catatan",groupLabel:hm?"Kode unit":"Jenis Part",grouped,metric});
  const openTrend=(row:typeof points[number],hm:boolean)=>openEvents((hm?"Catatan HM":"Ganti Part")+" · "+row.label,events.filter(e=>e.tanggal.startsWith(row.month)&&(hm?e.jenis==="UPDATE HM":e.jenis==="GANTI KOMPONEN"&&(!komponen||e.komponen===komponen))),hm,true,{label:"Rata-rata bergerak",value:formatAvg(row.rata)});
  const openRank=(name:string)=>{setAllOpen(false);openEvents("Riwayat ganti · "+name,events.filter(e=>e.jenis==="GANTI KOMPONEN"&&e.komponen===name&&(span==="semua"||e.tanggal.startsWith(String(year)))&&(span!=="bulan"||e.tanggal.startsWith(picked))),false,false);};

  return (
    <div className="min-w-0 space-y-3">
      <PageHeader icon={PageIcon} eyebrow="Analisis part" title="Tren ganti part"
        description={<>{span === "bulan"
          ? `${monthStats.total.toLocaleString("id-ID")} ganti pada ${monthLabel(picked)}${monthStats.peak ? ` · tersibuk ${monthStats.peak.label} (${monthStats.peak.count.toLocaleString("id-ID")})` : ""}.`
          : `${stats.total.toLocaleString("id-ID")} ganti · ${span === "semua" ? "semua tahun" : year}${stats.peak ? ` · puncak ${stats.peak.label} (${stats.peak.count.toLocaleString("id-ID")})` : ""}.`}</>} />

      <section aria-label="Filter tren" className="sticky top-16 z-30 min-w-0 space-y-2 bg-bg pb-2 before:absolute before:inset-x-0 before:-top-2.5 before:h-2.5 before:bg-bg before:content-[''] lg:top-[53px]">
        <div className="rounded-2xl border border-line bg-card p-2.5">
          <Toolbar className={`[&_button]:max-[479px]:gap-1.5 [&_button]:max-[479px]:!px-2 [&_button]:max-[479px]:text-[13px] [&_button_svg]:max-[479px]:size-3.5 ${span === "bulan" ? "[&>div]:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] md:[&>div]:grid-cols-5 lg:[&>div]:!grid-cols-[repeat(4,minmax(0,1fr))_9.5rem]" : "[&>div]:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] md:[&>div]:grid-cols-4 lg:[&>div]:!grid-cols-[repeat(3,minmax(0,1fr))_9.5rem]"} lg:[&>div]:!ml-0 lg:[&>div]:w-full lg:[&>div]:!justify-stretch`}            filters={<>
              <Picker label="Periode" value={span} placeholder="Periode" options={[
                { value: "semua", label: "Semua tahun" },
                { value: "tahun", label: "Per tahun" },
                { value: "bulan", label: "Per bulan" },
              ]} onChange={(value) => setSpan(value as PeriodSpan)} />
              <Picker label="Tahun" value={String(year)} placeholder="Tahun" options={years.map((item) => ({ value: String(item), label: String(item) }))}
                onChange={(value) => setYear(Number(value))} />
              <div className={span === "bulan" ? "col-span-2 min-w-0 md:col-span-1" : "min-w-0"}>
                <Picker label="Part" value={komponen} placeholder="Semua part"
                  options={[{ value: "", label: "Semua part" }, ...components.map((item) => ({ value: item.nama, label: item.nama }))]}
                  onChange={setKomponen} />
              </div>
              {span === "bulan" ? (
                <Picker label="Bulan" value={String(monthNum)} placeholder="Pilih bulan"
                  options={["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"].map((label, index) => ({ value: String(index + 1), label }))}
                  onChange={(value) => setMonthNum(Number(value))} />
              ) : null}
            </>}
            actions={
              <button type="button" className={`${btnSecondary} min-h-11 min-w-0 self-end px-2.5 lg:min-h-10`} aria-label="Atur ulang filter tren" title="Atur ulang filter tren" onClick={resetFilters}>
                <RotateCcw className="size-4 shrink-0" aria-hidden="true" /> Atur ulang
              </button>
            }
          />
          {komponen || span === "bulan" ? (
            <ChipRow className="mt-2 border-t border-line pt-2">
              <span className="text-xs font-semibold text-muted">Filter aktif:</span>
              <span className="inline-flex min-h-11 items-center break-words rounded-lg border border-line bg-soft/60 lg:min-h-10 px-2.5 py-1 text-xs font-medium text-ink">{span === "bulan" ? monthLabel(picked) : span === "semua" ? "Semua tahun" : String(year)}</span>
              {komponen ? (
                <button type="button" aria-label={`Hapus filter Part: ${komponen}`} onClick={() => setKomponen("")}
                  title={`Part: ${komponen}`}
                  className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border border-line bg-card lg:min-h-10 px-2.5 py-1 text-xs font-medium text-ink hover:bg-soft">
                  <span className="min-w-0 break-words text-left">Part: {komponen}</span>
                  <X className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                </button>
              ) : null}
            </ChipRow>
          ) : null}
        </div>
      </section>

      <BentoGrid role="group" aria-label="Ringkasan tren ganti part" className="grid-cols-2 gap-2.5 md:grid-cols-4">
        {span === "bulan" ? (
          <>
            <Stat label="Total ganti" value={monthStats.total.toLocaleString("id-ID")} hint={komponen ? `Part ${komponen}` : `Semua part · ${monthLabel(picked)}`} icon={Layers3} tone="steel" unit="kali" />
            <Stat label="Rata-rata per hari" value={formatAvg(monthStats.avgPerDay)} hint={monthStats.days ? `${monthStats.days} hari ${picked === today.slice(0, 7) ? "berjalan" : "bulan ini"}` : "Belum berjalan"} icon={Activity} tone="ok" unit="/hari" />
            <Stat label="Hari tersibuk" value={monthStats.peak ? String(monthStats.peak.count) : "-"} hint={monthStats.peak?.label ?? "Belum ada data"} icon={BarChart3} tone="prepare" unit="kali" />
            <Stat label="Jenis part" value={monthStats.kinds.toLocaleString("id-ID")} hint={monthBars[0] ? `Terbanyak: ${monthBars[0].name}` : "Belum ada data"} icon={CalendarRange} tone="neutral" unit="jenis" />
          </>
        ) : (
          <>
            <Stat label="Total ganti" value={stats.total.toLocaleString("id-ID")} hint={komponen ? `Part ${komponen}` : "Semua part · periode ini"} icon={Layers3} tone="steel" unit="kali" />
            <Stat label={span === "semua" ? "Rata-rata per tahun" : "Rata-rata per bulan"} value={formatAvg(stats.avg)} hint={`Dari ${stats.months} ${span === "semua" ? "tahun" : "bulan"} data`} icon={Activity} tone="ok" unit={span === "semua" ? "kali/tahun" : "kali/bulan"} />
            <Stat label={span === "semua" ? "Tahun tersibuk" : "Bulan tersibuk"} value={stats.peak ? String(stats.peak.count) : "-"} hint={stats.peak?.label ?? "Belum ada data"} icon={BarChart3} tone="prepare" unit="kali" />
            <Stat label={span === "semua" ? "3 tahun terakhir" : "3 bulan terakhir"} value={stats.last3.toLocaleString("id-ID")} hint={stats.months >= 6 ? `Sebelumnya ${stats.prev3} kali` : "Data belum cukup"} icon={CalendarRange} tone="neutral" unit="kali" />
          </>
        )}
      </BentoGrid>

      <OperationalReport />
      <Panel
        title={span === "bulan" ? `Part diganti pada ${monthLabel(picked)}` : span === "semua" ? "Ganti part per tahun" : komponen ? `Riwayat ganti ${komponen}` : `Jumlah ganti part ${year}`}
        note={span === "bulan" ? "Jumlah ganti part pada bulan terpilih." : span === "semua" ? "Batang per tahun · garis rata-rata 3 tahun." : "Batang = jumlah ganti · garis rata-rata 3 bulan."}
      >
        {span === "bulan" ? (
          monthBars.length === 0 ? (
            <EmptyState compact message="Belum ada ganti bulan ini. Catat di menu Catat." />
          ) : (
            <>
            <FitBox>
              {(width) => (
                <ChartContainer touchTooltip={false} config={{ count: { label: "Ganti", color: "var(--color-steel)" } }} style={{ height: Math.max(160, monthBars.length * 20 + axisOf(width).lines * 13 + 24) }}>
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
                      <Bar dataKey="count" className="cursor-pointer" onClick={(_,index)=>{const row=monthBars[index];if(row)openEvents("Ganti "+row.name+" · "+monthLabel(picked),monthEvents.filter(e=>e.komponen===row.name),false,false);}} name="Ganti" fill="var(--color-count)" radius={[0, 4, 4, 0]} minPointSize={2} isAnimationActive={false}>
                        <LabelList dataKey="count" position="right" offset={4} fontSize={11} fill="var(--color-muted)" />
                      </Bar>
                    </BarChart>
                </ChartContainer>
              )}
            </FitBox>
            <RincianGrafikButton items={monthBars.map((row) => ({ key: row.name, label: `${row.name} — ${row.count.toLocaleString("id-ID")} kali ganti · ${monthLabel(picked)}`, onPick: () => openEvents("Ganti " + row.name + " · " + monthLabel(picked), monthEvents.filter((e) => e.komponen === row.name), false, false) }))} />
            </>
          )
        ) : points.every((point) => point.count === 0) ? (
          <EmptyState compact message="Belum ada ganti periode ini. Coba periode lain." />
        ) : (
          <YearChart data={points} onPick={row=>openTrend(row,false)} barName="Ganti" barColor="var(--color-steel)" lineName={span === "semua" ? "Rata-rata 3 tahun" : "Rata-rata 3 bulan"} current={span === "semua" ? today.slice(0, 4) : today.slice(0, 7)} />
        )}
      </Panel>

      <CardGrid className="items-stretch [&>*]:!h-full [&>*]:!self-stretch">
        <Panel className="flex flex-col"
          title="Part tersering diganti"
          note={top ? `${top.name} menyumbang ${percent(top.count, shareTotal)} dari total pergantian. Panjang bar dibandingkan dengan part terbanyak (100%).` : "Belum ada data."}
        >
          {ranking.length === 0 ? (
            <EmptyState compact message="Belum ada catatan ganti part." />
          ) : (
            <>
              <RankingList rows={ranking.slice(0, RANK_TOP)} komponen={komponen} total={shareTotal} max={maxShare} onPick={setKomponen} onDetails={openRank} />
              {ranking.length > RANK_TOP ? (
                <div className="mt-auto flex justify-end pt-2">
                  <button type="button" className={`${btnSecondary} min-h-11 w-full justify-center lg:min-h-10 sm:w-auto sm:min-w-48`} aria-haspopup="dialog" aria-label={`Lihat semua ${ranking.length} jenis part`} onClick={() => setAllOpen(true)}>
                    Lihat semua part ({ranking.length})
                  </button>
                </div>
              ) : null}
              <Modal open={allOpen} title="Part tersering diganti" description={`${ranking.length} jenis · ${shareTotal.toLocaleString("id-ID")} ganti. Pilih part untuk rincian.`} onClose={() => setAllOpen(false)}>
                <RankingList
                  rows={ranking}
                  komponen={komponen}
                  total={shareTotal}
                  max={maxShare}
                  onDetails={openRank}
                  onPick={(name) => {
                    setKomponen(name);
                    setAllOpen(false);
                  }}
                />
              </Modal>
            </>
          )}
        </Panel>

        <Panel className="flex flex-col gap-3" title={span === "semua" ? "Catatan HM semua tahun" : `Catatan HM ${year}`} note={`${trendSentence(hmStats, "catatan HM", span === "semua" ? "tahun" : "bulan")} Tanpa filter part.`}>
          {hmShown.every((point) => point.count === 0) ? (
            <EmptyState compact message="Belum ada catatan HM pada periode ini." />
          ) : (
            <>
            <YearChart data={hmShown} onPick={row=>openTrend(row,true)} barName="Catatan HM" barColor={STEEL_TINT} lineName={span === "semua" ? "Rata-rata 3 tahun" : "Rata-rata 3 bulan"} current={span === "semua" ? today.slice(0, 4) : today.slice(0, 7)} />
            <dl className="mt-auto grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
              <div className="min-w-0 px-2"><dt className="break-words text-[11px] font-medium text-muted">Total catatan HM</dt><dd className="mt-0.5 break-words text-base font-bold tabular-nums text-ink">{hmStats.total.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">catatan</span></dd></div>
              <div className="min-w-0 px-2"><dt className="break-words text-[11px] font-medium text-muted">Rata-rata {span === "semua" ? "per tahun" : "per bulan"}</dt><dd className="mt-0.5 break-words text-base font-bold tabular-nums text-ink">{formatAvg(hmStats.avg)} <span className="text-[11px] font-medium text-muted">catatan</span></dd></div>
              <div className="min-w-0 px-2"><dt className="break-words text-[11px] font-medium text-muted">{span === "semua" ? "Tahun tersibuk" : "Bulan tersibuk"}</dt><dd className="mt-0.5 break-words text-base font-bold tabular-nums text-ink">{hmStats.peak ? `${hmStats.peak.count.toLocaleString("id-ID")} catatan` : "Belum ada data"}</dd><dd className="break-words text-[11px] text-muted">{hmStats.peak?.label ?? ""}</dd></div>
            </dl>
            </>
          )}
        </Panel>
      </CardGrid>
      <ChartDetailPopup detail={chartDetail} onClose={()=>setChartDetail(null)} />
    </div>
  );
}


/** Rincian grafik satu pola popup/sheet (sama seperti Hari ini): tombol
 *  membuka popup daftar periode, memilih periode membuka detail grafik. */
function RincianGrafikButton({ items }: { items: { key: string; label: string; onPick: () => void }[] }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <>
      <div className="mt-2 flex justify-end">
        <button type="button" aria-haspopup="dialog" className={`${btnSecondary} min-h-11 w-full justify-center lg:min-h-10 sm:w-auto sm:min-w-48`} onClick={() => setOpen(true)}>
          Rincian grafik
        </button>
      </div>
      <Modal open={open} title="Rincian grafik" description="Pilih periode untuk melihat rincian." onClose={() => setOpen(false)}>
        <ul className="space-y-1.5">
          {items.map((item) => (
            <li key={item.key}>
              <button type="button" className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-card px-3 py-2 text-left text-sm font-medium text-ink hover:bg-soft lg:min-h-10" onClick={() => { setOpen(false); item.onPick(); }}>
                <span className="min-w-0 break-words">{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}

const RANK_TOP = 8;

function RankingList({
  rows,
  komponen,
  total,
  max,
  onPick,
  onDetails,
}: {
  rows: { name: string; count: number }[];
  komponen: string;
  total: number;
  max: number;
  onPick: (name: string) => void;
  onDetails: (name:string)=>void;
}) {
  return (
    <ul className="space-y-1.5">
      {rows.map((row) => {
        const active = komponen === row.name;
        return (
          <li key={row.name} className="flex min-w-0 flex-col items-stretch gap-1 border-b border-line py-1.5 last:border-b-0 sm:flex-row sm:gap-2">
            <button
              type="button"
              onClick={() => onDetails(row.name)}
              aria-haspopup="dialog"
              aria-label={`Lihat rincian ${row.name}`} className={`min-h-11 min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left lg:min-h-10 ${active ? "bg-soft" : "hover:bg-soft"}`}
            >
              <span className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[13px]">
                <span className="min-w-0 break-words font-medium leading-snug" title={row.name}>{row.name}</span>
                <span className="shrink-0 whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-steel">
                  {row.count.toLocaleString("id-ID")} kali · {percent(row.count, total)} dari total
                </span>
              </span>
              <span className="block h-2 overflow-hidden rounded-md bg-soft" role="img" aria-label={`Bar ${percent(row.count, max)} dari skala part terbanyak; ${percent(row.count, total)} dari total pergantian`}>
                <span className="block h-2 rounded-md bg-steel" style={{ width: `${(row.count / max) * 100}%` }} />
              </span>
            </button>
            <button type="button" aria-pressed={active} aria-label={active ? `Lepas filter ${row.name}` : `Filter part ini: ${row.name}`} className="inline-flex min-h-10 shrink-0 items-center self-end whitespace-nowrap rounded-lg border border-line px-2.5 text-xs font-semibold text-steel hover:bg-soft sm:self-center" onClick={()=>onPick(active?"":row.name)}>{active?"Lepas filter":"Filter part ini"}</button>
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
  onPick,
}: {
  data: { month: string; short: string; label: string; count: number; rata: number }[];
  onPick:(row:{month:string;short:string;label:string;count:number;rata:number})=>void;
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
    <>
    <FitBox>
      {(width) => {
        const narrow = width < 640;
        // Same month axis as the Hari ini charts (lib/chart-axis).
        return (
          <ChartContainer touchTooltip={false} config={config} className={narrow ? "h-52 touch-pan-y" : "h-60 touch-pan-y lg:h-64"}>
              <ComposedChart data={rows} margin={{ top: 26, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="short" {...monthAxisProps(narrow)} />
                <YAxis allowDecimals={false} width={narrow ? 40 : 44} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <ChartLegend content={<LineLegend lineName={lineName} />} verticalAlign="bottom" />
                <Bar dataKey="count" className="cursor-pointer" onClick={(_,index)=>{if(data[index])onPick(data[index]);}} name={barName} fill="var(--color-count)" radius={[4, 4, 0, 0]} minPointSize={(value) => ((value ?? 0) > 0 ? 3 : 0)} isAnimationActive={false}>
                  <LabelList
                    dataKey="count"
                    position="top"
                    offset={10}
                    fontSize={11}
                    fill="var(--color-muted)"
                    formatter={(value: number) => (value > 0 ? value.toLocaleString("id-ID") : "")}
                  />
                </Bar>
                <Line dataKey="rataSelesai" name={lineName} stroke="var(--color-rataSelesai)" strokeWidth={2} dot={(p:{cx?:number;cy?:number;index?:number})=>{const row=data[p.index??-1];return row&&Number.isFinite(p.cx)&&Number.isFinite(p.cy)?<g key={p.index} className="cursor-pointer" onClick={()=>onPick(row)}><circle cx={p.cx} cy={p.cy} r={9} fill="transparent"/><circle cx={p.cx} cy={p.cy} r={2.5} fill="var(--color-ink)"/></g>:<g key={p.index}/>;}} connectNulls={false} isAnimationActive={false} />
                <Line dataKey="rataBerjalan" name={`${lineName} (berjalan)`} stroke="var(--color-rataBerjalan)" strokeWidth={2} strokeDasharray="4 4" dot={(p:{cx?:number;cy?:number;index?:number})=>{const row=data[p.index??-1];return row&&Number.isFinite(p.cx)&&Number.isFinite(p.cy)?<g key={p.index} className="cursor-pointer" onClick={()=>onPick(row)}><circle cx={p.cx} cy={p.cy} r={9} fill="transparent"/><circle cx={p.cx} cy={p.cy} r={2.5} fill="var(--color-ink)"/></g>:<g key={p.index}/>;}} connectNulls={false} isAnimationActive={false} legendType="none" />
              </ComposedChart>
          </ChartContainer>
        );
      }}
    </FitBox>
    <RincianGrafikButton items={data.map((row) => ({ key: row.month, label: `${row.label} — ${row.count.toLocaleString("id-ID")} ${barName.toLocaleLowerCase("id-ID")}`, onPick: () => onPick(row) }))} />
    </>
  );
}

/** Legend: bar swatch + solid line + dashed line explained in words (no colour-only meaning). */
function LineLegend({ lineName, payload }: { lineName: string; payload?: { value?: string; dataKey?: string | number; color?: string; type?: string }[] }) {
  const bar = payload?.find((entry) => entry.dataKey === "count");
  return (
    <ul className="grid w-full grid-cols-1 gap-x-4 gap-y-1 pt-2 text-[11px] leading-4 text-muted sm:flex sm:flex-wrap sm:text-xs">
      {bar ? (
        <li className="inline-flex min-w-0 items-start gap-1.5">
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
        putus-putus = belum selesai
      </li>
    </ul>
  );
}

/** Neutral second series (HM records next to part changes): a tint of the accent, never a status colour. */
const STEEL_TINT = "color-mix(in srgb, var(--color-steel) 50%, var(--color-card))";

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
    const names=splitNames(e.mechanicNameDisplay ?? e.mechanicName);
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
    lifetimes.push({part:e.komponen!,cn:e.cn,hm:e.hm-p.hm,spo,pct:(e.hm-p.hm)/spo*100,installer:splitNames(p.mechanicNameDisplay ?? p.mechanicName).join(", ")||"Belum tercatat",names:splitNames(p.mechanicNameDisplay ?? p.mechanicName),date:e.tanggal});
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
  const selectedJobs=replacements.filter(e=>splitNames(e.mechanicNameDisplay ?? e.mechanicName).some(n=>identity(n)===selectedMechanic));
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
      sheet("RINGKASAN",[["SITE","PERIODE","UNIT MASTER (unit)","PERGANTIAN (kali)","UNIT DITANGANI (unit)","LIFETIME VALID (interval)","RATA-RATA SPO (%)","MEKANIK UNIK (orang)","KETERLIBATAN MEKANIK (kali)"],[site,month,units.length,replacements.length,new Set(replacements.map(e=>e.cn)).size,lifetimes.length,avg,knownMechanics.length,involvement]]);
      sheet("PERGANTIAN",[["UNIT (unit)","TANGGAL","HM (HM)","PART","PROBLEM","MEKANIK"],...replacements.map(e=>[e.cn,e.tanggal,e.hm,e.komponen,e.problem,e.mechanicNameDisplay ?? e.mechanicName??""])]);
      sheet("MEKANIK",[["MEKANIK","KETERLIBATAN (kali)","UNIT (unit)","JENIS PART (jenis)"],...mechanics.map(g=>[g.name,g.count,g.units.size,g.parts.size])]);
      sheet("LIFETIME MEKANIK",[["MEKANIK","INTERVAL VALID (interval)","RATA-RATA LIFETIME (HM)","RATA-RATA SPO (%)","MENCAPAI SPO (interval)"],...individualRows.map(r=>[r.name,r.lifetime?.count??0,r.lifetime?r.lifetime.hm/r.lifetime.count:null,r.lifetime?r.lifetime.pct/r.lifetime.count:null,r.lifetime?.hit??0])]);
      sheet("LIFETIME",[["PART","UNIT (unit)","TANGGAL GANTI","LIFETIME (HM)","SPO MASTER (HM)","PENCAPAIAN (%)","MEKANIK PEMASANG SEBELUMNYA"],...lifetimes.map(r=>[r.part,r.cn,r.date,r.hm,r.spo,r.pct,r.installer])]);
      sheet("PLAN BULAN DEPAN",[["UNIT (unit)","PART","TANGGAL PLAN SAAT INI","STATUS"],...plans.map(p=>[p.cn,p.komponen,p.tglPlan,p.status])]);
      const backlogRows=(items:typeof backlog.items)=>[["UNIT (unit)","PART","SECTION","DIBUAT (WITA)","STATUS PEKERJAAN SAAT INI","STATUS PART SAAT INI","KEBUTUHAN (jumlah)","DITERIMA (jumlah)","SATUAN","TARGET","PIC"],...items.map(b=>[b.cn,b.component,b.section,new Date(b.createdAt).toLocaleDateString("sv-SE",{timeZone:"Asia/Makassar"}),b.workStatus,b.procurementStatus,b.qtyNeeded,b.qtyReceived,b.unitName,b.targetDate,b.pic])];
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
      const body="<h1>MEKTEK | Laporan Bulanan</h1><p>Site: "+esc(site)+" · Periode: "+esc(monthLabel(month))+"</p><h2>Ringkasan</h2>"+table(["Indikator","Nilai"],[["Unit master terkini (unit)",units.length],["Pergantian aktual (kali)",replacements.length],["Mekanik unik (orang)",knownMechanics.length],["Keterlibatan mekanik (kali)",involvement],["Interval valid (interval)",lifetimes.length],["Rata-rata SPO (%)",avg==null?"—":avg.toLocaleString("id-ID",{minimumFractionDigits:1,maximumFractionDigits:1})+"%"],["Backlog dibuat bulan ini (item)",created.length],["Backlog aktif terkini (item)",active.length]])+"<h2>Aktivitas mekanik</h2>"+table(["Nama","Keterlibatan (kali)","Unit ditangani (unit)","Jenis part (jenis)"],mechanics.map(g=>[g.name,g.count,g.units.size,g.parts.size]))+"<h2>Riwayat pergantian</h2>"+table(["Tanggal","Unit (unit)","Part","HM (HM)","Mekanik"],replacements.map(e=>[e.tanggal,e.cn,e.komponen,e.hm,e.mechanicNameDisplay ?? e.mechanicName]))+"<h2>Backlog dibuat pada periode laporan</h2>"+table(["Unit (unit)","Part","Status pekerjaan terkini","Kebutuhan (jumlah)","Diterima (jumlah)"],created.map(b=>[b.cn,b.component,b.workStatus,b.qtyNeeded,b.qtyReceived]))+"<h2>Plan bulan depan (estimasi terkini)</h2>"+table(["Unit (unit)","Part","Tanggal plan","Status"],plans.map(p=>[p.cn,p.komponen,p.tglPlan,p.status]))+"<p>Backlog dan plan menggunakan status terkini, bukan snapshot historis. SPO memakai standar master saat ini.</p>";
      popup.document.open();popup.document.write('<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan MEKTEK</title><style>@page{size:A4;margin:14mm}body{font:11px Arial;color:CanvasText}h1{font-size:20px}h2{font-size:14px;margin-top:20px}table{width:100%;border-collapse:collapse}td,th{border:1px solid silver;padding:5px;text-align:left;overflow-wrap:anywhere}th{background:whitesmoke}thead{display:table-header-group}tr{break-inside:avoid}</style></head><body>'+body+'</body></html>');popup.document.close();popup.focus();popup.print();
    }catch{popup.close();setError("Laporan gagal dibuat. Coba lagi.");}finally{setBusy(false);}
  }
  const activityRows=mechanics.filter(g=>g.name.toLowerCase().includes(query.trim().toLowerCase()));
  const lifetimeRows=individualRows.filter(r=>r.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="min-w-0 space-y-2.5">
    <Panel compact title="Mekanik & laporan" note="Aktivitas per site · periode bebas" icon={UsersRound}>
      <Toolbar className="[&_[data-slot='field']]:col-span-2 md:[&>div]:grid-cols-3 md:[&_[data-slot='field']]:col-span-1 lg:[&>div]:!ml-0 lg:[&>div]:w-full lg:[&>div]:!grid-cols-[minmax(0,1fr)_11rem_11rem] lg:[&>div]:!justify-stretch"
        filters={<Picker label="Bulan laporan" value={month} options={months.map(value=>({value,label:monthLabel(value)}))} onChange={setMonth}/>}
        actions={<>
          <Button type="button" variant="secondary" className="min-h-11 min-w-0 self-end lg:min-h-10" aria-label="Unduh Excel laporan bulanan" disabled={busy} onClick={download}><Download className="size-4 shrink-0"/> Unduh Excel</Button>
          <Button type="button" variant="secondary" className="min-h-11 min-w-0 self-end lg:min-h-10" aria-label="Cetak atau PDF laporan bulanan" disabled={busy} onClick={printReport}><Printer className="size-4 shrink-0"/> Cetak PDF</Button>
        </>}
      />
      {busy?<p role="status" className="mt-2 text-xs text-muted">Menyiapkan laporan…</p>:null}
      {error?<div role="alert" className="mt-2 rounded-lg bg-danger-bg p-2 text-xs text-danger">{error}</div>:null}
    </Panel>
    <div className="grid min-w-0 auto-rows-fr grid-cols-2 items-stretch gap-2.5 md:grid-cols-4">
      <KpiCard label="Mekanik" value={knownMechanics.length} unit="orang" hint="Tercatat pada bulan laporan" icon={UsersRound}/>
      <KpiCard label="Pergantian" value={replacements.length} unit="kali" hint="Pergantian part bulan laporan" icon={Activity}/>
      <KpiCard label="Unit ditangani" value={new Set(replacements.map(e=>e.cn)).size} unit="unit" hint="Unit yang diganti part-nya" icon={Truck}/>
      <KpiCard label="Rata-rata SPO" value={avg==null?"-":avg.toLocaleString("id-ID",{minimumFractionDigits:1,maximumFractionDigits:1})} unit="%" hint="Dari interval lifetime valid" icon={BarChart3} compact/>
    </div>
    <div className="min-w-0">
      <Toolbar search={<label className="block min-w-0"><span className="mb-1 block text-[13px] font-medium text-ink">Cari mekanik</span><span className="relative block min-w-0"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true"/><Input className="pl-9" aria-label="Cari mekanik" placeholder="Cari nama mekanik..." value={query} onChange={e=>setQuery(e.target.value)}/></span></label>} />
    </div>
    <div className="grid min-w-0 items-stretch gap-3 lg:grid-cols-2">
      <Panel compact title="Aktivitas mekanik" note={involvement+" kali keterlibatan · "+activityRows.length+" nama"} icon={UsersRound}>
        <div className="grid max-h-72 min-w-0 gap-x-4 overflow-y-auto overflow-x-hidden overscroll-contain pr-0.5 sm:grid-cols-2 sm:[&>*:only-child]:col-span-2 lg:max-h-64 lg:grid-cols-1 lg:[&>*:only-child]:col-span-1">
          {activityRows.map(g=><ListRow key={g.name} className="h-auto rounded-none border-0 border-b border-line bg-transparent px-0 py-2.5 last:border-b-0 sm:px-0" title={g.name}
            meta={<span className="grid min-w-0 grid-cols-3 gap-2 pt-1 text-xs"><span className="min-w-0"><span className="block break-words text-muted">Pergantian</span><strong className="tabular-nums text-ink">{g.count} kali</strong></span><span className="min-w-0"><span className="block break-words text-muted">Unit</span><strong className="tabular-nums text-ink">{g.units.size} unit</strong></span><span className="min-w-0"><span className="block break-words text-muted">Jenis part</span><strong className="tabular-nums text-ink">{g.parts.size} jenis</strong></span></span>}
            value={g.count} valueLabel="kali"
            actions={!g.missing ? <RowAction kind="view" aria-label={"Lihat detail "+g.name} onClick={()=>setSelectedMechanic(identity(g.name))} /> : undefined}
          />)}
          {!activityRows.length?<EmptyState compact message="Tidak ada aktivitas yang cocok."/>:null}
        </div>
      </Panel>
      <Panel compact title="Lifetime pemasang" note="Interval valid yang berakhir pada bulan laporan" icon={BarChart3}>
        <div className="grid max-h-72 min-w-0 gap-x-4 overflow-y-auto overflow-x-hidden overscroll-contain pr-0.5 sm:grid-cols-2 sm:[&>*:only-child]:col-span-2 lg:max-h-64 lg:grid-cols-1 lg:[&>*:only-child]:col-span-1">
          {lifetimeRows.map(r=><ListRow key={r.key} className="h-auto rounded-none border-0 border-b border-line bg-transparent px-0 py-2.5 last:border-b-0 sm:px-0" title={r.name}
            meta={<span className="grid min-w-0 grid-cols-3 gap-2 pt-1 text-xs"><span className="min-w-0"><span className="block break-words text-muted">Interval valid</span><strong className="tabular-nums text-ink">{r.lifetime?.count??0} interval</strong></span><span className="min-w-0"><span className="block break-words text-muted">Rata-rata</span><strong className="break-words tabular-nums text-ink">{r.lifetime?Math.round(r.lifetime.hm/r.lifetime.count).toLocaleString("id-ID")+" HM":"—"}</strong></span><span className="min-w-0"><span className="block break-words text-muted">SPO</span><strong className={"tabular-nums "+(!r.lifetime?"text-muted":r.lifetime.pct/r.lifetime.count<50?"text-danger":r.lifetime.pct/r.lifetime.count<100?"text-amber":"text-ok")}>{r.lifetime?(r.lifetime.pct/r.lifetime.count).toLocaleString("id-ID",{minimumFractionDigits:1,maximumFractionDigits:1})+"%":"—"}</strong></span></span>}
            value={r.lifetime ? <span className={r.lifetime.pct/r.lifetime.count<50?"text-danger":r.lifetime.pct/r.lifetime.count<100?"text-amber":"text-ok"}>{(r.lifetime.pct/r.lifetime.count).toLocaleString("id-ID",{minimumFractionDigits:1,maximumFractionDigits:1})}</span> : "—"} valueLabel="% SPO"
            actions={<RowAction kind="view" aria-label={"Lihat detail "+r.name} onClick={()=>setSelectedMechanic(r.key)} />}
          />)}
          {!lifetimeRows.length?<EmptyState compact message="Tidak ada lifetime yang cocok."/>:null}
        </div>
      </Panel>
    </div>
    <Modal open={selectedMechanic!==null} size="lg" title={individualNames.get(selectedMechanic??"")??"Detail mekanik"} description={"Periode "+monthLabel(month)} onClose={()=>setSelectedMechanic(null)}>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <section className="min-w-0"><h3 className="text-sm font-semibold text-ink">Aktivitas</h3><p className="mb-1 text-xs text-muted">{selectedJobs.length} kali pergantian</p><div className="max-h-64 min-w-0 divide-y divide-line overflow-y-auto overflow-x-hidden">{selectedJobs.map(e=><div key={e.id} className="min-w-0 space-y-1 py-2 text-xs"><strong className="block break-words text-sm leading-snug" title={`${e.cn} · ${e.komponen}`}>{e.cn} · {e.komponen}</strong><p className="break-words tabular-nums text-muted">{e.tanggal} · {e.hm??"—"} HM</p><p className="break-words" title={e.mechanicNameDisplay ?? e.mechanicName ?? undefined}>{e.mechanicNameDisplay ?? e.mechanicName}</p></div>)}{!selectedJobs.length?<EmptyState compact message="Belum ada aktivitas."/>:null}</div></section>
        <section className="min-w-0"><h3 className="text-sm font-semibold text-ink">Lifetime</h3><p className="mb-1 text-xs text-muted">{selectedLifetime.length} interval valid</p><div className="max-h-64 min-w-0 divide-y divide-line overflow-y-auto overflow-x-hidden">{selectedLifetime.map((r,i)=><div key={i} className="min-w-0 space-y-1 py-2 text-xs"><strong className="block break-words text-sm leading-snug" title={`${r.cn} · ${r.part}`}>{r.cn} · {r.part}</strong><p className="break-words tabular-nums text-muted">{r.date} · {r.hm} HM</p><Badge tone={r.pct>=100?"ok":r.pct<50?"danger":"warning"} title={`${r.pct.toLocaleString("id-ID",{minimumFractionDigits:1,maximumFractionDigits:1})}% SPO`}><span className="break-words">{r.pct.toLocaleString("id-ID",{minimumFractionDigits:1,maximumFractionDigits:1})}% SPO</span></Badge><p className="break-words" title={`Tim: ${r.installer}`}>Tim: {r.installer}</p></div>)}{!selectedLifetime.length?<EmptyState compact message="Belum ada interval valid."/>:null}</div></section>
      </div>
    </Modal>
    <p className="text-xs leading-relaxed text-muted" title="Satu ganti bisa melibatkan beberapa mekanik; total aktual tidak digandakan. SPO memakai master kini, bukan penilaian mekanik. Plan = estimasi terkini.">Satu ganti bisa melibatkan beberapa mekanik; total aktual tidak digandakan. {lifetimes.length ? `SPO dari ${lifetimes.length} interval valid memakai master kini, bukan penilaian mekanik.` : "Belum ada interval valid untuk menilai SPO."} Plan = estimasi terkini.</p>
  </section>;
}
