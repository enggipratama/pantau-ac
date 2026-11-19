import { Activity, CalendarRange, Layers3, RotateCcw, SlidersHorizontal, TrendingUp as PageIcon, BarChart3 } from "lucide-react";
import { useMemo, useState } from "react";
import { useSnapshot } from "@/lib/role";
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
import { monthLabel } from "@/lib/engine";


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
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-steel">
            <PageIcon className="h-3.5 w-3.5" aria-hidden="true" /> Analisis komponen
          </div>
          <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">Tren penggantian</h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted sm:text-sm">
            {trendSentence(stats, "penggantian", span === "semua" ? "tahun" : "bulan")}
          </p>
        </div>
        <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs text-muted">
          <span className="font-semibold tabular-nums text-ink">{stats.total.toLocaleString("id-ID")}</span> penggantian · {span === "semua" ? "Semua tahun" : span === "bulan" ? monthLabel(picked) : year}
        </div>
      </header>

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
              {komponen ? ` · Komponen: ${komponen}` : ""}
            </p>
          ) : null}
        </div>
      </section>

      <Modal open={filtersOpen} size="md" title="Filter lanjutan" description="Sesuaikan grafik dan ringkasan tren." onClose={() => setFiltersOpen(false)}>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); applyFilters(); }}>
          <Picker label="Komponen" value={draftComponent} placeholder="Semua komponen"
            options={[{ value: "", label: "Semua komponen" }, ...components.map((item) => ({ value: item.nama, label: item.nama }))]}
            onChange={setDraftComponent} />
          {span === "bulan" ? (
            <Picker label="Bulan" value={String(draftMonth)} placeholder="Pilih bulan"
              options={["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"].map((label, index) => ({ value: String(index + 1), label }))}
              onChange={(value) => setDraftMonth(Number(value))} />
          ) : null}
          <div className="flex gap-2 border-t border-line pt-3">
            <button type="button" className={`${btnSecondary} min-w-0 flex-1 px-3 text-sm`} onClick={() => { setDraftComponent(""); setDraftMonth(Number(today.slice(5,7)) || 1); }}>Reset</button>
            <button type="submit" className={`${btnPrimary} min-w-0 flex-[2] px-3 text-sm`}>Terapkan filter</button>
          </div>
        </form>
      </Modal>

      <section aria-label="Ringkasan tren komponen" className="grid min-w-0 grid-cols-2 gap-2.5 xl:grid-cols-4">
        <Stat label="Total penggantian" value={stats.total.toLocaleString("id-ID")} hint={komponen || "Semua komponen"} icon={Layers3} iconClass="bg-[#e7f0fa] text-[#165d8a]" unit="penggantian" />
        <Stat label={span === "semua" ? "Rata-rata / tahun" : "Rata-rata / bulan"} value={formatAvg(stats.avg)} hint={`${stats.months} ${span === "semua" ? "tahun" : "bulan"}`} icon={Activity} iconClass="bg-ok-bg text-ok" unit={span === "semua" ? "penggantian/tahun" : "penggantian/bulan"} />
        <Stat label={span === "semua" ? "Tahun tersibuk" : "Bulan tersibuk"} value={stats.peak ? String(stats.peak.count) : "-"} hint={stats.peak?.label ?? "Belum ada data"} icon={BarChart3} iconClass="bg-amber-bg text-amber" unit="penggantian" />
        <Stat label={span === "semua" ? "3 tahun terakhir" : "3 bulan terakhir"} value={stats.last3.toLocaleString("id-ID")} hint={stats.months >= 6 ? `Sebelumnya ${stats.prev3}` : "Belum cukup untuk dibanding"} icon={CalendarRange} iconClass="bg-[#eae8f7] text-[#6252a0]" unit="penggantian" />
      </section>

      <Panel
        title={span === "bulan" ? `Komponen apa yang diganti ${monthLabel(picked)}?` : span === "semua" ? "Tahun mana penggantian paling banyak?" : komponen ? `Kapan ${komponen} diganti?` : `Kapan penggantian menumpuk di ${year}?`}
        note={span === "bulan" ? "Jumlah ganti pada bulan yang dipilih." : span === "semua" ? "Satu batang per tahun. Garis adalah rata-rata 3 tahun." : "Batang adalah jumlah ganti. Garis adalah rata-rata 3 bulan."}
      >
        {span === "bulan" ? (
          monthBars.length === 0 ? (
            <p className="text-sm text-muted">Belum ada penggantian pada bulan ini. Catat ganti komponen di Catat.</p>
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
          <p className="text-sm text-muted">Belum ada penggantian untuk filter ini. Coba tahun lain, atau catat ganti komponen.</p>
        ) : (
          <YearChart data={points} barName="Ganti" barColor="var(--color-steel)" lineName={span === "semua" ? "Rata-rata 3 tahun" : "Rata-rata 3 bulan"} current={span === "semua" ? today.slice(0, 4) : today.slice(0, 7)} />
        )}
      </Panel>

      <CardGrid>
        <Panel
          title="Komponen mana yang paling sering diganti?"
          note={top ? `${top.name} ${percent(top.count, shareTotal)} dari seluruh penggantian.` : "Belum ada data."}
        >
          {ranking.length === 0 ? (
            <p className="text-sm text-muted">Belum ada penggantian.</p>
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
              <Modal open={allOpen} title="Komponen paling sering diganti" description={`${ranking.length} komponen, ${shareTotal.toLocaleString("id-ID")} penggantian. Ketuk untuk menyaring.`} onClose={() => setAllOpen(false)}>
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
            <p className="text-sm text-muted">Belum ada catatan HM pada periode ini.</p>
          ) : (
            <YearChart data={hmShown} barName="Catatan HM" barColor="var(--color-prepare)" lineName={span === "semua" ? "Rata-rata 3 tahun" : "Rata-rata 3 bulan"} current={span === "semua" ? today.slice(0, 4) : today.slice(0, 7)} />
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
              className={`min-h-11 w-full rounded-md px-1 py-1.5 text-left ${active ? "bg-soft" : "hover:bg-soft"}`}
            >
              <span className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate">{row.name}</span>
                <span className="shrink-0 font-mono text-xs text-muted">
                  {row.count.toLocaleString("id-ID")} kali diganti · {percent(row.count, total)}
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
        return (
          <ChartContainer config={config} className={narrow ? "h-72" : "h-80"}>
              <ComposedChart data={rows} margin={{ top: 18, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="short" interval={0} tick={{ fontSize: narrow ? 11 : 12 }} tickFormatter={narrow ? shortTick : undefined} height={24} axisLine={false} tickLine={false} />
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

/** Phones: month initials (J F M …) flat at 11px instead of tilted 10px labels; years stay whole. */
function shortTick(value: string) {
  return /^\d{4}$/.test(value) ? value : value.slice(0, 1);
}

function formatAvg(value: number): string {
  if (!value) return "0";
  return Number.isInteger(value) ? String(value) : value.toLocaleString("id-ID", { maximumFractionDigits: 1 });
}

function Stat({ label, value, hint, unit, icon: Icon, iconClass }: { label: string; value: string; hint: string; unit: string; icon: typeof Layers3; iconClass: string }) {
  return (
    <div className="flex min-h-[6.5rem] min-w-0 items-center gap-2.5 overflow-hidden rounded-2xl border border-line bg-card p-3 shadow-sm sm:min-h-[7.25rem] sm:gap-3 sm:p-4">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold leading-tight text-muted sm:text-xs">{label}</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5"><strong className="text-xl font-bold leading-none tabular-nums text-ink sm:text-2xl">{value}</strong>{value !== "-" ? <span className="text-[11px] font-medium leading-tight text-muted">{unit}</span> : null}</p>
        <p className="mt-1 truncate text-[10px] text-muted sm:text-xs" title={hint}>{hint}</p>
      </div>
    </div>
  );
}
