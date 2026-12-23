import { UsersRound, Truck, Search, Download, Printer, X, ChevronRight } from "lucide-react";
import { Button } from "@/components/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { listBacklogs } from "@/lib/backlog-api";
import { BentoGrid } from "@/components/ui/bento-grid";
import { monthAxisProps } from "@/lib/chart-axis";
import { EmptyState } from "@/components/empty-state";
import { HeaderChip, PageHeader } from "@/components/page-header";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { Activity, CalendarRange, Layers3, RotateCcw, TrendingUp as PageIcon, BarChart3 } from "lucide-react";
import { useMemo, useState } from "react";
import { useSiteKode, useSnapshot } from "@/lib/role";
import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, XAxis, YAxis } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { eventDetailRows, type ChartDetail } from "@/lib/chart-detail";
import { ChartDetailList, WrapTick } from "@/components/excel-charts";
import { wrapAxis } from "@/lib/wrap-label";
import { FitBox } from "@/components/fit-chart";
import type { PeriodSpan } from "@/components/period-picker";
import { ChipRow, ListRow, Modal, Picker, Toolbar } from "@/components/ui";
import { btnSecondary } from "@/lib/button-style";
import { CardGrid, Panel } from "@/components/viz";
import { percent, trendSentence, trendStats, withAverage, yearCounts, allYearCounts } from "@/lib/insights";
import { monthLabel, addMonthsISO } from "@/lib/engine";
import { SectionMultiPicker, matchesSections, sectionFilterLabel, sectionOf, sectionOptions } from "@/components/section-filter";


export const Route = createFileRoute("/_app/tren")({
  component: TrenPage,
});

