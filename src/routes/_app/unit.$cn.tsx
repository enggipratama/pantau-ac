import { WorkspaceTabs } from "@/components/ui/workspace-tabs";
import { HmEntry } from "@/components/hm-entry";
import { FitBox } from "@/components/fit-chart";
import { adaptiveLabels } from "@/lib/adaptive-chart-labels";
import { PageControls } from "@/components/ui/page-controls";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { buttonClass } from "@/lib/button-style";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { BentoGrid } from "@/components/ui/bento-grid";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, CalendarDays, Clock3, Gauge, Layers3, Wrench, TrendingUp, ChevronRight } from "lucide-react";
import { useSnapshot } from "@/lib/role";
import { CartesianGrid, LabelList, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { eventDetailRows, type ChartDetail } from "@/lib/chart-detail";
import { Badge } from "@/components/ui/badge";
import { ListRow, Modal, SectionCard } from "@/components/ui";
import type { EventRec } from "@/lib/engine";
import { Panel } from "@/components/viz";
import { ChartDetailList } from "@/components/excel-charts";
import { PartCard } from "@/components/part-card";
import { UnitSpoHistory } from "@/components/unit-spo-history";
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
      <div className="min-w-0">
        <PageHeader icon={Gauge} title="Unit tidak ditemukan"
          description="Kode unit belum ada di master site yang dipilih."
          actions={<>
            <Link to="/monitoring" aria-label="Kembali ke daftar part" className={buttonClass("secondary", { size: "sm" })}><ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" /> Daftar part</Link>
            <Link to="/master" aria-label="Tambah unit di master" className={buttonClass("primary", { size: "sm" })}>Tambah unit</Link>
          </>} />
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
    <div className="min-w-0 space-y-2">
      <PageHeader icon={Gauge} title={unit.cn} titleClassName="break-all font-mono"
        description={<>
          <p className="break-words" title={[unit.model, unit.eqType, unit.section || unit.site].filter(Boolean).join(" · ") || undefined}>{[unit.model, unit.eqType, unit.section || unit.site].filter(Boolean).join(" · ") || "Data unit belum lengkap"}</p>
          <p className="mt-1 text-xs">
            {aktif.length === 0
              ? "Belum ada part yang tercatat pada unit ini."
              : attention > 0
                ? `${attention} dari ${aktif.length} part perlu diperiksa.`
                : `${aktif.length} part terpasang · tidak ada yang mendesak.`}
          </p>
        </>}
        actions={<>
<HmEntry key={cn} initial={cn}/>
          <Link to="/monitoring" aria-label="Kembali ke daftar part" className={buttonClass("secondary", { size: "sm" })}><ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" /> Daftar part</Link>
          <Link to="/backlog" search={{unit:cn,part:undefined,create:undefined}} aria-label={`Backlog unit ${cn}`} className={buttonClass("primary", { size: "sm" })}>Backlog</Link>
        </>} />

      {overdue.length > 0 ? (
        <Alert tone="danger" live="off" title={`${overdue.length} part lewat jadwal`}>
          <span className="break-words" title={overdue.map((part) => part.komponen).join(", ")}>{overdue.map((part) => part.komponen).join(", ")}</span>{" "}
          Paling lama lewat <strong className="tabular-nums text-danger">{maxLate.toLocaleString("id-ID")} hari</strong>.
        </Alert>
      ) : null}
      {soon.length > 0 ? (
        <Alert tone="caution" live="off" title={`${soon.length} part ganti ≤30 hari`}>
          <span className="break-words" title={soon.map((part) => part.komponen).join(", ")}>{soon.map((part) => part.komponen).join(", ")}</span>{" "}
          Paling dekat <strong className="tabular-nums text-s-urgent">{nearest <= 0 ? "hari ini" : `${nearest.toLocaleString("id-ID")} hari lagi`}</strong>.
        </Alert>
      ) : null}
      <BentoGrid role="group" aria-label="Ringkasan unit" className="grid-cols-2 gap-2 lg:grid-cols-4 xl:gap-2">
        <Info icon={Gauge} tone="steel" label="HM terakhir" value={last ? `${formatHm(last.hm)} HM` : "-"} hint="Dari catatan terbaru" />
        <Info icon={CalendarDays} tone="ok" label="Tanggal HM" value={formatDate(last?.tanggal)} hint="Terbaru" />
        <Info icon={TrendingUp} tone="prepare" label="HM/hari jadwal" value={`${formatAvg(avgUsed)} HM/hari`} hint={unit.avgOverride != null ? "Khusus unit" : "Kategori"} />
        <Info icon={Layers3} tone="neutral" label="HM/hari catatan" value={measured == null ? "-" : `${formatAvg(measured)} HM/hari`} hint={measured == null ? "Data kurang" : "Riwayat"} />
      </BentoGrid>
<WorkspaceTabs label="Detail unit" views={[{id:"parts",label:"Part aktif",content:<>      <section className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><Wrench className="h-4 w-4 text-steel" aria-hidden="true" /> Part terpasang</h2>
          <span className="text-xs text-muted">{aktif.length.toLocaleString("id-ID")} part</span>
        </div>
        {aktif.length === 0 ? (
          <EmptyState compact message="0 part terpasang." />
        ) : (
          <div className="grid min-w-0 grid-cols-1 items-start gap-2 sm:grid-cols-2 sm:gap-2 lg:grid-cols-3 2xl:grid-cols-4">
            {aktif.map((part) => <PartCard key={part.id} part={part} today={data.today} showUnit={false} compact denseMobile />)}
          </div>
        )}
      </section>
</>},{id:"meter",label:"Jam mesin",content:<>      {last?.hm != null ? (
        <SectionCard title={<span className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-steel" aria-hidden="true" />HM unit hari ini</span>}
          actions={check?.suspect ? <Badge tone="warning" title="Rata-rata HM/hari unit ini perlu dicek"><span className="truncate">Cek rata-rata</span></Badge> : undefined}>
          <p className="text-2xl font-bold text-ink">
            <span className="tabular-nums">{formatHm(hmNow)}</span>{" "}
            <Badge tone={stale ? "warning" : "ok"} className="align-middle" title={stale ? "Estimasi dari rata-rata HM/hari" : "Angka aktual tercatat"}><span className="truncate">{stale ? "Estimasi" : "Aktual"}</span></Badge>
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="min-w-0 rounded-lg bg-soft/50 px-2.5 py-2">
              <dt className="text-muted">HM terakhir</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-ink">{formatHm(last.hm)} HM</dd>
            </div>
            <div className="min-w-0 rounded-lg bg-soft/50 px-2.5 py-2">
              <dt className="text-muted">Dicatat</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-ink">{formatDate(last.tanggal)}</dd>
            </div>
            <div className="min-w-0 rounded-lg bg-soft/50 px-2.5 py-2">
              <dt className="text-muted">Umur data</dt>
              <dd className={`mt-0.5 font-semibold tabular-nums ${stale ? "text-amber" : "text-ink"}`}>{sinceLast === 0 ? "Hari ini" : `${sinceLast.toLocaleString("id-ID")} hari`}</dd>
            </div>
            <div className="min-w-0 rounded-lg bg-soft/50 px-2.5 py-2">
              <dt className="text-muted">Rata-rata HM/hari</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-ink">{formatAvg(avgUsed)} HM/hari</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-pretty text-muted">
            {stale
              ? `Estimasi = HM terakhir + ${formatAvg(avgUsed)} HM/hari × ${sinceLast.toLocaleString("id-ID")} hari. Catatan >${STALE_HM_DAYS} hari dihitung estimasi.`
              : `Catatan ≤${STALE_HM_DAYS} hari dipakai apa adanya.`}
            {" "}Hanya tampilan; status dan jadwal tetap seperti Excel.
          </p>
          {check ? (
            <p className="mt-1.5 text-xs text-pretty text-muted">
              Uji rata-rata {formatDate(check.fromDate)}–{formatDate(check.toDate)}: naik{" "}
              <span className="tabular-nums">{formatHm(check.actual)}</span> HM ({formatAvg(check.measuredRate)}/hari),
              perkiraan <span className="tabular-nums">{formatHm(check.predicted)}</span> HM.
              Selisih <span className={check.suspect ? "font-semibold tabular-nums text-danger" : "tabular-nums"}>{Math.round(check.diffPct * 100).toLocaleString("id-ID")}%</span>{check.suspect ? ` (>${Math.round(AVG_CHECK_TOLERANCE * 100)}%, perlu dicek).` : "."}
            </p>
          ) : null}
        </SectionCard>
      ) : null}
      <p className="text-xs text-pretty text-muted">
        Jadwal memakai{" "}
        {unit.avgOverride != null
          ? "HM/hari khusus unit ini"
          : unit.kategori
            ? `rata-rata kategori ${unit.kategori}`
            : "belum ada HM/hari — isi kategori/angka khusus di Master"}.
        {measured != null && category ? ` Catatan unit ${formatAvg(measured)} HM/hari, kategori ${formatAvg(category.avgHmHari)}.` : ""}
      </p>

      <Panel
        title="Riwayat HM unit"
        note={
          points.length < 2
            ? "Perlu minimal 2 catatan HM."
            : `Naik ${formatHm(rise)} HM dalam ${span.toLocaleString("id-ID")} hari (${formatDate(first?.tanggal)}–${formatDate(last?.tanggal)}).`
        }
      >
        {points.length < 2 ? (
          <p className="text-sm text-muted">Catat HM lagi di menu Catat.</p>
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
                <Line dataKey="hm" name="HM" stroke="var(--color-hm)" strokeWidth={2} dot={(p:{cx?:number;cy?:number;index?:number})=>{const row=labeled[p.index??-1];return row&&Number.isFinite(p.cx)&&Number.isFinite(p.cy)?<g key={p.index} className="cursor-pointer" onClick={()=>setChartDetail({title:"Catatan HM · "+row.label,description:cn,rows:eventDetailRows(events.filter(e=>e.tanggal===row.date&&e.hm!=null)),unit:"Catatan HM",grouped:false,metric:{label:"HM tertinggi",value:formatHm(row.hm)+" HM"}})}><circle cx={p.cx} cy={p.cy} r={10} fill="transparent"/><circle cx={p.cx} cy={p.cy} r={points.length<=16?3:2} fill="var(--color-hm)"/></g>:<g key={p.index}/>;}} isAnimationActive={false}><LabelList dataKey="hmLabel" position="top" offset={7} fontSize={11} fill="var(--color-ink)" /></Line>
              </LineChart>
          </ChartContainer>;
          }}</FitBox>
          <ChartDetailList items={points.map((row) => ({ key: row.date, label: `${row.label} — ${formatHm(row.hm)} HM · ${row.jenis}`, onPick: () => setChartDetail({title:"Catatan HM · "+row.label,description:cn,rows:eventDetailRows(events.filter(e=>e.tanggal===row.date&&e.hm!=null)),unit:"Catatan HM",grouped:false,metric:{label:"HM tertinggi",value:formatHm(row.hm)+" HM"}}) }))} />
          </>
        )}
      </Panel>

</>},{id:"history",label:"Riwayat",content:<>      <details className="work-card work-block"><summary>Linimasa servis · {events.length} catatan</summary>
        <ol className="work-timeline">{newest.map(e=><li key={e.id}><b>{e.tanggal} · {e.komponen||"Catat HM"}</b><p>{e.hm==null?"HM belum diisi":e.hm.toLocaleString("id-ID")+" HM"} · {e.problem||e.mechanicName||"Pembaruan unit"}</p></li>)}</ol>
      </details>
      <UnitSpoHistory cn={unit.cn} />
      <section className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><Clock3 className="h-4 w-4 text-steel" aria-hidden="true" /> Riwayat unit</h2>
          <span className="text-xs text-muted">{newest.length.toLocaleString("id-ID")} catatan</span>
        </div>
        <History key={unit.cn} events={newest} />
      </section>
</>}]}/>      <ChartDetailPopup detail={chartDetail} onClose={()=>setChartDetail(null)}/>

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
  const what = (event: EventRec) => event.jenis === "UPDATE HM" ? "Catat HM" : event.komponen || "Ganti Part";

  if (!events.length) return <EmptyState compact message="0 catatan unit ini." />;
  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
        <div className="space-y-1.5 bg-soft/50 p-2 md:hidden" aria-label="Riwayat unit mobile">
          {visible.map((event) => (
            <ListRow key={event.id}
              title={what(event)}
              meta={<>{formatDate(event.tanggal)}<span className="block break-words" title={event.problem || undefined}>{event.problem || (event.jenis === "UPDATE HM" ? "Catat HM" : "Tanpa keterangan")}</span></>}
              value={formatHm(event.hm)}
              valueLabel="HM"
              badge={<Badge tone={event.jenis === "UPDATE HM" ? "info" : "prepare"} title={event.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"}><span className="truncate">{event.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"}</span></Badge>}
              onOpen={() => setSelected(event)} openLabel={`Lihat detail riwayat ${formatDate(event.tanggal)}`}
            />
          ))}
        </div>
        <div className="hidden min-w-0 overflow-x-auto md:block" role="region" aria-label="Tabel riwayat unit" tabIndex={0}>
          <Table className="w-full min-w-[34rem] table-fixed text-left lg:min-w-[46rem] xl:min-w-[54rem]"><colgroup><col className="hidden w-12 xl:table-column"/><col className="w-28"/><col className="hidden w-32 xl:table-column"/><col/><col className="hidden xl:table-column"/><col className="hidden 2xl:table-column"/><col className="w-28"/><col className="w-10"/></colgroup>
            <TableHeader>
              <TableRow>
                {["No", "Tanggal", "Jenis", "Part", "Kerusakan", "Mekanik", "HM", "Aksi"].map((label) => (
                  <TableHead key={label} scope="col" className={`whitespace-nowrap ${label === "No" || label === "Jenis" || label === "Kerusakan" ? "hidden xl:table-cell" : label === "Mekanik" ? "hidden 2xl:table-cell" : ""} ${label === "HM" ? "text-right" : label === "Aksi" ? "w-10 px-2" : "text-left"}`}>{label === "Aksi" ? <span className="sr-only">Detail</span> : label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((event, index) => (
                <TableRow key={event.id} className="cursor-pointer" onClick={() => setSelected(event)} title={`Lihat detail ${what(event)}`}>
                  <TableCell className="hidden tabular-nums text-muted xl:table-cell">{start + index}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">{formatDate(event.tanggal)}</TableCell>
                  <TableCell className="hidden xl:table-cell"><Badge tone={event.jenis === "UPDATE HM" ? "info" : "prepare"} title={event.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"}><span className="truncate">{event.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"}</span></Badge></TableCell>
                  <TableCell className="min-w-0"><span className="block truncate font-semibold" title={event.komponen || what(event)}>{event.komponen || what(event)}</span></TableCell>
                  <TableCell className="hidden min-w-0 truncate text-muted xl:table-cell" title={event.problem || undefined}>{event.problem || "-"}</TableCell>
                  <TableCell className="hidden min-w-0 truncate 2xl:table-cell" title={event.mechanicNameDisplay || event.mechanicName || undefined}>{event.jenis === "GANTI KOMPONEN" ? event.mechanicNameDisplay || event.mechanicName || "Belum dicatat" : "-"}</TableCell>
                  <TableCell className="whitespace-nowrap text-right font-bold tabular-nums">{event.hm == null ? "—" : <>{formatHm(event.hm)} <span className="font-normal text-muted">HM</span></>}</TableCell>
                  <TableCell className="px-2 text-muted">
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 sm:px-4">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {events.length.toLocaleString("id-ID")} catatan</p>
          <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} sizes={[10, 20, 50]} noun="Baris" onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
        </div>
      </div>
      <Modal open={selected !== null} size="lg" title={selected ? `Detail catatan · ${formatDate(selected.tanggal)}` : "Detail catatan"}
        description={selected ? what(selected) : undefined} onClose={() => setSelected(null)}>
        {selected ? (
          <dl className="grid grid-cols-2 items-start gap-2 text-xs lg:grid-cols-3">
            {([
              ["Jenis", selected.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"],
              ["Tanggal", formatDate(selected.tanggal)],
              ["HM", formatHm(selected.hm)],
              ["Part", selected.komponen || "-"],
              ["Kerusakan", selected.problem || "-"],
              ["Mekanik", selected.mechanicNameDisplay || selected.mechanicName || "-"],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
                <dt className="break-words text-muted">{label}</dt>
                <dd className="mt-0.5 break-words font-semibold tabular-nums text-ink" title={value}>{value}</dd>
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
