import { popupFactWide } from "@/lib/popup-facts";
import { CompactRecordGrid } from "@/components/compact-record-grid";
import { DataValidationPanel } from "@/components/data-validation-panel";
import { validateData } from "@/lib/data-validation";
import { PostServicePanel } from "@/components/post-service-panel";
import { getPostServiceWorkspace } from "@/lib/post-service-api";
import { UnitRepeatBreakdown } from "@/components/repeat-breakdown-panel";
import { findUnitLocations } from "@/lib/unit-location-api";
import { partPlanRateText } from "@/lib/part-data-label";
import { getPicaWorkspace } from "@/lib/pica-api";
import { PageControls } from "@/components/ui/page-controls";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { buttonClass } from "@/lib/button-style";
import { KpiCard, type KpiTone } from "@/components/ui/kpi-card";
import { BentoGrid } from "@/components/ui/bento-grid";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, Clock3, Gauge, Layers3, Wrench, TrendingUp, ChevronRight } from "lucide-react";
import { useSnapshot, useIsAdmin } from "@/lib/role";
import { AnalyticsChart } from "@/components/ui/chart";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { eventDetailRows, type ChartDetail } from "@/lib/chart-detail";
import { Badge } from "@/components/ui/badge";
import { activityBadgeTone } from "@/lib/badge-semantics";
import { ListRow, Modal, SectionCard } from "@/components/ui";
import { eventMechanics } from "@/lib/mechanic-identity";
import type { EventRec } from "@/lib/engine";
import { Panel } from "@/components/viz";
import { ChartDetailList } from "@/components/excel-charts";
import { PartCard } from "@/components/part-card";
import { UnitSpoHistory } from "@/components/unit-spo-history";
import { Alert } from "@/components/alert";
import { AVG_CHECK_TOLERANCE, avgCheck, STALE_HM_DAYS } from "@/lib/part-display";
import { formatAvg, formatDate, formatHm } from "@/lib/format";
import { daysFrom } from "@/lib/insights";
import { scanHmQuality,hmIssueInInterval,validHmReading,validHmDate } from "@/lib/hm-quality";


export const Route = createFileRoute("/_app/unit/$cn")({
  loader:{staleReloadMode:"blocking",handler:async ({context,params}) => {
    if(!context.app.active)return {siteCode:null,pica:{available:false,cases:[]},post:{available:false,reviews:[]},otherSites:[] as {kode:string;nama:string}[]};
    const data={site:context.app.active.kode,cn:params.cn};
    const [pica,post,locations]=await Promise.all([getPicaWorkspace({data}),getPostServiceWorkspace({data}),findUnitLocations({data})]);
    if(pica.siteCode!==data.site||post.siteCode!==data.site||locations.siteCode!==data.site)throw new Error("Site data tidak sesuai.");
    return {siteCode:data.site,pica,post,otherSites:locations.otherSites};
  }},
  component: UnitPage,
});