function TrenPage() {
  const { events: allEvents, components, today, units } = useSnapshot();
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const unitSection = useMemo(() => new Map(units.map((u) => [u.cn, sectionOf(u)])), [units]);
  const events = useMemo(() => allEvents.filter((e) => matchesSections(unitSection.get(e.cn) ?? "Tanpa lokasi", selectedSections)), [allEvents, unitSection, selectedSections]);
  const site=useSiteKode().toLocaleUpperCase("id-ID");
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
    setSelectedSections([]);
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
  const openEvents=(title:string,rows:typeof events,hm=false,grouped=true,metric?:ChartDetail["metric"])=>setChartDetail({title,description:`Site ${site} · ${rows.length.toLocaleString("id-ID")} ${hm?"catatan HM":"catatan ganti part"} pada pilihan ini, sesuai filter yang aktif.`,rows:eventDetailRows(rows,hm),unit:hm?"Catatan HM":"Catatan ganti",groupLabel:hm?"Kode unit":"Jenis Part",grouped,metric});
  const openTrend=(row:typeof points[number],hm:boolean)=>{
    const currentKey=span==="semua"?today.slice(0,4):today.slice(0,7);
    const periodWord=span==="semua"?"tahun":"bulan";
    const state=row.month===currentKey?` · ${periodWord} berjalan, belum selesai`:row.month>currentKey?` · ${periodWord} belum terjadi`:"";
    openEvents((hm?"Catatan HM":"Ganti Part")+" · "+row.label+state,events.filter(e=>e.tanggal.startsWith(row.month)&&(hm?e.jenis==="UPDATE HM":e.jenis==="GANTI KOMPONEN"&&(!komponen||e.komponen===komponen))),hm,true,{label:`Rata-rata bergerak 3 ${periodWord} (jumlah 3 ${periodWord} terakhir ÷ 3)`,value:`${formatAvg(row.rata)} ${hm?"catatan":"kali"}/${periodWord}`});
  };
  const openRank=(name:string)=>{setAllOpen(false);openEvents("Riwayat ganti · "+name,events.filter(e=>e.jenis==="GANTI KOMPONEN"&&e.komponen===name&&(span==="semua"||e.tanggal.startsWith(String(year)))&&(span!=="bulan"||e.tanggal.startsWith(picked))),false,false);};

  return (
    <div className="min-w-0 space-y-2.5">
      <PageHeader icon={PageIcon} title="Tren ganti part"
        description={<>{span === "bulan"
          ? `${monthStats.total.toLocaleString("id-ID")} kali ganti part pada ${monthLabel(picked)}${monthStats.days ? ` · rata-rata ${formatAvg(monthStats.avgPerDay)} kali per hari` : ""}.${monthStats.peak ? ` Hari tersibuk ${monthStats.peak.label}: ${monthStats.peak.count.toLocaleString("id-ID")} kali ganti.` : ""}`
          : trendSentence(stats, "catatan ganti part", span === "semua" ? "tahun" : "bulan")}</>}
        actions={<>
          <HeaderChip><span className="font-semibold tabular-nums text-ink">{(span === "bulan" ? monthStats.total : stats.total).toLocaleString("id-ID")}</span> kali ganti part · {span === "semua" ? "Semua tahun" : span === "bulan" ? monthLabel(picked) : year}</HeaderChip>
        </>} />

      <section aria-label="Filter tren" className="sticky top-[5.95rem] shadow-[0_8px_16px_-12px_rgb(0_0_0/0.35)] z-30 min-w-0 space-y-2 lg:static">
        <div className="rounded-2xl border border-line bg-card p-2.5">
          <Toolbar className="[&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0 [&_button]:w-full"             filters={<>
              <Picker label="Periode" value={span} placeholder="Periode" options={[
                { value: "semua", label: "Semua tahun" },
                { value: "tahun", label: "Per tahun" },
                { value: "bulan", label: "Per bulan" },
              ]} onChange={(value) => setSpan(value as PeriodSpan)} />
              <Picker label="Tahun" value={String(year)} placeholder="Tahun" options={years.map((item) => ({ value: String(item), label: String(item) }))}
                onChange={(value) => setYear(Number(value))} />
              <SectionMultiPicker value={selectedSections} options={sectionOptions(units)} onChange={setSelectedSections} />
              <div className="min-w-0">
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
              <button type="button" className={`${btnSecondary} w-full min-w-0 justify-center`} aria-label="Atur ulang filter tren" title="Atur ulang filter tren" onClick={resetFilters}>
                <RotateCcw className="size-4 shrink-0" aria-hidden="true" /> Atur ulang
              </button>
            }
          />
          {komponen || span === "bulan" || selectedSections.length ? (
            <ChipRow className="mt-2 border-t border-line pt-2">
              <span className="text-xs font-semibold text-muted">Filter aktif:</span>
              <span className="inline-flex min-h-9 items-center break-words rounded-lg border border-line bg-soft/60 px-2.5 py-1 text-xs font-medium text-ink">{span === "bulan" ? monthLabel(picked) : span === "semua" ? "Semua tahun" : String(year)}</span>
              {selectedSections.length ? (
                <button type="button" aria-label={`Hapus filter ${sectionFilterLabel(selectedSections)}`} onClick={() => setSelectedSections([])}
                  title={sectionFilterLabel(selectedSections)}
                  className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-medium text-ink hover:bg-soft">
                  <span className="min-w-0 break-words text-left">{sectionFilterLabel(selectedSections)}</span>
                  <X className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                </button>
              ) : null}
              {komponen ? (
                <button type="button" aria-label={`Hapus filter Part: ${komponen}`} onClick={() => setKomponen("")}
                  title={`Part: ${komponen}`}
                  className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-medium text-ink hover:bg-soft">
                  <span className="min-w-0 break-words text-left">Part: {komponen}</span>
                  <X className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                </button>
              ) : null}
            </ChipRow>
          ) : null}
        </div>
      </section>

      <BentoGrid role="group" aria-label="Ringkasan tren ganti part" className="auto-rows-fr grid-cols-2 gap-2 md:grid-cols-4 [&>*]:h-full [&>*]:self-stretch">
        {span === "bulan" ? (
          <>
            <Stat label="Pergantian part" value={monthStats.total.toLocaleString("id-ID")} hint={komponen ? `Part: ${komponen}` : monthLabel(picked)} icon={Layers3} tone="steel" unit="kali" />
            <Stat label="Rata-rata ganti per hari" value={formatAvg(monthStats.avgPerDay)} hint={monthStats.days ? `Dari ${monthStats.days} hari ${picked === today.slice(0, 7) ? "berjalan" : "pada bulan ini"}` : "Bulan belum berjalan"} icon={Activity} tone="ok" unit="kali/hari" />
            <Stat label="Ganti terbanyak sehari" value={monthStats.peak ? String(monthStats.peak.count) : "-"} hint={monthStats.peak?.label ?? "Belum ada data"} icon={BarChart3} tone="prepare" unit="kali" />
            <Stat label="Jenis part diganti" value={monthStats.kinds.toLocaleString("id-ID")} hint={monthBars[0] ? `Terbanyak: ${monthBars[0].name}` : "Belum ada data"} icon={CalendarRange} tone="neutral" unit="jenis" />
          </>
        ) : (
          <>
            <Stat label="Pergantian part" value={stats.total.toLocaleString("id-ID")} hint={komponen ? `Part: ${komponen}` : "Semua part"} icon={Layers3} tone="steel" unit="kali" />
            <Stat label={span === "semua" ? "Rata-rata ganti per tahun" : "Rata-rata ganti per bulan"} value={formatAvg(stats.avg)} hint={span === "semua" ? `Total ganti ÷ ${stats.months} tahun data` : `Total ganti ÷ ${stats.months} bulan kalender${year === todayYear ? ", termasuk bulan belum terjadi" : ""}` } icon={Activity} tone="ok" unit={span === "semua" ? "kali/tahun" : "kali/bulan"} />
            <Stat label={span === "semua" ? "Tahun tersibuk" : "Bulan tersibuk"} value={stats.peak ? String(stats.peak.count) : "-"} hint={stats.peak?.label ?? "Belum ada data"} icon={BarChart3} tone="prepare" unit="kali" />
            <Stat label={span === "semua" ? "Ganti 3 tahun terakhir" : "Ganti 3 bulan terakhir"} value={stats.last3.toLocaleString("id-ID")} hint={stats.months >= 6 ? `Periode sebelumnya: ${stats.prev3.toLocaleString("id-ID")} kali` : "Data pembanding kurang"} icon={CalendarRange} tone="neutral" unit="kali" />
          </>
        )}
      </BentoGrid>

      <Panel
        title={span === "bulan" ? `Ganti part per jenis, ${monthLabel(picked)}` : span === "semua" ? "Ganti part per tahun" : komponen ? `${komponen} diganti kapan` : `Ganti part per bulan, ${year}`}
        note={span === "bulan" ? `Jumlah ganti per jenis part, ${monthLabel(picked)}${picked === today.slice(0, 7) ? " (bulan berjalan, belum selesai)" : ""}.` : span === "semua" ? "Batang: ganti per tahun. Garis: rata-rata bergerak 3 tahun." : `Batang: ganti per bulan ${year}. Garis: rata-rata bergerak 3 bulan.`}
      >
        {span === "bulan" ? (
          monthBars.length === 0 ? (
            <EmptyState compact message="Belum ada ganti bulan ini. Catat di menu Catat." />
          ) : (
            <>
            <FitBox>
              {(width) => (
                <ChartContainer touchTooltip={false} config={{ count: { label: "Ganti part", color: "var(--color-steel)" } }} style={{ height: Math.max(168, monthBars.length * 28 + axisOf(width).lines * 8 + 28) }}>
                    <BarChart layout="vertical" data={monthBars} margin={{ top: 4, right: 28, left: 4, bottom: 0 }}>
                      <XAxis type="number" allowDecimals={false} domain={[0, "dataMax"]} tickCount={5} tick={{ fontSize: 11 }} tickFormatter={(value: number) => value.toLocaleString("id-ID")} axisLine={false} tickLine={false} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={axisOf(width).axis}
                        tick={<WrapTick maxChars={axisOf(width).maxChars} mono={false} />}
                        interval={0}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Bar dataKey="count" maxBarSize={16} className="cursor-pointer" onClick={(_,index)=>{const row=monthBars[index];if(row)openEvents("Ganti "+row.name+" · "+monthLabel(picked),monthEvents.filter(e=>e.komponen===row.name),false,false);}} name="Ganti part" fill="var(--color-count)" radius={[0, 4, 4, 0]} minPointSize={2} isAnimationActive={false}>
                        <LabelList dataKey="count" position="right" offset={4} fontSize={11} fill="var(--color-muted)" formatter={(value: number) => `${value.toLocaleString("id-ID")} kali`} />
                      </Bar>
                    </BarChart>
                </ChartContainer>
              )}
            </FitBox>
            <p className="mt-1 text-[11px] leading-snug text-muted">Skala batang 0–{(monthBars[0]?.count ?? 0).toLocaleString("id-ID")} kali · ketuk batang untuk daftar unitnya.</p>
            <ChartDetailList items={monthBars.map((row) => ({ key: row.name, label: `${row.name} — ${row.count.toLocaleString("id-ID")} kali ganti · ${monthLabel(picked)}`, onPick: () => openEvents("Ganti " + row.name + " · " + monthLabel(picked), monthEvents.filter((e) => e.komponen === row.name), false, false) }))} />
            </>
          )
        ) : points.every((point) => point.count === 0) ? (
          <EmptyState compact message="Belum ada ganti periode ini. Coba periode lain." />
        ) : (
          <YearChart data={points} onPick={row=>openTrend(row,false)} barName="Ganti part" barColor="var(--color-steel)" lineName={span === "semua" ? "Rata-rata bergerak 3 tahun" : "Rata-rata bergerak 3 bulan"} periodWord={span === "semua" ? "tahun" : "bulan"} current={span === "semua" ? today.slice(0, 4) : today.slice(0, 7)} />
        )}
      </Panel>

      <OperationalReport selectedSections={selectedSections} />
      <CardGrid>
        <Panel
          title="Part tersering diganti"
          note={top ? `${top.name} terbanyak: ${percent(top.count, shareTotal)} dari ${shareTotal.toLocaleString("id-ID")} kali ganti pada periode ini.` : "Belum ada data."}
        >
          {ranking.length === 0 ? (
            <EmptyState compact message="Belum ada catatan ganti part." />
          ) : (
            <>
              <RankingList rows={ranking.slice(0, RANK_TOP)} komponen={komponen} total={shareTotal} max={maxShare} onPick={setKomponen} onDetails={openRank} />
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                <span className="min-w-0 text-xs text-muted">Menampilkan <span className="font-semibold tabular-nums text-ink">{Math.min(RANK_TOP, ranking.length)}</span> dari {ranking.length.toLocaleString("id-ID")} jenis · ketuk baris untuk filter</span>
                {ranking.length > RANK_TOP ? (
                  <button type="button" className={`${btnSecondary} w-auto shrink-0 justify-center px-3`} aria-haspopup="dialog" aria-label={`Lihat semua ${ranking.length} jenis part`} onClick={() => setAllOpen(true)}>
                    Lihat semua part ({ranking.length})
                  </button>
                ) : null}
              </div>
              <Modal open={allOpen} title="Part tersering diganti" description={`${ranking.length} jenis · ${shareTotal.toLocaleString("id-ID")} ganti. Ketuk part untuk rincian.`} onClose={() => setAllOpen(false)}>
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

        <Panel title={span === "semua" ? "Catatan HM semua tahun" : `Catatan HM ${year}`} note={`${trendSentence(hmStats, "catatan HM", span === "semua" ? "tahun" : "bulan")} Tanpa filter part.`}>
          {hmShown.every((point) => point.count === 0) ? (
            <EmptyState compact message="Belum ada catatan HM pada periode ini." />
          ) : (
            <YearChart data={hmShown} onPick={row=>openTrend(row,true)} barName="Catatan HM" barColor={STEEL_TINT} lineName={span === "semua" ? "Rata-rata bergerak 3 tahun" : "Rata-rata bergerak 3 bulan"} periodWord={span === "semua" ? "tahun" : "bulan"} current={span === "semua" ? today.slice(0, 4) : today.slice(0, 7)} />
          )}
          <dl className="mt-2 grid flex-1 grid-cols-2 grid-rows-2 items-stretch gap-1.5 pb-2 text-center" aria-label="Ringkasan catatan HM">
            {[[hmStats.total.toLocaleString("id-ID") + " catatan","Total catatan HM"],[formatAvg(hmStats.avg) + (span === "semua" ? " catatan/tahun" : " catatan/bulan"),span === "semua" ? `Rata-rata per tahun, total ÷ ${hmStats.months} tahun data` : `Rata-rata per bulan, total ÷ ${hmStats.months} bulan kalender`],[hmStats.peak ? hmStats.peak.count.toLocaleString("id-ID") + " catatan" : "-",(span === "semua" ? "Tahun" : "Bulan") + " tersibuk" + (hmStats.peak ? ": " + hmStats.peak.label : "")],[hmStats.last3.toLocaleString("id-ID") + " catatan","Catatan HM 3 " + (span === "semua" ? "tahun" : "bulan") + " terakhir"]].map(([value,label])=>(
              <div key={label} className="flex h-full min-w-0 flex-col items-center justify-center rounded-xl border border-line bg-soft/40 px-2 py-2 text-center"><dt className="text-[11px] leading-snug text-muted">{label}</dt><dd className="mt-0.5 text-base font-bold tabular-nums text-ink">{value}</dd></div>))}
          </dl>
          <p className="mt-auto flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] text-muted"><span>Ketuk batang untuk rincian catatan.</span><span className="font-semibold tabular-nums text-ink">{hmStats.total.toLocaleString("id-ID")} catatan HM</span></p>
        </Panel>
      </CardGrid>
      <ChartDetailPopup detail={chartDetail} onClose={()=>setChartDetail(null)} />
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
    <ul className="space-y-1">
      {rows.map((row) => {
        const active = komponen === row.name;
        return (
          <li key={row.name} className={`flex min-w-0 items-center gap-1.5 rounded-xl border bg-card p-1.5 ${active ? "border-steel" : "border-line"}`}>
            <button
              type="button"
              onClick={() => onPick(active ? "" : row.name)}
              aria-pressed={active}
              aria-label={active ? `Lepas filter ${row.name}` : `Filter ${row.name}`} className={`min-h-9 min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left ${active ? "bg-soft" : "hover:bg-soft"}`}
            >
              <span className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                <span className="min-w-0 line-clamp-2 hyphens-none font-medium [overflow-wrap:normal] [word-break:normal]" title={row.name}>{row.name}</span>
                <span className="shrink-0 whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-steel">
                  {row.count.toLocaleString("id-ID")} kali · {percent(row.count, total)} dari total ganti
                </span>
              </span>
              <span className="block h-2 overflow-hidden rounded-md bg-soft" role="img" aria-label={`Bar ${percent(row.count, max)} dari skala part terbanyak; ${percent(row.count, total)} dari total pergantian`}>
                <span className="block h-2 rounded-md bg-steel" style={{ width: `${(row.count / max) * 100}%`, minWidth: row.count > 0 ? 4 : 0 }} />
              </span>
            </button>
            <button type="button" className="flex h-10 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft focus-visible:outline-2" aria-label={`Lihat rincian ${row.name}`} title={`Lihat rincian ${row.name}`} onClick={() => onDetails(row.name)}><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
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
  periodWord,
  current,
  onPick,
}: {
  data: { month: string; short: string; label: string; count: number; rata: number }[];
  onPick:(row:{month:string;short:string;label:string;count:number;rata:number})=>void;
  barName: string;
  barColor: string;
  lineName: string;
  /** "bulan" or "tahun": the period each bar and the 3-period average count. */
  periodWord: string;
  /** "2026-11" (or "2026" for the all-years view): this period is running, later ones have not happened. */
  current: string;
}) {
  // Average line: solid through the last complete period. It only continues
  // (dashed) into the running period when that period already has data; an
  // empty running month (e.g. December with no bar yet) and future months get
  // no line at all, so the line never reads as data that does not exist.
  const currentRow = data.find((row) => row.month === current);
  const drawCurrent = currentRow != null && currentRow.count > 0;
  const lastDone = [...data].reverse().find((row) => row.month < current);
  const rows = data.map((row, index) => {
    const done = row.month < current;
    const bridge = drawCurrent && index + 1 < data.length && data[index + 1].month === current;
    return { ...row, rataSelesai: done ? row.rata : null, rataBerjalan: bridge || (row.month === current && drawCurrent) ? row.rata : null };
  });
  const hasRunning = drawCurrent;
  const hasFuture = data.some((row) => row.month > current);
  const stateOf = (month: string) => (month === current ? "berjalan" : month > current ? "belum" : "");
  const config: ChartConfig = {
    count: { label: barName, color: barColor },
    rataSelesai: { label: lineName, color: "var(--color-ink)" },
    rataBerjalan: { label: `${lineName} (periode belum selesai)`, color: "var(--color-ink)" },
  };
  return (
    <>
    <FitBox label={`Grafik batang ${barName.toLocaleLowerCase("id-ID")} per ${periodWord} dengan garis ${lineName.toLocaleLowerCase("id-ID")}`}>
      {(width) => {
        const narrow = width < 640;
        // Sumbu bulan satu baris: nama bulan tidak membungkus. Periode berjalan
        // ditandai titik penuh dan huruf tebal, periode belum terjadi titik kosong.
        // Arti tanda ditulis di legenda bawah grafik.
        const axis = monthAxisProps(narrow);
        return (
          <ChartContainer touchTooltip={false} config={config} className={narrow ? "h-60 touch-pan-y" : "h-56 touch-pan-y"}>
              <ComposedChart data={rows} margin={{ top: 18, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="short"
                  {...axis}
                  height={36}
                  tick={({ x, y, payload }: { x: number; y: number; payload: { value: string } }) => {
                    const row = data.find((item) => item.short === payload.value);
                    const state = row ? stateOf(row.month) : "";
                    return (
                      <g>
                        <text x={x} y={y + 10} textAnchor="middle" fontSize={narrow ? 11 : 12} fontWeight={state === "berjalan" ? 700 : undefined} fill={state === "berjalan" ? "var(--color-ink)" : "var(--color-muted)"}>
                          <title>{row ? `${row.label}${state ? ` (${periodWord} ${state === "berjalan" ? "berjalan, belum selesai" : "belum terjadi"})` : ""}` : payload.value}</title>
                          {payload.value}
                        </text>
                        {state ? <circle cx={x} cy={y + 20} r={2.5} fill={state === "berjalan" ? "var(--color-ink)" : "none"} stroke="var(--color-muted)" strokeWidth={1} aria-hidden="true" /> : null}
                      </g>
                    );
                  }}
                />
                <YAxis allowDecimals={false} width={narrow ? 40 : 44} tick={{ fontSize: 11 }} tickFormatter={(value: number) => value.toLocaleString("id-ID")} axisLine={false} tickLine={false} />
                <Bar dataKey="count" maxBarSize={40} className="cursor-pointer" onClick={(_,index)=>{if(data[index])onPick(data[index]);}} name={barName} fill="var(--color-count)" radius={[4, 4, 0, 0]} minPointSize={(value) => ((value ?? 0) > 0 ? 3 : 0)} isAnimationActive={false}>
                  {rows.map((row) => (
                    <Cell
                      key={row.month}
                      fill="var(--color-count)"
                      fillOpacity={row.month === current ? 0.45 : row.month > current ? 0.16 : 1}
                      stroke={row.month >= current ? "var(--color-count)" : undefined}
                      strokeDasharray={row.month >= current ? "3 2" : undefined}
                    />
                  ))}
                  <LabelList
                    dataKey="count"
                    position="top"
                    offset={4}
                    fontSize={11}
                    fill="var(--color-muted)"
                    formatter={(value: number) => (value > 0 ? value.toLocaleString("id-ID") : "")}
                  />
                </Bar>
                <Line dataKey="rataSelesai" name={lineName} stroke="var(--color-rataSelesai)" strokeWidth={2} dot={(p:{cx?:number;cy?:number;index?:number})=>{const row=data[p.index??-1];return row&&Number.isFinite(p.cx)&&Number.isFinite(p.cy)?<g key={p.index} className="cursor-pointer" onClick={()=>onPick(row)}><circle cx={p.cx} cy={p.cy} r={9} fill="transparent"/><circle cx={p.cx} cy={p.cy} r={2.5} fill="var(--color-ink)"/></g>:<g key={p.index}/>;}} connectNulls={false} isAnimationActive={false} />
                <Line dataKey="rataBerjalan" name={`${lineName} (belum selesai)`} stroke="var(--color-rataBerjalan)" strokeWidth={2} strokeDasharray="4 4" dot={(p:{cx?:number;cy?:number;index?:number})=>{const row=data[p.index??-1];return row&&Number.isFinite(p.cx)&&Number.isFinite(p.cy)?<g key={p.index} className="cursor-pointer" onClick={()=>onPick(row)}><circle cx={p.cx} cy={p.cy} r={9} fill="transparent"/><circle cx={p.cx} cy={p.cy} r={2.5} fill="var(--color-ink)"/></g>:<g key={p.index}/>;}} connectNulls={false} isAnimationActive={false} legendType="none" />
              </ComposedChart>
          </ChartContainer>
        );
      }}
    </FitBox>
    <LineLegend barName={barName} barColor={barColor} lineName={lineName} periodWord={periodWord} hasCurrent={currentRow != null} hasRunningLine={hasRunning} hasFuture={hasFuture} />
    {currentRow && currentRow.count === 0 ? (
      <p className="mt-1 text-[11px] leading-snug text-muted">
        {currentRow.label}: {periodWord} berjalan, belum ada data{lastDone ? `. Garis rata-rata bergerak berhenti di ${lastDone.label}` : ""}.
      </p>
    ) : null}
    <ChartDetailList items={data.map((row) => ({ key: row.month, label: `${row.label}${row.month === current ? ` (${periodWord} berjalan, belum selesai)` : row.month > current ? ` (${periodWord} belum terjadi)` : ""}: ${row.count.toLocaleString("id-ID")} ${barName.toLocaleLowerCase("id-ID")}`, onPick: () => onPick(row) }))} />
    </>
  );
}

/**
 * Legend below the chart, in words (no colour-only meaning): what the bar counts,
 * which bars are unfinished, and that the dashed average still moves — it is not
 * a projection or target. The divisor of the 3-period average is named here too.
 */
function LineLegend({ barName, barColor, lineName, periodWord, hasCurrent, hasRunningLine, hasFuture }: { barName: string; barColor: string; lineName: string; periodWord: string; hasCurrent: boolean; hasRunningLine: boolean; hasFuture: boolean }) {
  return (
    <ul className="grid w-full grid-cols-1 gap-x-4 gap-y-1 pb-1 pt-2 text-[11px] leading-4 text-muted sm:flex sm:flex-wrap sm:text-xs" aria-label="Keterangan grafik">
      <li className="inline-flex min-w-0 items-start gap-1.5">
        <span className="h-3 w-3 shrink-0 rounded-sm border border-ink/40" style={{ background: barColor }} aria-hidden="true" />
        <span className="break-words">Batang = {barName.toLocaleLowerCase("id-ID")} per {periodWord} (skala mulai 0)</span>
      </li>
      {hasCurrent ? (
        <li className="inline-flex min-w-0 items-start gap-1.5">
          <span className="h-3 w-3 shrink-0 rounded-sm border border-dashed border-ink/60 bg-steel/40" aria-hidden="true" />
          <span className="break-words">Batang pudar, nama tebal, titik penuh = {periodWord} berjalan, belum selesai</span>
        </li>
      ) : null}
      {hasFuture ? (
        <li className="inline-flex min-w-0 items-start gap-1.5">
          <span className="h-3 w-3 shrink-0 rounded-sm border border-dashed border-ink/40 bg-steel/15" aria-hidden="true" />
          <span className="break-words">Batang paling pudar, titik kosong = {periodWord} belum terjadi</span>
        </li>
      ) : null}
      <li className="inline-flex min-w-0 items-start gap-1.5">
        <span className="mt-1.5 h-0.5 w-4 shrink-0 bg-ink" aria-hidden="true" />
        <span className="break-words">Garis penuh = {lineName.toLocaleLowerCase("id-ID")} ({periodWord} ini + 2 sebelumnya) ÷ 3</span>
      </li>
      {hasRunningLine ? (
        <li className="inline-flex min-w-0 items-start gap-1.5">
          <span className="mt-1.5 w-4 shrink-0 border-t-2 border-dashed border-ink" aria-hidden="true" />
          <span className="break-words">Garis putus-putus = rata-rata bergerak termasuk {periodWord} berjalan, masih berubah</span>
        </li>
      ) : null}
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
  return <KpiCard label={label} value={value} unit={unit} hint={hint} icon={icon} tone={tone} className="h-full self-stretch" />;
}

function OperationalReport({ selectedSections }: { selectedSections: string[] }) {
  const {events:allEvents,components,units:allUnits,today,parts:allParts}=useSnapshot();
  const unitSection=new Map(allUnits.map(u=>[u.cn,sectionOf(u)]));
  const events=allEvents.filter(e=>matchesSections(unitSection.get(e.cn)??"Tanpa lokasi",selectedSections));
  const units=allUnits.filter(u=>matchesSections(sectionOf(u),selectedSections));
  const parts=allParts.filter(p=>matchesSections(sectionOf(p),selectedSections));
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
      const created=backlog.items.filter(b=>matchesSections(sectionOf(b),selectedSections)&&backlogMonth(b.createdAt)===month);
      const active=backlog.items.filter(b=>matchesSections(sectionOf(b),selectedSections)&&(b.workStatus==="open"||b.workStatus==="scheduled"));
      const X=await import("xlsx");const book=X.utils.book_new();
      function sheet(name:string,rows:(string|number|null)[][]){const sh=X.utils.aoa_to_sheet(rows);sh["!cols"]=rows[0].map(h=>({wch:Math.max(18,String(h).length+3)}));X.utils.book_append_sheet(book,sh,name);}
      sheet("RINGKASAN",[["SITE","PERIODE","UNIT MASTER (unit)","PERGANTIAN (kali)","UNIT DITANGANI (unit)","LIFETIME VALID (interval)","RATA-RATA SPO (%)","MEKANIK UNIK (orang)","KETERLIBATAN MEKANIK (kali)"],[site.toLocaleUpperCase("id-ID"),month,units.length,replacements.length,new Set(replacements.map(e=>e.cn)).size,lifetimes.length,avg,knownMechanics.length,involvement]]);
      sheet("PERGANTIAN",[["UNIT (unit)","TANGGAL","HM (HM)","PART","PROBLEM","MEKANIK"],...replacements.map(e=>[e.cn,e.tanggal,e.hm,e.komponen,e.problem,e.mechanicNameDisplay ?? e.mechanicName??""])]);
      sheet("MEKANIK",[["MEKANIK","KETERLIBATAN (kali)","UNIT (unit)","JENIS PART (jenis)"],...mechanics.map(g=>[g.name,g.count,g.units.size,g.parts.size])]);
      sheet("LIFETIME MEKANIK",[["MEKANIK","INTERVAL VALID (interval)","RATA-RATA LIFETIME (HM)","RATA-RATA SPO (%)","MENCAPAI SPO (interval)"],...individualRows.map(r=>[r.name,r.lifetime?.count??0,r.lifetime?r.lifetime.hm/r.lifetime.count:null,r.lifetime?r.lifetime.pct/r.lifetime.count:null,r.lifetime?.hit??0])]);
      sheet("LIFETIME",[["PART","UNIT (unit)","TANGGAL GANTI","LIFETIME (HM)","SPO MASTER (HM)","PENCAPAIAN (%)","MEKANIK PEMASANG SEBELUMNYA"],...lifetimes.map(r=>[r.part,r.cn,r.date,r.hm,r.spo,r.pct,r.installer])]);
      sheet("PLAN BULAN DEPAN",[["UNIT (unit)","PART","TANGGAL PLAN SAAT INI","STATUS"],...plans.map(p=>[p.cn,p.komponen,p.tglPlan,p.status])]);
      const backlogRows=(items:typeof backlog.items)=>[["UNIT (unit)","PART","SECTION","DIBUAT (WITA)","STATUS PEKERJAAN SAAT INI","STATUS PART SAAT INI","KEBUTUHAN (jumlah)","DITERIMA (jumlah)","SATUAN","TARGET","PIC"],...items.map(b=>[b.cn,b.component,b.section,new Date(b.createdAt).toLocaleDateString("sv-SE",{timeZone:"Asia/Makassar"}),b.workStatus,b.procurementStatus,b.qtyNeeded,b.qtyReceived,b.unitName,b.targetDate,b.pic])];
      sheet("BACKLOG BULAN LAPORAN",backlogRows(created));
      sheet("BACKLOG AKTIF TERKINI",backlogRows(active));
      X.writeFile(book,"laporan-"+site.toLocaleUpperCase("id-ID")+"-"+month+".xlsx");
    }catch{setError("Laporan gagal dibuat. Coba lagi.");}finally{setBusy(false);}
  }
  async function printReport(){
    const popup=window.open("","_blank");
    if(!popup){setError("Izinkan popup browser untuk mencetak laporan.");return;}
    setBusy(true);setError("");
    try{
      const backlog=await listBacklogs({data:{site}});
      const created=backlog.items.filter(b=>matchesSections(sectionOf(b),selectedSections)&&backlogMonth(b.createdAt)===month);
      const active=backlog.items.filter(b=>matchesSections(sectionOf(b),selectedSections)&&(b.workStatus==="open"||b.workStatus==="scheduled"));
      const esc=(v:unknown)=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
      const table=(headers:string[],rows:unknown[][])=>"<table><thead><tr>"+headers.map(h=>"<th>"+esc(h)+"</th>").join("")+"</tr></thead><tbody>"+rows.map(r=>"<tr>"+r.map(v=>"<td>"+esc(v)+"</td>").join("")+"</tr>").join("")+"</tbody></table>";
      const body="<h1>MEKTEK | Laporan Bulanan</h1><p>Site: "+esc(site)+" · Periode: "+esc(monthLabel(month))+"</p><h2>Ringkasan</h2>"+table(["Indikator","Nilai"],[["Unit master terkini (unit)",units.length],["Pergantian aktual (kali)",replacements.length],["Mekanik unik (orang)",knownMechanics.length],["Keterlibatan mekanik (kali)",involvement],["Interval valid (interval)",lifetimes.length],["Rata-rata SPO (%)",avg==null?"—":avg.toFixed(1)+"%"],["Backlog dibuat bulan ini (item)",created.length],["Backlog aktif terkini (item)",active.length]])+"<h2>Aktivitas mekanik</h2>"+table(["Nama","Keterlibatan (kali)","Unit ditangani (unit)","Jenis part (jenis)"],mechanics.map(g=>[g.name,g.count,g.units.size,g.parts.size]))+"<h2>Riwayat pergantian</h2>"+table(["Tanggal","Unit (unit)","Part","HM (HM)","Mekanik"],replacements.map(e=>[e.tanggal,e.cn,e.komponen,e.hm,e.mechanicNameDisplay ?? e.mechanicName]))+"<h2>Backlog dibuat pada periode laporan</h2>"+table(["Unit (unit)","Part","Status pekerjaan terkini","Kebutuhan (jumlah)","Diterima (jumlah)"],created.map(b=>[b.cn,b.component,b.workStatus,b.qtyNeeded,b.qtyReceived]))+"<h2>Plan bulan depan (estimasi terkini)</h2>"+table(["Unit (unit)","Part","Tanggal plan","Status"],plans.map(p=>[p.cn,p.komponen,p.tglPlan,p.status]))+"<p>Backlog dan plan menggunakan status terkini, bukan snapshot historis. SPO memakai standar master saat ini.</p>";
      popup.document.open();popup.document.write('<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan MEKTEK</title><style>@page{size:A4;margin:14mm}body{font:11px Arial;color:CanvasText}h1{font-size:20px}h2{font-size:14px;margin-top:20px}table{width:100%;border-collapse:collapse}td,th{border:1px solid silver;padding:5px;text-align:left;overflow-wrap:anywhere}th{background:whitesmoke}thead{display:table-header-group}tr{break-inside:avoid}</style></head><body>'+body+'</body></html>');popup.document.close();popup.focus();popup.print();
    }catch{popup.close();setError("Laporan gagal dibuat. Coba lagi.");}finally{setBusy(false);}
  }
  const activityRows=mechanics.filter(g=>g.name.toLowerCase().includes(query.trim().toLowerCase()));
  const lifetimeRows=individualRows.filter(r=>r.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="min-w-0 space-y-2.5">
    <Panel compact title="Mekanik & laporan" note="Aktivitas per site · periode bebas" icon={UsersRound}>
      <Toolbar className="[&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0 [&_button]:w-full" 
        filters={<Picker label="Bulan laporan" value={month} options={months.map(value=>({value,label:monthLabel(value)}))} onChange={setMonth}/>}
        actions={<>
          <Button type="button" variant="secondary" className="w-full min-w-0 justify-center px-2.5 text-[13px]" aria-label="Unduh Excel laporan bulanan" disabled={busy} onClick={download}><Download className="size-4 shrink-0"/> Unduh Excel</Button>
          <Button type="button" variant="secondary" className="w-full min-w-0 justify-center px-2.5 text-[13px]" aria-label="Cetak PDF laporan bulanan" disabled={busy} onClick={printReport}><Printer className="size-4 shrink-0"/> Cetak PDF</Button>
        </>}
      />
      {busy?<p role="status" className="mt-2 text-xs text-muted">Menyiapkan laporan…</p>:null}
      {error?<div role="alert" className="mt-2 rounded-lg bg-danger-bg p-2 text-xs text-danger">{error}</div>:null}
    </Panel>
    <div className="grid min-w-0 grid-cols-2 items-stretch gap-2 md:grid-cols-4 [&>*]:h-full">
      <KpiCard label="Mekanik tercatat" value={knownMechanics.length} unit="orang" hint="Tercatat" icon={UsersRound}/>
      <KpiCard label="Pergantian part" value={replacements.length} unit="kali" hint={monthLabel(month)} icon={Activity}/>
      <KpiCard label="Unit ditangani" value={new Set(replacements.map(e=>e.cn)).size} unit="unit" hint="Dalam bulan laporan" icon={Truck}/>
      <KpiCard label="Rata-rata umur part saat diganti" value={avg==null?"-":avg.toFixed(1)} unit="%" hint={lifetimes.length+" umur ganti valid · persen target"} icon={BarChart3} compact/>
    </div>
    <div className="rounded-2xl border border-line bg-card p-2">
      <Toolbar search={<label className="relative block min-w-0"><span className="sr-only">Cari mekanik</span><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true"/><Input className="pl-9" aria-label="Cari mekanik" placeholder="Cari mekanik" value={query} onChange={e=>setQuery(e.target.value)}/></label>} />
    </div>
    <div className={`grid min-w-0 gap-2 lg:grid-cols-2 ${activityRows.length||lifetimeRows.length?"items-stretch [&>*]:h-full":"items-start"}`}>
      <Panel compact title="Aktivitas mekanik" note={involvement+" kali ikut mengerjakan · "+activityRows.length+" mekanik"} icon={UsersRound}>
        <div className="grid max-h-60 min-w-0 flex-1 content-start items-stretch gap-1.5 overflow-y-auto overflow-x-hidden pr-0.5 sm:grid-cols-2 sm:[&>*:only-child]:col-span-2 lg:grid-cols-1 lg:[&>*:only-child]:col-span-1">
          {activityRows.map(g=><ListRow key={g.name} title={g.name}
            meta={<span className="grid min-w-0 grid-cols-3 gap-2 pt-1 text-xs"><span className="min-w-0"><span className="block break-words text-muted">Pergantian</span><strong className="tabular-nums text-ink">{g.count} kali</strong></span><span className="min-w-0"><span className="block break-words text-muted">Unit</span><strong className="tabular-nums text-ink">{g.units.size} unit</strong></span><span className="min-w-0"><span className="block break-words text-muted">Jenis part</span><strong className="tabular-nums text-ink">{g.parts.size} jenis</strong></span></span>}
            value={g.count} valueLabel="kali"
            onOpen={!g.missing ? ()=>setSelectedMechanic(identity(g.name)) : undefined} openLabel={"Lihat detail "+g.name}
          />)}
          {!activityRows.length?<EmptyState compact message="Tidak ada aktivitas yang cocok."/>:null}
        </div>
      </Panel>
      <Panel compact title="Umur part per mekanik pemasang" note="Part yang selesai dipakai pada bulan laporan" icon={BarChart3}>
        <div className="grid max-h-60 min-w-0 flex-1 content-start items-stretch gap-1.5 overflow-y-auto overflow-x-hidden pr-0.5 sm:grid-cols-2 sm:[&>*:only-child]:col-span-2 lg:grid-cols-1 lg:[&>*:only-child]:col-span-1">
          {lifetimeRows.map(r=><ListRow key={r.key} title={r.name}
            meta={<span className="grid min-w-0 grid-cols-3 gap-2 pt-1 text-xs"><span className="min-w-0"><span className="block break-words text-muted">Interval valid</span><strong className="tabular-nums text-ink">{r.lifetime?.count??0} interval</strong></span><span className="min-w-0"><span className="block break-words text-muted">Rata-rata</span><strong className="break-words tabular-nums text-ink">{r.lifetime?(r.lifetime.hm/r.lifetime.count).toFixed(0)+" HM":"—"}</strong></span><span className="min-w-0"><span className="block break-words text-muted">SPO</span><strong className={"tabular-nums "+(!r.lifetime?"text-muted":r.lifetime.pct/r.lifetime.count<50?"text-danger":r.lifetime.pct/r.lifetime.count<100?"text-amber":"text-ok")}>{r.lifetime?(r.lifetime.pct/r.lifetime.count).toFixed(1)+"%":"—"}</strong></span></span>}
            value={r.lifetime ? <span className={r.lifetime.pct/r.lifetime.count<50?"text-danger":r.lifetime.pct/r.lifetime.count<100?"text-amber":"text-ok"}>{(r.lifetime.pct/r.lifetime.count).toFixed(1)}</span> : "—"} valueLabel="% SPO"
            onOpen={()=>setSelectedMechanic(r.key)} openLabel={"Lihat detail "+r.name}
          />)}
          {!lifetimeRows.length?<EmptyState compact message="Tidak ada data umur part."/>:null}
        </div>
      </Panel>
    </div>
    <Modal open={selectedMechanic!==null} size="lg" title={individualNames.get(selectedMechanic??"")??"Detail mekanik"} description={"Periode "+monthLabel(month)} onClose={()=>setSelectedMechanic(null)}>
      <div className="grid min-w-0 items-stretch gap-2 sm:grid-cols-2 [&>*]:h-full">
        <Panel compact title="Aktivitas" note={selectedJobs.length+" kali pergantian"}><div className="max-h-64 min-w-0 divide-y divide-line overflow-y-auto overflow-x-hidden">{selectedJobs.map(e=><div key={e.id} className="min-w-0 space-y-1 py-2 text-xs"><strong className="block line-clamp-2 break-words text-sm" title={`${e.cn} · ${e.komponen}`}>{e.cn} · {e.komponen}</strong><p className="break-words tabular-nums text-muted">{e.tanggal} · {e.hm??"—"} HM</p><p className="break-words" title={e.mechanicNameDisplay ?? e.mechanicName ?? undefined}>{e.mechanicNameDisplay ?? e.mechanicName}</p></div>)}{!selectedJobs.length?<EmptyState compact message="Belum ada aktivitas."/>:null}</div></Panel>
        <Panel compact title="Umur pakai part" note={selectedLifetime.length+" umur ganti valid"}><div className="max-h-64 min-w-0 divide-y divide-line overflow-y-auto overflow-x-hidden">{selectedLifetime.map((r,i)=><div key={i} className="min-w-0 space-y-1 py-2 text-xs"><strong className="block line-clamp-2 break-words text-sm" title={`${r.cn} · ${r.part}`}>{r.cn} · {r.part}</strong><p className="break-words tabular-nums text-muted">{r.date} · {r.hm} HM</p><Badge tone={r.pct>=100?"ok":r.pct<50?"danger":"warning"} title={`${r.pct.toFixed(1)}% SPO`}><span className="truncate">{r.pct.toFixed(1)}% SPO</span></Badge><p className="line-clamp-2 break-words" title={`Tim: ${r.installer}`}>Tim: {r.installer}</p></div>)}{!selectedLifetime.length?<EmptyState compact message="Belum ada umur ganti valid."/>:null}</div></Panel>
      </div>
    </Modal>
    <p className="text-xs leading-relaxed text-muted" title="Satu ganti bisa melibatkan beberapa mekanik; total aktual tidak digandakan. SPO dari umur ganti valid memakai master kini, bukan penilaian mekanik. Plan = estimasi terkini.">Satu kali ganti bisa dikerjakan beberapa mekanik, tapi dihitung 1 kali. Persen target dari {lifetimes.length} kali ganti memakai target umur part yang berlaku sekarang.</p>
  </section>;
}
