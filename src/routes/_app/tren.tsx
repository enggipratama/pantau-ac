import { TrendingUp as PageIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useSnapshot } from "@/lib/role";
import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Line, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { WrapTick } from "@/components/excel-charts";
import { wrapAxis } from "@/lib/wrap-label";
import { FitBox } from "@/components/fit-chart";
import { PeriodPicker, type PeriodSpan } from "@/components/period-picker";
import { Modal, Picker } from "@/components/ui";
import { btnSecondary } from "@/lib/button-style";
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-steel"><PageIcon className="h-4 w-4" aria-hidden="true" /> Analytics / Riwayat</p>
        <h1 className="text-2xl font-semibold">Berapa kali diganti?</h1>
          <p className="mt-1 max-w-xl text-sm text-pretty text-muted">{trendSentence(stats, "penggantian", span === "semua" ? "tahun" : "bulan")}</p>
        </div>
        <div className="flex w-full flex-col gap-2">
          <PeriodPicker years={years} year={year} span={span} monthNum={monthNum} onYear={setYear} onSpan={setSpan} onMonth={setMonthNum} />
          <Picker
            label="Komponen"
            value={komponen}
            placeholder="Semua komponen"
            options={[{ value: "", label: "Semua komponen" }, ...components.map((item) => ({ value: item.nama, label: item.nama }))]}
            onChange={setKomponen}
          />
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Dalam grafik" value={stats.total.toLocaleString("id-ID")} hint={komponen || "Semua komponen"} />
        <Stat label={span === "semua" ? "Rata-rata / tahun" : "Rata-rata / bulan"} value={formatAvg(stats.avg)} hint={`${stats.months} ${span === "semua" ? "tahun" : "bulan"}`} />
        <Stat label={span === "semua" ? "Tahun tersibuk" : "Bulan tersibuk"} value={stats.peak ? String(stats.peak.count) : "-"} hint={stats.peak?.label ?? "Belum ada data"} />
        <Stat
          label={span === "semua" ? "3 tahun terakhir" : "3 bulan terakhir"}
          value={stats.last3.toLocaleString("id-ID")}
          hint={stats.months >= 6 ? `Sebelumnya ${stats.prev3}` : "Belum cukup untuk dibanding"}
        />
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
                  {row.count} · {percent(row.count, total)}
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

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-medium tabular-nums">{value}</p>
      <p className="mt-1 truncate text-xs text-muted">{hint}</p>
    </div>
  );
}