function UnitPage() {
  const { cn } = Route.useParams();
  const [chartDetail,setChartDetail]=useState<ChartDetail|null>(null);
  const data = useSnapshot();
  const {pica,post,otherSites} = Route.useLoaderData();
  const isAdmin=useIsAdmin();
  const unit = data.units.find((item) => item.cn === cn);
  const parts = data.parts.filter((part) => part.cn === cn);
  const aktif = parts.filter((part) => part.aktif);
  const events = data.events
    .filter((event) => event.cn === cn)
    .slice()
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.id - b.id);
  const newest = [...events].reverse();
  const validation = useMemo(() => validateData({events:data.events.filter(e=>e.cn===cn),units:data.units.filter(u=>u.cn===cn),components:data.components,categories:data.categories,problems:data.problems,today:data.today}), [data.events,data.units,data.components,data.categories,data.problems,data.today,cn]);
  const measured = data.measured.find((item) => item.cn === cn)?.avg ?? null;
  const category = data.categories.find((item) => item.nama === unit?.kategori);
  // One point per date (chart only): the highest HM that day, all of that day's HM notes listed in the drilldown.
  const points: { date:string; label: string; hm: number; jenis: string }[] = [];
  let lastDate = "";
  for (const event of events) {
    if (!validHmReading(event.hm) || !validHmDate(event.tanggal) || event.tanggal>data.today) continue;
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
    .filter((event) => validHmReading(event.hm)&&validHmDate(event.tanggal)&&event.tanggal<=data.today)
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || (a.hm as number) - (b.hm as number) || a.id - b.id);
  const first = dated[0];
  const last = dated[dated.length - 1];
  const span = first && last && first !== last ? daysFrom(first.tanggal, last.tanggal) : 0;
  const rise = first && last && first.hm != null && last.hm != null ? last.hm - first.hm : 0;

  if (!unit) {
    return (
      <div className="min-w-0">
        <PageHeader icon={Gauge} title="Unit tidak ditemukan"
          description={otherSites.length ? `Unit ${cn} ada di ${otherSites.map(s=>s.nama||s.kode).join(", ")}. Pilih site tersebut melalui pemilih site di header.` : `Kode ${cn} tidak ditemukan di site yang dapat Anda akses.`}
          actions={<>
            <Link to="/monitoring" aria-label="Kembali ke daftar part" className={buttonClass("secondary", { size: "sm" })}><ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" /> Daftar part</Link>
            {isAdmin&&!otherSites.length?<Link to="/master" aria-label="Tambah unit di master" className={buttonClass("primary", { size: "sm" })}>Tambah unit</Link>:null}
          </>} />
      </div>
    );
  }

  const unitInactive=unit.status!=="Aktif";
  const hmIssues=scanHmQuality(events,data.today).get(cn);
  const hmQualityIssue=last?hmIssueInInterval(hmIssues,"1900-01-01",last.tanggal)??hmIssues?.find(i=>i.code==="invalid-date")??null:null;
  const attention = unitInactive?0:aktif.filter((part) => part.status != null && part.status !== "AMAN").length;
  const unknown = unitInactive?0:aktif.filter(part=>part.status==null).length;
  const overdue = unitInactive?[]:aktif.filter((part) => part.status === "OVERDUE");
  const soon = unitInactive?[]:aktif.filter((part) => part.status === "URGENT PREPARE" && part.tglPlan);
  const maxOverHm = Math.max(0,...overdue.map(part=>(part.aktual??0)-(part.spoHm??0)));
  const hasOverride = unit.avgOverride != null && unit.avgOverride > 0 && unit.avgOverride <= 24;
  const avgUsed = hasOverride ? unit.avgOverride : (category?.avgHmHari!=null&&category.avgHmHari>=0&&category.avgHmHari<=24?category.avgHmHari:null);
  const acuanText=partPlanRateText({avg:avgUsed,avgSumber:hasOverride?"unit":avgUsed!=null?"kategori":"kosong",kategori:unit.kategori});
  const hasPlanAvg = avgUsed != null && avgUsed > 0;
  const check = hmQualityIssue?null:avgCheck(data.events, cn, avgUsed);
  const sinceLast = last ? Math.max(0, daysFrom(last.tanggal, data.today)) : 0;
  const stale = Boolean(last && !unitInactive&&!hmQualityIssue&&sinceLast > STALE_HM_DAYS && hasPlanAvg);
  const hmNow = last?.hm == null ? null : stale ? Math.round(last.hm + (avgUsed as number) * sinceLast) : last.hm;
  const nearest = Math.min(...soon.map((part) => daysFrom(data.today, part.tglPlan as string)));

  return (
    <div className="min-w-0 space-y-2">
      <PageHeader icon={Gauge} title={unit.cn} titleClassName="break-all font-mono"
        description={<>
          <p className="break-words" title={[unit.model, unit.eqType, unit.section?.trim() || "Section belum diisi"].filter(Boolean).join(" · ") || undefined}>{[unit.model, unit.eqType, unit.section?.trim() || "Section belum diisi"].filter(Boolean).join(" · ") || "Data unit belum lengkap"}</p>
          <p className="mt-1 text-xs">
            {unitInactive? `Unit nonaktif · ${aktif.length} part terakhir tercatat. Tidak dihitung dalam prioritas dan perkiraan.` : aktif.length === 0
              ? "Belum ada part yang tercatat pada unit ini."
              : attention > 0
                ? `${attention} dari ${aktif.length} part perlu tindak lanjut${unknown? ` · ${unknown} part datanya belum lengkap` : ""}.`
                : `${aktif.length} part terpasang · ${unknown ? `${unknown} part datanya belum lengkap` : "tidak ada tindak lanjut saat ini"}.`}
          </p>
        </>}
        actions={<>
          <Link to="/monitoring" aria-label="Kembali ke daftar part" className={buttonClass("secondary", { size: "sm" })}><ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" /> Daftar part</Link>
          {!unitInactive?<Link to="/planning-service" search={{unit:cn,catat:undefined}} className={buttonClass("secondary",{size:"sm"})}>Planning PS</Link>:null}
          <Link to="/backlog" search={{unit:cn,part:undefined,create:undefined,section:undefined}} aria-label={`Backlog unit ${cn}`} className={buttonClass("primary", { size: "sm" })}>Backlog</Link>
        </>} />
      {overdue.length > 0 ? (
        <Alert tone="danger" live="off" title={`${overdue.length} part perlu diganti`}>
          <span className="break-words" title={overdue.map((part) => part.komponen).join(", ")}>{overdue.map((part) => part.komponen).join(", ")}</span>{" "}
          {maxOverHm>0?<>Batas HM penggantian terlampaui hingga <strong className="tabular-nums text-danger">{formatHm(maxOverHm)} HM</strong>.</>:"Umur pakai aktual tepat di batas HM penggantian."}
        </Alert>
      ) : null}
      {soon.length > 0 ? (
        <Alert tone="caution" live="off" title={`${soon.length} part segera disiapkan`}>
          <span className="break-words" title={soon.map((part) => part.komponen).join(", ")}>{soon.map((part) => part.komponen).join(", ")}</span>{" "}
          Paling dekat <strong className="tabular-nums text-s-urgent">{nearest < 0 ? `perkiraan lewat ${Math.abs(nearest)} hari` : nearest === 0 ? "hari ini" : `${nearest.toLocaleString("id-ID")} hari lagi`}</strong>.
        </Alert>
      ) : null}

      {last?.hm != null ? (
        <SectionCard title={<span className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-steel" aria-hidden="true" />{stale?"HM | Estimasi hari ini":"HM | Tercatat"}</span>}
          actions={hmQualityIssue?<Badge tone="warning">Cek HM</Badge>:(check?.suspect || (measured??0)>24) ? <Badge tone="warning" title="Rata-rata HM/hari unit ini perlu dicek"><span className="truncate">{(measured??0)>24||(check?.measuredRate??0)>24?"HM/hari tidak wajar":"Cek rata-rata"}</span></Badge> : undefined}>
          <p className="text-2xl font-bold text-ink">
            <span className="tabular-nums">{formatHm(hmNow)} <span className="text-sm font-medium text-muted">HM</span></span>{" "}
            <Badge tone={stale||hmQualityIssue ? "warning" : "ok"} className="align-middle" title={hmQualityIssue?"HM tercatat perlu diperiksa":stale ? "Estimasi dari rata-rata HM/hari" : "Angka aktual tercatat"}><span className="truncate">{hmQualityIssue?"Perlu dicek":stale ? "Estimasi" : "Tercatat"}</span></Badge>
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
              <dt className="text-muted">Usia catatan HM</dt>
              <dd className={`mt-0.5 font-semibold tabular-nums ${stale ? "text-amber" : "text-ink"}`}>{sinceLast === 0 ? "Hari ini" : `${sinceLast.toLocaleString("id-ID")} hari`}</dd>
            </div>
            <div className="min-w-0 rounded-lg bg-soft/50 px-2.5 py-2">
              <dt className="text-muted">HM/hari | Acuan</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-ink">{acuanText}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-pretty text-muted">
            {hmQualityIssue ? `HM perlu diperiksa: ${hmQualityIssue.label}. Estimasi ditahan.` : unitInactive ? "Estimasi dinonaktifkan untuk unit nonaktif." : stale
              ? `Estimasi = HM terakhir + ${formatAvg(avgUsed)} HM/hari × ${sinceLast.toLocaleString("id-ID")} hari. `
              : sinceLast > STALE_HM_DAYS ? "Estimasi HM belum tersedia karena rata-rata HM/hari belum diisi. Perbarui HM atau lengkapi rata-rata." : `HM aktual ≤${STALE_HM_DAYS} hari.`}

          </p>
          {check ? (
            <p className="mt-1.5 text-xs text-pretty text-muted">
              Uji rata-rata {formatDate(check.fromDate)}–{formatDate(check.toDate)}: naik{" "}
              <span className="tabular-nums">{formatHm(check.actual)}</span> HM ({formatAvg(check.measuredRate)} HM/hari),
              perkiraan <span className="tabular-nums">{formatHm(check.predicted)}</span> HM.
              Selisih <span className={check.suspect ? "font-semibold tabular-nums text-danger" : "tabular-nums"}>{Math.round(check.diffPct * 100).toLocaleString("id-ID")}%</span>{check.suspect ? ` (>${Math.round(AVG_CHECK_TOLERANCE * 100)}%, perlu dicek).` : "."}
            </p>
          ) : null}
        </SectionCard>
      ) : null}
      <BentoGrid role="group" aria-label="Ringkasan unit" className="unit-summary">
        {last?.hm==null && <><Info icon={Gauge} tone="steel" label="HM | Terakhir" value={last ? `${formatHm(last.hm)} HM` : "-"} hint="Dari catatan terbaru" />
        <Info icon={CalendarDays} tone="ok" label="Tanggal HM" value={formatDate(last?.tanggal)} hint="Terbaru" /></>}
        <Info icon={TrendingUp} tone="prepare" label="HM/hari | Acuan" value={hasPlanAvg?`${formatAvg(avgUsed)} HM/hari`:"Belum diisi"} hint={hasOverride ? "Khusus unit" : hasPlanAvg ? "Kategori "+unit.kategori : "Acuan belum valid"} />
        <Info icon={Layers3} tone="neutral" label="HM/hari | Riwayat" value={measured == null ? "-" : `${formatAvg(measured)} HM/hari`} hint={hmQualityIssue?"Riwayat perlu pemeriksaan":measured == null ? "Perlu ≥2 tanggal, selang ≥7 hari, HM naik" : measured>24?"Tidak wajar":"Pembanding · ganti part + Catat HM"} />
      </BentoGrid>
      <p className="text-xs text-pretty text-muted">
        Dasar estimasi:{" "}
        {unitInactive?"Unit nonaktif, estimasi ditahan":hmQualityIssue?"HM perlu diperiksa, estimasi ditahan":hasOverride
          ? "HM/hari khusus unit ini"
          : hasPlanAvg && unit.kategori
            ? `rata-rata kategori ${unit.kategori}`
            : "HM/hari | Acuan belum tersedia — isi di Master Unit atau Kategori"}.
        {measured != null && category ? ` Catatan unit ${formatAvg(measured)} HM/hari, kategori ${formatAvg(category.avgHmHari)} HM/hari.` : ""}
      </p>

      <DataValidationPanel key={`validation-${cn}`} rows={validation} events={events} units={[unit]} unitDetail />
      <UnitRepeatBreakdown key={unit.cn} unit={unit} events={events} today={data.today} workspace={pica} />

      <Panel
        title="Riwayat angka HM unit"
        note={
          hmQualityIssue?"Angka HM tercatat, belum terverifikasi. Periksa Validasi Data.":points.length < 2
            ? "Perlu minimal 2 catatan HM."
            : `Naik ${formatHm(rise)} HM dalam ${span.toLocaleString("id-ID")} hari (${formatDate(first?.tanggal)}–${formatDate(last?.tanggal)}).`
        }
      >
        {points.length < 2 ? (
          <p className="text-sm text-muted">Catat HM lagi di menu Catat.</p>
        ) : (
          <>
          <AnalyticsChart label="Riwayat HM unit" labels={points.map(row=>row.label)} series={[{type:"line",label:"HM",values:points.map(row=>row.hm),color:"var(--color-steel)",pointRadius:points.length<=16?3:2}]} unit="HM" valueFormat={formatHm} grid min={Math.max(0,Math.floor(Math.min(...points.map(row=>row.hm))*0.98/100)*100)} max={Math.max(100,Math.ceil(Math.max(...points.map(row=>row.hm))*1.02/100)*100)} className="h-64 sm:h-72" onPick={index=>{const row=points[index];if(row)setChartDetail({title:"Catatan HM · "+row.label,description:cn,rows:eventDetailRows(events.filter(e=>e.tanggal===row.date&&e.hm!=null)),unit:"Catatan HM",grouped:false,metric:{label:"HM tertinggi",value:formatHm(row.hm)+" HM"}});}} />

          <ChartDetailList items={points.map((row) => ({ key: row.date, label: `${row.label} — ${formatHm(row.hm)} HM · ${row.jenis}`, onPick: () => setChartDetail({title:"Catatan HM · "+row.label,description:cn,rows:eventDetailRows(events.filter(e=>e.tanggal===row.date&&e.hm!=null)),unit:"Catatan HM",grouped:false,metric:{label:"HM tertinggi",value:formatHm(row.hm)+" HM"}}) }))} />
          </>
        )}
      </Panel>

      <ChartDetailPopup detail={chartDetail} onClose={()=>setChartDetail(null)}/>
      <section className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><Wrench className="h-4 w-4 text-steel" aria-hidden="true" /> {unitInactive?"Part terakhir tercatat":"Part terpasang"}</h2>
          <span className="text-xs text-muted">{aktif.length.toLocaleString("id-ID")} part</span>
        </div>
        {aktif.length === 0 ? (
          <EmptyState compact message="0 part tercatat." />
        ) : (
          <CompactRecordGrid className="gap-2">
            {aktif.map((part) => <PartCard key={part.id} part={part} today={data.today} showUnit={false} compact />)}
          </CompactRecordGrid>
        )}
      </section>
      <PostServicePanel key={`post-${unit.cn}`} units={[unit]} events={events} components={data.components} today={data.today} workspace={post} />
      <UnitSpoHistory cn={unit.cn} />
      <section className="min-w-0 space-y-2">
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
  const mechanicDisplay=(event:EventRec)=>eventMechanics(event).map(m=>m.label).join(", ");
  const what = (event: EventRec) => event.jenis === "UPDATE HM" ? event.problem||"Catat HM" : event.komponen || "Ganti Part";

  if (!events.length) return <EmptyState compact message="0 catatan unit ini." />;
  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
        <div className="mobile-record-list bg-soft/50 p-2 md:hidden" aria-label="Riwayat unit mobile">
          {visible.map((event) => (
            <ListRow key={event.id}
              title={what(event)}
              meta={<>{formatDate(event.tanggal)}<span className="block break-words" title={event.problem || undefined}>{event.problem || (event.jenis === "UPDATE HM" ? "Catat HM" : "Pekerjaan belum diisi")}</span></>} metaDetail={event.jenis==="GANTI KOMPONEN"||mechanicDisplay(event)?<p className="truncate text-[11px]" title={mechanicDisplay(event)||"Mekanik belum dicatat"}>Mekanik | {mechanicDisplay(event)||"Belum dicatat"}</p>:undefined}
              value={event.hm==null?"—":formatHm(event.hm)+" HM"}
              valueLabel="HM tercatat"
              badge={<Badge tone={activityBadgeTone(event.jenis)} title={event.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"}><span className="truncate">{event.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"}</span></Badge>}
              onOpen={() => setSelected(event)} openLabel={`Lihat detail riwayat ${formatDate(event.tanggal)}`}
            />
          ))}
        </div>
        <div className="hidden min-w-0 overflow-x-auto md:block" role="region" aria-label="Tabel riwayat unit" tabIndex={0}>
          <Table className="w-full min-w-[35rem] table-auto text-left xl:min-w-[56rem] 2xl:min-w-[66rem]"><colgroup><col className="hidden w-12 xl:table-column"/><col className="w-28"/><col className="hidden w-32 xl:table-column"/><col/><col className="hidden xl:table-column"/><col className="hidden 2xl:table-column"/><col className="w-28"/><col className="w-10"/></colgroup>
            <TableHeader>
              <TableRow>
                {["No", "Tanggal", "Jenis", "Part", "Jenis pekerjaan", "Mekanik", "HM", "Aksi"].map((label) => (
                  <TableHead key={label} scope="col" className={`whitespace-nowrap ${label === "No" || label === "Jenis" || label === "Jenis pekerjaan" ? "hidden xl:table-cell" : label === "Mekanik" ? "hidden 2xl:table-cell" : ""} ${label === "HM" ? "text-right" : label === "Aksi" ? "w-10 px-2" : "text-left"}`}>{label === "Aksi" ? <span className="sr-only">Detail</span> : label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((event, index) => (
                <TableRow key={event.id} className="cursor-pointer" onClick={() => setSelected(event)} title={`Lihat detail ${what(event)}`}>
                  <TableCell className="hidden tabular-nums text-muted xl:table-cell">{start + index}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">{formatDate(event.tanggal)}</TableCell>
                  <TableCell className="hidden xl:table-cell"><Badge tone={activityBadgeTone(event.jenis)} title={event.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"}><span className="truncate">{event.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"}</span></Badge></TableCell>
                  <TableCell className="min-w-0"><span className="block truncate font-semibold" title={event.komponen || what(event)}>{event.komponen || what(event)}</span>{event.jenis==="GANTI KOMPONEN"||event.problem?<><span className="block truncate text-[11px] text-muted xl:hidden" title={event.problem||"Jenis pekerjaan belum diisi"}>{event.problem||"Jenis pekerjaan belum diisi"}</span>{event.jenis==="GANTI KOMPONEN"||mechanicDisplay(event)?<span className="block truncate text-[11px] text-muted 2xl:hidden" title={mechanicDisplay(event)||"Mekanik belum dicatat"}>{mechanicDisplay(event)||"Mekanik belum dicatat"}</span>:null}</>:null}</TableCell>
                  <TableCell className="hidden min-w-0 truncate text-muted xl:table-cell" title={event.problem || undefined}>{event.problem || "-"}</TableCell>
                  <TableCell className="hidden min-w-0 truncate 2xl:table-cell" title={mechanicDisplay(event) || undefined}>{mechanicDisplay(event) || "—"}</TableCell>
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
          <dl className="summary-facts-grid gap-2 text-xs">
            {([
              ["Jenis", selected.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"],
              ["Tanggal", formatDate(selected.tanggal)],
              ["HM", selected.hm==null?"—":formatHm(selected.hm)+" HM"],
              ["Part", selected.komponen || "-"],
              ["Jenis pekerjaan", selected.problem || "-"],
              ...(selected.jenis==="GANTI KOMPONEN"||mechanicDisplay(selected)?[["Mekanik",mechanicDisplay(selected)||"Belum dicatat"]]:[]),
              ...(selected.note?[["Catatan",selected.note]]:[]),
            ] as [string, string][]).map(([label, value]) => (
              <div key={label} data-popup-wide={popupFactWide(label, value) || undefined} className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
                <dt className="break-words text-muted">{label}</dt>
                <dd className="detail-value mt-0.5 break-words font-semibold tabular-nums text-ink" title={value} tabIndex={value.length>60?0:undefined}>{value}</dd>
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
