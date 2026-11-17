import { useMemo, useState } from "react";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { WrapTick } from "@/components/excel-charts";
import { wrapAxis } from "@/lib/wrap-label";
import { FitBox } from "@/components/fit-chart";
import { PeriodPicker, type PeriodSpan } from "@/components/period-picker";
import { Modal, Picker } from "@/components/ui";
import { btnSecondary } from "@/lib/button-style";
import { CardGrid, ChartTip, Panel } from "@/components/viz";
import { percent, trendSentence, trendStats, withAverage, yearCounts, allYearCounts } from "@/lib/insights";
import { monthLabel } from "@/lib/engine";

const appRoute = getRouteApi("/_app");

export const Route = createFileRoute("/_app/tren")({
  component: TrenPage,
});

function TrenPage() {
  const { events, components, today } = appRoute.useLoaderData();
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
                <div style={{ height: Math.max(180, monthBars.length * 22 + axisOf(width).lines * 13 + 24) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart layout="vertical" data={monthBars} margin={{ top: 4, right: 28, left: 4, bottom: 0 }}>
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "var(--color-muted)" }} axisLine={false} tickLine={false} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={axisOf(width).axis}
                        tick={<WrapTick maxChars={axisOf(width).maxChars} mono={false} />}
                        interval={0}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<ChartTip />} cursor={{ fill: "var(--color-soft)" }} />
                      <Bar dataKey="count" name="Ganti" fill="var(--color-steel)" radius={[0, 4, 4, 0]} minPointSize={2} isAnimationActive={false}>
                        <LabelList dataKey="count" position="right" offset={4} fontSize={10} fill="var(--color-muted)" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </FitBox>
          )
        ) : points.every((point) => point.count === 0) ? (
          <p className="text-sm text-muted">Belum ada penggantian untuk filter ini. Coba tahun lain, atau catat ganti komponen.</p>
        ) : (
          <YearChart data={points} barName="Ganti" barColor="var(--color-steel)" lineName={span === "semua" ? "Rata-rata 3 tahun" : "Rata-rata 3 bulan"} />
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
            <YearChart data={hmShown} barName="Catatan HM" barColor="var(--color-prepare)" lineName={span === "semua" ? "Rata-rata 3 tahun" : "Rata-rata 3 bulan"} />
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
}: {
  data: { short: string; count: number; rata: number }[];
  barName: string;
  barColor: string;
  lineName: string;
}) {
  return (
    <FitBox>
      {(width) => {
        const narrow = width < 640;
        return (
          <div className={narrow ? "h-64" : "h-72"}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 18, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--color-line)" />
                <XAxis
                  dataKey="short"
                  interval={0}
                  tick={{ fontSize: narrow ? 10 : 12, fill: "var(--color-muted)" }}
                  angle={narrow ? -40 : 0}
                  textAnchor={narrow ? "end" : "middle"}
                  height={narrow ? 46 : 24}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis allowDecimals={false} width={narrow ? 40 : 44} tick={{ fontSize: 11, fill: "var(--color-muted)" }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTip />} cursor={{ fill: "var(--color-soft)" }} />
                <Bar dataKey="count" name={barName} fill={barColor} radius={[4, 4, 0, 0]} minPointSize={(value) => ((value ?? 0) > 0 ? 3 : 0)} isAnimationActive={false}>
                  <LabelList
                    dataKey="count"
                    position="top"
                    offset={4}
                    fontSize={10}
                    fill="var(--color-muted)"
                    formatter={(value: number) => (value > 0 ? value.toLocaleString("id-ID") : "")}
                  />
                </Bar>
                <Line dataKey="rata" name={lineName} stroke="var(--color-ink)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        );
      }}
    </FitBox>
  );
}

function formatAvg(value: number): string {
  if (!value) return "0";
  return Number.isInteger(value) ? String(value) : value.toLocaleString("id-ID", { maximumFractionDigits: 1 });
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-mono text-2xl font-medium tabular-nums">{value}</p>
      <p className="mt-1 truncate text-xs text-muted">{hint}</p>
    </div>
  );
}
