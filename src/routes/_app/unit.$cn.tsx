import { FitBox } from "@/components/fit-chart";
import { adaptiveLabels } from "@/lib/adaptive-chart-labels";
import { PageControls } from "@/components/ui/page-controls";
import { RowAction } from "@/components/row-action";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { buttonClass } from "@/lib/button-style";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { BentoGrid } from "@/components/ui/bento-grid";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, CalendarDays, Clock3, Gauge, Layers3, Wrench, TrendingUp } from "lucide-react";
import { useSnapshot } from "@/lib/role";
import { CartesianGrid, LabelList, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { eventDetailRows, type ChartDetail } from "@/lib/chart-detail";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui";
import type { EventRec } from "@/lib/engine";
import { Panel } from "@/components/viz";
import { ChartDetailList } from "@/components/excel-charts";
import { PartCard } from "@/components/part-card";
import { Alert } from "@/components/alert";
import { AVG_CHECK_TOLERANCE, avgCheck, STALE_HM_DAYS } from "@/lib/part-display";
import { formatAvg, formatDate, formatHm } from "@/lib/format";
import { daysFrom } from "@/lib/insights";


export const Route = createFileRoute("/_app/unit/$cn")({
  component: UnitPage,
});

function UnitPage() {
  const { cn } = Route.useParams();
  const [chartDetail,setChartDetail]=useState<ChartDetail|null>(null);
  const data = useSnapshot();
  const unit = data.units.find((item) => item.cn === cn);
  const parts = data.parts.filter((part) => part.cn === cn);
  const aktif = parts.filter((part) => part.aktif);
  const events = data.events
    .filter((event) => event.cn === cn)
    .slice()
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.id - b.id);
  const newest = [...events].reverse();
  const measured = data.measured.find((item) => item.cn === cn)?.avg ?? null;
  const category = data.categories.find((item) => item.nama === unit?.kategori);
  // One point per date (chart only): the highest HM that day, all of that day's HM notes listed in the drilldown.
  const points: { date:string; label: string; hm: number; jenis: string }[] = [];
  let lastDate = "";
  for (const event of events) {
    if (event.hm == null) continue;
    const jenis = event.jenis === "UPDATE HM" ? "Catatan HM" : event.komponen || "Ganti";
    const prev = points[points.length - 1];
    if (prev && lastDate === event.tanggal) {
      prev.hm = Math.max(prev.hm, event.hm);
      if (!prev.jenis.split(", ").includes(jenis)) prev.jenis = `${prev.jenis}, ${jenis}`;
    } else {
      points.push({ date:event.tanggal, label: formatDate(event.tanggal), hm: event.hm, jenis });
      lastDate = event.tanggal;
    }
  }
  // Same-date tie: the highest HM counts as the latest (Excel HM_TERAKHIR).
  const dated = events
    .filter((event) => event.hm != null)
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || (a.hm as number) - (b.hm as number) || a.id - b.id);
  const first = dated[0];
  const last = dated[dated.length - 1];
  const span = first && last && first !== last ? daysFrom(first.tanggal, last.tanggal) : 0;
  const rise = first && last && first.hm != null && last.hm != null ? last.hm - first.hm : 0;

  if (!unit) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-ink">Unit tidak ditemukan</h1>
        <p className="mt-1 text-sm text-muted">Kode unit ini belum ada di data master site aktif.</p>
        <Link to="/master" className={buttonClass("secondary", { size: "sm", className: "mt-3" })}>
          Tambah di master
        </Link>
      </div>
    );
  }

  const attention = aktif.filter((part) => part.status === "OVERDUE" || part.status === "URGENT PREPARE").length;
  const overdue = aktif.filter((part) => part.status === "OVERDUE" && part.tglPlan);
  const soon = aktif.filter((part) => part.status === "URGENT PREPARE" && part.tglPlan);
  const maxLate = Math.max(1, ...overdue.map((part) => -daysFrom(data.today, part.tglPlan as string)));
  const avgUsed = unit.avgOverride ?? category?.avgHmHari ?? null;
  const check = avgCheck(data.events, cn, avgUsed);
  const sinceLast = last ? Math.max(0, daysFrom(last.tanggal, data.today)) : 0;
  const stale = Boolean(last && sinceLast > STALE_HM_DAYS && avgUsed);
  const hmNow = last?.hm == null ? null : stale ? Math.round(last.hm + (avgUsed as number) * sinceLast) : last.hm;
  const nearest = Math.min(...soon.map((part) => daysFrom(data.today, part.tglPlan as string)));

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <PageHeader icon={Gauge} eyebrow="Detail unit" title={unit.cn} titleClassName="break-all font-mono"
        description={<>
          <p>{[unit.model, unit.eqType, unit.section || unit.site].filter(Boolean).join(" · ") || "Data unit belum lengkap"}</p>
          <p className="mt-1 text-xs">
            {aktif.length === 0
              ? "Belum ada part yang tercatat pada unit ini."
              : attention > 0
                ? `${attention} dari ${aktif.length} part terpasang perlu diperiksa.`
                : `${aktif.length} part terpasang. Tidak ada jadwal ganti mendesak dalam 30 hari.`}
          </p>
        </>}
        actions={<>
          <Link to="/backlog" search={{unit:cn,part:undefined,create:undefined}} className={buttonClass("secondary", { size: "sm" })}>Backlog Unit</Link>
          <Link to="/monitoring" className={buttonClass("secondary", { size: "sm" })}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Daftar Part</Link>
        </>} />
      {overdue.length > 0 ? (
        <Alert tone="danger" live="off" title={`${overdue.length} part melewati jadwal ganti`}>
          {overdue.map((part) => part.komponen).join(", ")}. Paling lama lewat {maxLate.toLocaleString("id-ID")} hari.
        </Alert>
      ) : null}
      {soon.length > 0 ? (
        <Alert tone="caution" live="off" title={`${soon.length} part perlu diganti dalam 30 hari`}>
          {soon.map((part) => part.komponen).join(", ")}. Paling dekat {nearest <= 0 ? "hari ini" : `${nearest.toLocaleString("id-ID")} hari lagi`}.
        </Alert>
      ) : null}
      <BentoGrid role="group" aria-label="Ringkasan unit" className="grid-cols-2 gap-2.5 lg:grid-cols-4 xl:gap-3">
        <Info icon={Gauge} tone="steel" label="HM terakhir" value={last ? `${formatHm(last.hm)} HM` : "-"} hint="Angka HM tercatat" />
        <Info icon={CalendarDays} tone="ok" label="Tanggal dicatat" value={formatDate(last?.tanggal)} hint="Pencatatan terbaru" />
        <Info icon={TrendingUp} tone="prepare" label="HM/hari jadwal" value={`${formatAvg(avgUsed)} HM/hari`} hint={unit.avgOverride != null ? "Khusus unit" : "Rata-rata kategori"} />
        <Info icon={Layers3} tone="neutral" label="HM/hari catatan" value={measured == null ? "-" : `${formatAvg(measured)} HM/hari`} hint={measured == null ? "Data belum cukup" : "Dari riwayat"} />
      </BentoGrid>
      {last?.hm != null ? (
        <section className="min-w-0 rounded-2xl border border-line bg-card p-3 sm:p-4" aria-labelledby="hm-now">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="hm-now" className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><Clock3 className="h-4 w-4 text-steel" aria-hidden="true" />
              HM unit hari ini
            </h2>
            {check?.suspect ? <Badge tone="warning">Rata-rata HM/hari unit ini perlu dicek</Badge> : null}
          </div>
          <p className="mt-2 text-2xl font-bold text-ink">
            <span className="tabular-nums">{formatHm(hmNow)}</span>{" "}
            <Badge tone={stale ? "neutral" : "ok"} className="align-middle">{stale ? "estimasi" : "aktual"}</Badge>
          </p>
          <p className="mt-1 text-sm text-pretty text-muted">
            {stale ? (
              <>
                = HM terakhir <span className="tabular-nums">{formatHm(last.hm)}</span> ({formatDate(last.tanggal)}) + {formatAvg(avgUsed)} HM/hari × {sinceLast.toLocaleString("id-ID")} hari.
                Catatan HM lebih dari {STALE_HM_DAYS} hari dihitung estimasi.
              </>
            ) : (
              <>
                Dicatat {formatDate(last.tanggal)}
                {sinceLast > 0 ? `, ${sinceLast.toLocaleString("id-ID")} hari lalu` : ", hari ini"}. Catatan HM sampai {STALE_HM_DAYS} hari dipakai apa adanya.
              </>
            )}
          </p>
          {check ? (
            <p className="mt-2 text-xs text-pretty text-muted">
              Uji rata-rata: {formatDate(check.fromDate)} ke {formatDate(check.toDate)} ({check.days.toLocaleString("id-ID")} hari) angka HM naik{" "}
              <span className="tabular-nums">{formatHm(check.actual)}</span> HM ({formatAvg(check.measuredRate)} HM/hari), perkiraan <span className="tabular-nums">{formatHm(check.predicted)}</span> HM.
              Selisih {Math.round(check.diffPct * 100).toLocaleString("id-ID")}%{check.suspect ? `, lebih dari ${Math.round(AVG_CHECK_TOLERANCE * 100)}%.` : "."}
            </p>
          ) : null}
          <p className="mt-2 text-xs text-pretty text-muted">Hanya tampilan. Status dan jadwal ganti tetap dihitung seperti Excel.</p>
        </section>
      ) : null}
      <p className="text-xs text-pretty text-muted">
        Jadwal ganti memakai{" "}
        {unit.avgOverride != null
          ? "angka HM per hari khusus unit ini"
          : unit.kategori
            ? `rata-rata kategori ${unit.kategori}`
            : "belum ada angka HM per hari. Isi kategori atau angka khusus di Data master"}.
        {measured != null && category ? ` Dari catatan unit ini ${formatAvg(measured)} HM per hari, kategori ${formatAvg(category.avgHmHari)}.` : ""}
      </p>

      <Panel
        title="Perjalanan angka HM"
        note={
          points.length < 2
            ? "Perlu minimal dua catatan angka HM supaya grafiknya muncul."
            : `HM naik ${formatHm(rise)} dalam ${span.toLocaleString("id-ID")} hari, dari ${formatDate(first?.tanggal)} ke ${formatDate(last?.tanggal)}.`
        }
      >
        {points.length < 2 ? (
          <p className="text-sm text-muted">Catat angka HM lagi dari halaman Catat.</p>
        ) : (
          <>
          <FitBox>{width => {
            const selected = adaptiveLabels(points.map(p => p.hm), width - 156, formatHm);
            const labeled = points.map((p,i) => ({...p, hmLabel: selected.has(i) ? formatHm(p.hm) : ""}));
            return <ChartContainer touchTooltip={false} config={{ hm: { label: "HM", color: "var(--color-steel)" } }} className="h-64 sm:h-72">
              <LineChart data={labeled} margin={{ top: 24, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={28} padding={{ left: 40, right: 40 }} tickMargin={8} />
                <YAxis
                  width={56}
                  tick={{ fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  domain={[(min: number) => Math.max(0, Math.floor((min * 0.98) / 100) * 100), (max: number) => Math.ceil((max * 1.02) / 100) * 100]}
                  allowDataOverflow={false}
                  tickFormatter={(value: number) => formatHm(value)}
                />
                <Line dataKey="hm" name="HM" stroke="var(--color-hm)" strokeWidth={2} dot={(p:{cx?:number;cy?:number;index?:number})=>{const row=labeled[p.index??-1];return row&&Number.isFinite(p.cx)&&Number.isFinite(p.cy)?<g key={p.index} className="cursor-pointer" onClick={()=>setChartDetail({title:"Catatan HM · "+row.label,description:cn,rows:eventDetailRows(events.filter(e=>e.tanggal===row.date&&e.hm!=null)),unit:"Catatan",grouped:false,metric:{label:"HM tertinggi",value:formatHm(row.hm)+" HM"}})}><circle cx={p.cx} cy={p.cy} r={10} fill="transparent"/><circle cx={p.cx} cy={p.cy} r={points.length<=16?3:2} fill="var(--color-hm)"/></g>:<g key={p.index}/>;}} isAnimationActive={false}><LabelList dataKey="hmLabel" position="top" offset={7} fontSize={11} fill="var(--color-ink)" /></Line>
              </LineChart>
          </ChartContainer>;
          }}</FitBox>
          <ChartDetailList items={points.map((row) => ({ key: row.date, label: `${row.label} — ${formatHm(row.hm)} HM · ${row.jenis}`, onPick: () => setChartDetail({title:"Catatan HM · "+row.label,description:cn,rows:eventDetailRows(events.filter(e=>e.tanggal===row.date&&e.hm!=null)),unit:"Catatan",grouped:false,metric:{label:"HM tertinggi",value:formatHm(row.hm)+" HM"}}) }))} />
          </>
        )}
      </Panel>

      <ChartDetailPopup detail={chartDetail} onClose={()=>setChartDetail(null)}/>
      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><Wrench className="h-4 w-4 text-steel" aria-hidden="true" /> Part terpasang</h2>
          <span className="text-xs text-muted">{aktif.length.toLocaleString("id-ID")} part</span>
        </div>
        {aktif.length === 0 ? (
          <EmptyState message="Belum ada riwayat ganti part untuk unit ini." />
        ) : (
          <div className={`grid min-w-0 items-stretch gap-2.5 sm:gap-3 ${aktif.length > 1 ? "grid-cols-2" : "grid-cols-1"} xl:grid-cols-2`}>
            {aktif.map((part) => <PartCard key={part.id} part={part} today={data.today} showUnit={false} compact denseMobile />)}
          </div>
        )}
      </section>
      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><Clock3 className="h-4 w-4 text-steel" aria-hidden="true" /> Riwayat unit</h2>
          <span className="text-xs text-muted">{newest.length.toLocaleString("id-ID")} catatan</span>
        </div>
        <History key={unit.cn} events={newest} />
      </section>
    </div>
  );
}

function History({ events }: { events: EventRec[] }) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [selected, setSelected] = useState<EventRec | null>(null);
  const pageCount = Math.max(1, Math.ceil(events.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = events.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, events.length);
  const visible = events.slice(start ? start - 1 : 0, end);
  const what = (event: EventRec) => event.jenis === "UPDATE HM" ? "Update HM" : event.komponen || "Ganti Part";

  if (!events.length) return <EmptyState message="Belum ada catatan." />;
  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
        <div className="divide-y divide-line xl:hidden" aria-label="Riwayat unit mobile">
          {visible.map((event) => (
            <div key={event.id} className="flex min-w-0 items-center justify-between gap-3 px-3 py-2.5 even:bg-soft/40">
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold text-ink">{what(event)}</p>
                <p className="mt-1 text-xs text-muted">{formatDate(event.tanggal)} · HM {formatHm(event.hm)}</p>
                <p className="mt-0.5 truncate text-[11px] text-muted">{event.problem || (event.jenis === "UPDATE HM" ? "Pembacaan angka HM" : "Tanpa keterangan")}</p>
              </div>
              <RowAction kind="view" className="shrink-0" onClick={() => setSelected(event)} aria-label={`Lihat detail riwayat ${formatDate(event.tanggal)}`} />
            </div>
          ))}
        </div>
        <div className="hidden max-h-[52vh] min-w-0 overflow-auto xl:block" role="region" aria-label="Tabel riwayat unit" tabIndex={0}>
          <Table className="min-w-[900px] w-full table-auto text-left text-xs">
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow className="bg-soft">
                {["No", "Tanggal", "Jenis catatan", "Part", "Kerusakan", "Mekanik", "HM", "Aksi"].map((label) => (
                  <TableHead key={label} className={`h-10 border-b border-line px-3 py-2 text-xs font-semibold text-ink ${label === "HM" || label === "No" ? "text-right" : label === "Aksi" ? "text-center" : "text-left"}`}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((event, index) => (
                <TableRow key={event.id} className="even:bg-soft/40 hover:bg-soft">
                  <TableCell className="border-b border-line px-3 py-2 text-right tabular-nums text-muted">{start + index}</TableCell>
                  <TableCell className="border-b border-line px-3 py-2 whitespace-nowrap">{formatDate(event.tanggal)}</TableCell>
                  <TableCell className="border-b border-line px-3 py-2">{event.jenis === "UPDATE HM" ? "Update HM" : "Ganti Part"}</TableCell>
                  <TableCell className="border-b border-line px-3 py-2">{event.komponen || "-"}</TableCell>
                  <TableCell className="border-b border-line px-3 py-2">{event.problem || "-"}</TableCell>
                  <TableCell className="border-b border-line px-3 py-2">{event.jenis === "GANTI KOMPONEN" ? event.mechanicNameDisplay || event.mechanicName || "Belum dicatat" : "-"}</TableCell>
                  <TableCell className="border-b border-line px-3 py-2 text-right font-semibold tabular-nums">{formatHm(event.hm)}</TableCell>
                  <TableCell className="border-b border-line px-3 py-2 text-center">
                    <RowAction kind="view" onClick={() => setSelected(event)} aria-label={`Lihat detail ${what(event)}`} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-2.5 sm:px-4">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {events.length.toLocaleString("id-ID")} catatan</p>
          <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
        </div>
      </div>
      <Modal open={selected !== null} size="lg" title={selected ? `Detail catatan · ${formatDate(selected.tanggal)}` : "Detail catatan"}
        description={selected ? what(selected) : undefined} onClose={() => setSelected(null)}>
        {selected ? (
          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            {([
              ["Jenis catatan", selected.jenis === "UPDATE HM" ? "Update HM" : "Ganti Part"],
              ["Tanggal", formatDate(selected.tanggal)],
              ["HM unit", formatHm(selected.hm)],
              ["Part", selected.komponen || "-"],
              ["Kerusakan", selected.problem || "-"],
              ["Mekanik", selected.mechanicNameDisplay || selected.mechanicName || "-"],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-lg border border-line bg-soft/40 p-2.5">
                <dt className="text-muted">{label}</dt>
                <dd className="mt-1 break-words font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Modal>
    </>
  );
}

function Info({ label, value, hint, icon, tone }: { label: string; value: string; hint: string; icon: typeof Gauge; tone: KpiTone }) {
  return <KpiCard label={label} value={value} hint={hint} icon={icon} tone={tone} compact />;
}
