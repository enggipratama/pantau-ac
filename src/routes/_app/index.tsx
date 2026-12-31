import { deviceClock } from "@/lib/device-time";
import { SiteSetupChecklist } from "@/components/site-setup-checklist";
import { getSiteSetupEmployeeCount } from "@/lib/site-onboarding-api";
import { siteSetupProgress } from "@/lib/site-onboarding";
import { PartChangeStamp } from "@/components/part-change-stamp";
import { OperationalKpiPanel } from "@/components/operational-kpi-panel";
import { getOperationalKpiSources } from "@/lib/operational-kpi-api";
import { emptyKpiSources } from "@/lib/operational-kpi";
import { DataValidationPanel } from "@/components/data-validation-panel";
import { validateData, validationChecks } from "@/lib/data-validation";
import { PostServicePanel } from "@/components/post-service-panel";
import { getPostServiceWorkspace } from "@/lib/post-service-api";
import { RepeatBreakdownDashboard } from "@/components/repeat-breakdown-panel";
import { getPicaWorkspace } from "@/lib/pica-api";
import { DATA_INCOMPLETE_HELP, partTargetDateLabel } from "@/lib/part-data-label";
import { STATUS_LABEL } from "@/lib/status-label";
import { SectionUnitPanel } from "@/components/section-unit-panel";
import { RemainingHm } from "@/components/remaining-hm";
import { Activity, ArrowUpRight, CalendarDays, ClipboardCheck, Layers3, LayoutDashboard, PackageCheck, ClipboardList, Truck, Timer, ChartColumnIncreasing, ChartNoAxesCombined, History, ListChecks, CalendarRange, Wrench, AlertTriangle, ChevronRight, type LucideIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { KpiCardContent } from "@/components/ui/kpi-card";
import { kpiCardClass } from "@/lib/kpi-card-style";
import { PageHeader } from "@/components/page-header";
import { useEffect, useMemo, useState } from "react";
import { UserAvatar } from "@/components/profile-editor";
import { useAppContext, useSnapshot } from "@/lib/role";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AnalyticsChart, type ChartSeries } from "@/components/ui/chart";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { partDetailRows, workCategoryDetailRows, type ChartDetail } from "@/lib/chart-detail";
import { wrapAxis } from "@/lib/wrap-label";
import { FitBox } from "@/components/fit-chart";
import { PeriodPicker, type PeriodSpan } from "@/components/period-picker";
import { BentoGrid } from "@/components/ui/bento-grid";
import { CardGrid, Panel } from "@/components/viz";
import { ListRow, RoleBadge, SectionCard, StatusBadge, StatusTile } from "@/components/ui";
import { btnSecondary, buttonClass, inlineTouchLinkClass } from "@/lib/button-style";
import { formatAvg, formatDate, formatHm } from "@/lib/format";
import {
  countStatus,
  matchesPeriod,
  daysFrom,
  namesInMonth,
  wholePercentages,
  rankGroups,
  relativeDay,
  yearStatus,
  allYearStatus,
  type NameStatus,
  type PeriodStatusCounts,
  type StatusCounts,
} from "@/lib/insights";
import { activeUnitInstalledParts,isFuturePartForecast } from "@/lib/operational-parts";
import { monthLabel, type PartRow, type StatusName } from "@/lib/engine";
import { avgLifetimeRiwayat, lifetimeVsSpo, rankAllPartRows, rankWorkCategoryActivities } from "@/lib/analytics";
import { ChartDetailList, LifetimeBars, RankBars, RecentInputs } from "@/components/excel-charts";
import { displaySisaEstimasiHm, displaySisaHm } from "@/lib/part-display";
import { SectionMultiPicker, matchesSections, sectionOf, sectionOptions } from "@/components/section-filter";
import { RotateCcw } from "lucide-react";


/** Urutan status konsisten di semua halaman: Aman, Siapkan, Segera, Update HM, Lewat. */
const STATUS_KEYS: StatusName[] = ["AMAN", "PREPARE PART", "URGENT PREPARE", "CEK HM", "OVERDUE"];

/** Angka status berwarna sesuai urgensi, tidak hanya badge. */
const SLICE_NUM: Record<StatusName, string> = {
  AMAN: "text-ok",
  "PREPARE PART": "text-s-prepare-ink",
  "URGENT PREPARE": "text-s-urgent",
  "CEK HM": "text-s-cekhm",
  OVERDUE: "text-danger",
};

export const Route = createFileRoute("/_app/")({
  loader:{staleReloadMode:"blocking",handler:async ({context}) => {
    if(!context.app.active)return {siteCode:null,pica:{available:false,cases:[]},post:{available:false,reviews:[]},operational:emptyKpiSources,activeEmployees:null};
    const data={site:context.app.active.kode};
    const canSetup=context.app.active.role==="admin"||context.app.active.role==="superadmin";
    const [pica,post,operational,activeEmployees]=await Promise.all([getPicaWorkspace({data}),getPostServiceWorkspace({data}),getOperationalKpiSources({data}),canSetup?getSiteSetupEmployeeCount({data}).catch(()=>null):Promise.resolve(null)]);
    if([pica.siteCode,post.siteCode,operational.siteCode].some(code=>code!==data.site))throw new Error("Site data tidak sesuai.");
    return {siteCode:data.site,pica,post,operational,activeEmployees};
  }},
  component: Dashboard,
});

const categoryOf=(p:PartRow)=>p.kategori.trim()||"Tanpa kategori";

function Dashboard() {
  const app = useAppContext();
  const data = useSnapshot();
  const {pica,post,operational,activeEmployees} = Route.useLoaderData();
  const setup=activeEmployees==null?null:siteSetupProgress({...data,activeEmployees});
  const { kpis, parts: allParts, units: allUnits, events: allEvents } = data;
  const labels = STATUS_LABEL;
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const unitSection = useMemo(() => new Map(allUnits.map((u) => [u.cn, sectionOf(u)])), [allUnits]);
  const parts = useMemo(() => allParts.filter((part) => matchesSections(sectionOf(part), selectedSections)), [allParts, selectedSections]);
  const units = useMemo(() => allUnits.filter((unit) => matchesSections(sectionOf(unit), selectedSections)), [allUnits, selectedSections]);
  const events = useMemo(() => allEvents.filter((event) => matchesSections(unitSection.get(event.cn) ?? "Section belum diisi", selectedSections)), [allEvents, unitSection, selectedSections]);
  const recordedInstalled = useMemo(() => parts.filter(p=>p.aktif),[parts]);
  const aktif = useMemo(() => activeUnitInstalledParts(parts,units),[parts,units]);
  const forecastParts = useMemo(() => aktif.filter(p=>isFuturePartForecast(p,kpis.today)),[aktif,kpis.today]);
  const excludedInstalled = recordedInstalled.length-aktif.length;
  const scopedKpis = {
    partAktif: aktif.length,
    bulanDepan: forecastParts.filter((part) => part.tglPlan?.slice(0,7) === nextMonthKey(kpis.today)).length,
    totalGanti: events.filter((event) => event.jenis === "GANTI KOMPONEN").length,
    unitTerdaftar: units.length,
    unitDipantau: new Set(events.filter((event) => event.jenis === "GANTI KOMPONEN").map((event) => event.cn)).size,
    unitAdaPart: new Set(aktif.map(p=>p.cn)).size,
  };
  const [chartDetail,setChartDetail]=useState<ChartDetail|null>(null);
  const masterComponents = data.components;
  const displayName = app.user.name.trim() || "Pengguna";
  const siteName = app.active?.nama || data.site.nama;
  const roleName = app.isSuperAdmin ? "superadmin" : app.sites.some(site => site.role === "admin") ? "admin" : app.user.globalRole === "viewer_all" ? "viewer_all" : "viewer";
  const validation = useMemo(() => validateData({events, units, components:masterComponents, categories:data.categories, problems:data.problems, today:kpis.today}), [events, units, masterComponents, data.categories, data.problems, kpis.today]);
  const checks = useMemo(() => validationChecks(validation), [validation]);
  const perluDicek = checks.size;
  const masterPerluDicek=validation.filter(v=>!v.event).length;
  const umurRiwayat = useMemo(() => avgLifetimeRiwayat(parts), [parts]);
  const counts = useMemo(() => countStatus(aktif), [aktif]);
  const aksi = counts.OVERDUE + counts["URGENT PREPARE"];
  const unitAksi = new Set(aktif.filter((part) => part.status === "OVERDUE" || part.status === "URGENT PREPARE").map((part) => part.cn)).size;
  const tanpaHm = aktif.filter((part) => part.hmGanti == null).length;
  const tanpaAngka = aktif.filter((part) => part.hmGanti != null && !part.tglPlan && part.status!=="OVERDUE").length;
  // Align "belum pernah dicatat" with the actual Data Master filter: any recorded event counts.
  const pernahDicatat = new Set(events.map((event) => event.cn));
  const belum = units.filter((unit) => unit.status === "Aktif" && !pernahDicatat.has(unit.cn)).length;
  const urgent = aktif
    .filter((part) => part.status === "URGENT PREPARE" || part.status === "OVERDUE")
    .sort((a, b) => (a.tglPlan ?? "").localeCompare(b.tglPlan ?? ""));
  const worst = urgent.find(p=>p.status==="OVERDUE"&&p.tglPlan)??urgent.find(p=>p.tglPlan);
  const nextKey = nextMonthKey(kpis.today);
  const next = forecastParts
    .filter((part) => part.status!=="URGENT PREPARE"&&part.tglPlan?.slice(0,7) === nextKey)
    .sort((a, b) => (a.tglPlan ?? "").localeCompare(b.tglPlan ?? ""));
  const todayYear = Number(kpis.today.slice(0, 4));
  const years = useMemo(() => {
    const found = new Set<number>([todayYear]);
    for (const part of allParts) {
      if (part.tglGanti) found.add(Number(part.tglGanti.slice(0, 4)));
      if (part.tglPlan) found.add(Number(part.tglPlan.slice(0, 4)));
    }
    return [...found].filter((item) => item > 2000 && item < 2100).sort((a, b) => a - b);
  }, [allParts, todayYear]);
  const [year, setYear] = useState(todayYear);
  const [span, setSpan] = useState<PeriodSpan>("tahun");
  const [monthNum, setMonthNum] = useState(Number(kpis.today.slice(5, 7)) || 1);
  const picked = `${year}-${String(monthNum).padStart(2, "0")}`;
  const period = span === "semua" ? "" : span === "tahun" ? String(year) : picked;
  const periodLabel = span === "semua" ? "Semua tahun" : span === "tahun" ? String(year) : monthLabel(picked);
  // Use the original computed PartRows, never rebuild lifetime from filtered history.
  // A period cohort is defined by installation/replacement date; age/status remains current.
  const periodParts = useMemo(() => parts.filter(p=>matchesPeriod(p.tglGanti,period)),[parts,period]);
  const periodActive = useMemo(() => aktif.filter(p=>matchesPeriod(p.tglGanti,period)),[aktif,period]);
  const periodEvents = useMemo(() => events.filter(e=>matchesPeriod(e.tanggal,period)),[events,period]);
  const unitTop = useMemo(() => rankAllPartRows(periodParts, p=>p.cn), [periodParts]);
  const workCategoryRank = useMemo(() => rankWorkCategoryActivities(periodEvents), [periodEvents]);
  const perKategori = useMemo(() => rankAllPartRows(periodActive, categoryOf, true), [periodActive]);
  const periodComponents = useMemo(() => {
    const names=new Set(periodParts.map(p=>p.komponen));
    return masterComponents.filter(c=>names.has(c.nama));
  },[periodParts,masterComponents]);
  const lifetimeParts=useMemo(()=>{const activeIds=new Set(periodActive.map(p=>p.id));return periodParts.filter(p=>!p.aktif||activeIds.has(p.id));},[periodParts,periodActive]);
  const lifetime = useMemo(() => lifetimeVsSpo(lifetimeParts, periodComponents, true), [lifetimeParts, periodComponents]);
  const plannedYears = allYearStatus(forecastParts, (part) => part.tglPlan);
  const installedYears = allYearStatus(aktif, (part) => part.tglGanti, true);
  const planned = yearStatus(forecastParts, year, kpis.today, (part) => part.tglPlan);
  const installed = yearStatus(aktif, year, kpis.today, (part) => part.tglGanti, true);
  const plannedNames = namesInMonth(forecastParts, picked, (part) => part.tglPlan, (part) => part.komponen);
  const installedNames = namesInMonth(aktif, picked, (part) => part.tglGanti, (part) => part.komponen, true);
  const sections = rankGroups(aktif, (part) => sectionOf(part));
  const components = rankGroups(aktif, (part) => part.komponen);
  const sectionRows = pickRanks(sections);
  const componentRows = pickRanks(components);
  const openParts=(title:string,rows:PartRow[],mode:"plan"|"install"|"lifetime"|"history"="plan",grouped=true,metric?:ChartDetail["metric"],unit?:string,cohortLabel=periodLabel)=>setChartDetail({title,description:siteName+" · "+cohortLabel,rows:partDetailRows(rows,mode),grouped,metric,unit});
  const openSchedule=(mode:"plan"|"install",key:string,name?:string)=>{
    const rows=(mode==="plan"?forecastParts:aktif).filter(p=>{const date=mode==="plan"?p.tglPlan:p.tglGanti;return date?.startsWith(key)&&(!name||(p.komponen.trim()||"Lainnya")===name);});
    const periodName=key.length===4?key:monthLabel(key);
    openParts((mode==="plan"?"Perkiraan ganti":"Part masih terpasang")+" · "+(name??periodName),rows,mode,!name,undefined,"part",periodName+" · Unit aktif");
  };
  const heroStats = 1 + (belum > 0 ? 1 : 0) + (tanpaHm > 0 ? 1 : 0) + (tanpaAngka > 0 ? 1 : 0);
  const slices = STATUS_KEYS
    .map((key) => ({ key, name: labels[key], n: counts[key] }))
    .filter((slice) => slice.n > 0);
  const berstatus = STATUS_KEYS.reduce((sum, key) => sum + counts[key], 0);
  const tanpaStatus = aktif.length - berstatus;
  const percentages=wholePercentages([...STATUS_KEYS.map(st=>counts[st]),tanpaStatus]);

  return (
    <div className="min-w-0 space-y-2 pb-3">
      <PageHeader icon={LayoutDashboard} title="Hari ini"
        description={<>{formatDate(kpis.today)} · {aktif.length.toLocaleString("id-ID")} part pada unit aktif</>}
        actions={<div aria-label="Filter Section hari ini" className="flex w-full min-w-0 items-center gap-1.5 sm:w-auto [&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0">
          <div className="min-w-0 flex-1 sm:w-56 sm:flex-none"><SectionMultiPicker value={selectedSections} options={sectionOptions(allUnits)} onChange={setSelectedSections} /></div>
          {selectedSections.length>0 ? <button type="button" className={buttonClass("secondary",{size:"iconSm"})+" shrink-0"} onClick={()=>setSelectedSections([])} title="Atur ulang Section" aria-label="Atur ulang filter Section"><RotateCcw className="size-4" aria-hidden="true"/></button>:null}
        </div>}
      />

      {setup?<SiteSetupChecklist steps={setup}/>:null}
      <BentoGrid layout="workspace" aria-label="Ringkasan operasional hari ini" className="dashboard-top">
        <div className="dashboard-priority min-w-0 lg:col-span-7">
          <section className="flex h-auto min-w-0 flex-col rounded-2xl bg-steel p-2.5 text-steel-ink sm:p-3">
        <p className="flex items-center gap-2 text-xs font-semibold text-steel-ink/80"><Activity className="h-4 w-4" aria-hidden="true" /> Prioritas part</p>
        <p className="mt-1 text-balance text-[15px] font-bold leading-snug sm:text-lg lg:text-xl">
          {aksi === 0
            ? "0 part prioritas segera."
            : `${aksi.toLocaleString("id-ID")} part · ${unitAksi.toLocaleString("id-ID")} unit`}
        </p>
        <p className="mt-0.5 text-xs font-semibold text-steel-ink/85">{counts.OVERDUE.toLocaleString("id-ID")} part perlu diganti · {counts["URGENT PREPARE"].toLocaleString("id-ID")} part segera disiapkan
        </p>
        {counts["CEK HM"]>0?<Link to="/monitoring" search={{status:"CEK HM",scope:"unit-aktif",section:selectedSections.join(",")||undefined}} className="mt-1 inline-flex w-fit text-xs font-semibold underline decoration-steel-ink/50 underline-offset-2">{counts["CEK HM"].toLocaleString("id-ID")} part perlu cek HM</Link>:null}
        {worst?.tglPlan ? (
          <p className="mt-1 max-w-xl break-words text-xs leading-relaxed text-steel-ink/85 sm:text-sm">
            {worst.status==="OVERDUE" ? partTargetDateLabel(worst)+":" : daysFrom(kpis.today,worst.tglPlan)<0?"Perkiraan ganti lewat:":"Perkiraan ganti terdekat:"}{" "}
            <Link to="/unit/$cn" params={{ cn: worst.cn }} className={`${inlineTouchLinkClass} break-all font-mono underline decoration-steel/40`}>
              {worst.cn}
            </Link>{" "}
            {worst.komponen}, <span className="whitespace-nowrap">{relativeDay(daysFrom(kpis.today, worst.tglPlan))}</span>.
          </p>
        ) : null}
        <div className={`dashboard-hero-stats mt-1.5 grid min-w-0 items-stretch gap-2 border-t border-white/20 pt-2.5 ${heroStats === 3 ? "grid-cols-3" : heroStats === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2"} [&>*]:min-w-0`}>
          <div className="flex h-full min-w-0 flex-col rounded-xl bg-white/10 px-2.5 py-1.5">
            <p className="min-h-7 break-words text-[11px] leading-tight text-steel-ink/75">Perkiraan ganti {kpis.bulanDepanLabel}</p>
            <p className="mt-auto break-words pt-1 text-lg font-bold leading-tight tabular-nums">{scopedKpis.bulanDepan.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">part</small></p>
          </div>
          {belum > 0 ? (
            <Link to="/master" search={{ catatan: "belum", section:selectedSections.join(",")||undefined }} className="flex h-full min-w-0 flex-col rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/15">
              <p className="min-h-7 break-words text-[11px] leading-tight text-steel-ink/75">Unit belum dicatat</p>
              <p className="mt-auto break-words pt-1 text-lg font-bold leading-tight tabular-nums">{belum.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">unit aktif</small></p>
            </Link>
          ) : null}
          {tanpaHm > 0 ? (
            <Link to="/monitoring" search={{ status: "hm", scope:"unit-aktif", section:selectedSections.join(",")||undefined }} className="flex h-full min-w-0 flex-col rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/15">
              <p className="min-h-7 break-words text-[11px] leading-tight text-steel-ink/75">HM ganti kosong</p>
              <p className="mt-auto break-words pt-1 text-lg font-bold leading-tight tabular-nums">{tanpaHm.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">part</small></p>
            </Link>
          ) : null}
          {tanpaAngka > 0 ? (
            <Link to="/monitoring" search={{status:"belum",scope:"unit-aktif",section:selectedSections.join(",")||undefined}} title="HM ganti ada, tetapi target umur part atau rata-rata HM/hari belum lengkap" className="flex h-full min-w-0 flex-col rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/15">
              <p className="min-h-7 break-words text-[11px] leading-tight text-steel-ink/75">Estimasi belum tersedia</p>
              <p className="mt-auto break-words pt-1 text-lg font-bold leading-tight tabular-nums">{tanpaAngka.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">part belum bisa dijadwalkan</small></p>
            </Link>
          ) : null}
        </div>
      </section>
        </div>
        <div className="dashboard-quick flex min-w-0 flex-col gap-2 lg:col-span-5">
          <SectionCard title="Selamat datang" className="hidden h-auto shrink-0 lg:block" actions={<RoleBadge role={roleName} />}>
            <div className="flex min-w-0 items-center gap-2">
              <UserAvatar image={app.user.image} name={displayName} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold leading-tight text-ink" title={displayName}>{displayName}</p>
                <p className="mt-0.5 truncate text-xs text-muted" title={siteName}>{siteName}</p>
              </div>
              <WelcomeClock />
            </div>
          </SectionCard>
          <section className="dashboard-quick-metrics grid min-h-0 min-w-0 grid-cols-2 items-stretch gap-2 [&>*]:h-full" aria-label="Ringkasan cepat">
        <a href="#catatan-dicek" className={kpiCardClass({ interactive: true, className: QUICK })}>
          <KpiCardContent icon={ClipboardCheck} tone={perluDicek?"prepare":"ok"} label="Catatan perlu dicek" value={perluDicek.toLocaleString("id-ID")} unit="catatan" />
        </a>
        <a href="#catatan-dicek" className={kpiCardClass({ interactive: true, className: QUICK })}>
          <KpiCardContent icon={AlertTriangle} tone={masterPerluDicek?"prepare":"ok"} label="Master perlu dicek" value={masterPerluDicek.toLocaleString("id-ID")} unit="unit" />
        </a>
      </section>
        </div>

      <div className="dashboard-action-heading flex min-w-0 flex-wrap items-end justify-between gap-2 lg:col-span-12">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><ListChecks className="h-4 w-4 text-steel" aria-hidden="true" />Tindak lanjut</h2>
          <p className="mt-0.5 break-words text-xs text-muted">Prioritas dan estimasi ganti.</p>
        </div>
        <Link to="/monitoring" search={{section:selectedSections.join(",")||undefined,scope:"unit-aktif"}} aria-label="Lihat daftar part" className={buttonClass("secondary", { size: "sm", className: "shrink-0" })}>Lihat daftar part <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" /></Link>
      </div>
      <section aria-label="Tindak lanjut operasional" className={`dashboard-actions grid min-w-0 items-start gap-2 lg:col-span-12 lg:gap-2 ${urgent.length&&next.length?"lg:grid-cols-2":"lg:grid-cols-1"}`}>
  {urgent.length>0||next.length===0?<div className="min-w-0">
        <PartList
          title="Prioritas segera"
          empty="Tidak ada part prioritas."
          rows={urgent.slice(0, 4)}
          today={kpis.today}
          href="/monitoring"
          search={{ status: "aksi", scope:"unit-aktif", section:selectedSections.join(",")||undefined }}
          more={Math.max(0, urgent.length - 4)}
          wide={next.length===0}
        />
  </div>:null}
  {next.length>0?<div className="min-w-0">
        <PartList
          title={`Perkiraan ${kpis.bulanDepanLabel} | selain prioritas`}
          empty="Tidak ada part lain pada perkiraan bulan depan."
          rows={next.slice(0, 4)}
          today={kpis.today}
          href="/monitoring"
          search={{ month: nextKey, status:"non-prioritas", scope:"jadwal-mendatang", section:selectedSections.join(",")||undefined }}
          more={Math.max(0, next.length - 4)}
          wide={urgent.length===0}
        />
        </div>:null}
</section>
      </BentoGrid>

      <section aria-label="Kondisi aset dan statistik" className="min-w-0 space-y-2">
        <div className="min-w-0">
          <section aria-labelledby="status-summary-title" className="flex min-w-0 flex-col gap-2">
        <div>
          <h2 id="status-summary-title" className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><ChartNoAxesCombined className="h-4 w-4 text-steel" aria-hidden="true" />Status part | Saat ini</h2>
          <p className="mt-0.5 text-xs text-muted">Dasar 100%: semua {aktif.length.toLocaleString("id-ID")} part pada unit aktif di Section terpilih. {berstatus.toLocaleString("id-ID")} berstatus{tanpaStatus > 0 ? <> · <Link to="/monitoring" search={{status:"data",scope:"unit-aktif",section:selectedSections.join(",")||undefined}} title={DATA_INCOMPLETE_HELP} className="font-semibold text-steel underline-offset-2 hover:underline">{tanpaStatus.toLocaleString("id-ID")} part datanya belum lengkap</Link></> : null}.</p>
        </div>
        <ul className="dashboard-status-grid">
          {STATUS_KEYS.map((status,idx) => (
            <li key={status} className="min-w-0">
              <Link
                to="/monitoring"
                search={{ status, scope:"unit-aktif", section:selectedSections.join(",")||undefined }}
                aria-label={`${labels[status]}: ${counts[status].toLocaleString("id-ID")} part, ${percentages[idx]+"%"} dari part pada unit aktif`}
                className="ui-interactive flex h-full min-w-0 flex-col gap-1 rounded-2xl border border-line bg-card p-2.5 transition-colors sm:p-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <StatusTile status={status} />
                  <span className="min-w-0 break-words text-xs font-semibold leading-tight text-ink [hyphens:none] sm:text-[13px]" title={labels[status]}>{labels[status]}</span>
                </span>
                <span className="mt-auto flex items-baseline justify-between gap-2 pt-0.5">
                  <span className={`min-w-0 break-words text-lg font-bold leading-none tabular-nums sm:text-xl ${SLICE_NUM[status]}`}>{counts[status].toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">part</small></span>
                  <span className="shrink-0 text-[11px] font-medium tabular-nums text-muted sm:text-xs" title={`${percentages[idx]+"%"} dari part pada unit aktif`}>{percentages[idx]+"%"}</span>
                </span>
              </Link>
            </li>
          ))}
          <li className="min-w-0">
            <Link to="/monitoring" search={{status:"data",scope:"unit-aktif",section:selectedSections.join(",")||undefined}} className="ui-interactive flex h-full min-w-0 flex-col gap-1 rounded-2xl border border-line bg-card p-2.5 sm:p-3" title={DATA_INCOMPLETE_HELP}>
              <span className="flex min-w-0 items-center gap-1.5"><AlertTriangle className="size-5 shrink-0 text-amber"/><span className="min-w-0 break-words text-xs font-semibold sm:text-[13px]">Data belum lengkap</span></span>
              <span className="mt-auto flex items-baseline justify-between gap-2 pt-0.5"><span className="text-lg font-bold tabular-nums">{tanpaStatus.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">part</small></span><span className="text-xs tabular-nums text-muted">{percentages[5]}%</span></span>
            </Link>
          </li>
        </ul>
        {slices.length === 0 ? <EmptyState compact message={aktif.length?"Status belum dapat dihitung. Periksa HM saat ganti, target HM, dan HM/hari.":"Belum ada part pada unit aktif."} /> : null}
      </section>
        </div>
        <div className="flex min-w-0 flex-col">
          <div className="mb-2">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><ChartColumnIncreasing className="h-4 w-4 text-steel" aria-hidden="true" />Ringkasan unit dan riwayat</h2>
            <p className="mt-0.5 text-xs text-muted"></p>
          </div>
          <BentoGrid role="group" aria-label="Statistik operasional">
        <MiniStat icon={PackageCheck} label="Part pada unit aktif" value={scopedKpis.partAktif.toLocaleString("id-ID")} unit="part" hint={`di ${scopedKpis.unitAdaPart.toLocaleString("id-ID")} unit`} />
        <MiniStat icon={ClipboardList} label="Catatan ganti part" value={scopedKpis.totalGanti.toLocaleString("id-ID")} unit="catatan" hint="seluruh riwayat · bukan jumlah service" />
        <MiniStat icon={Truck} label="Unit terdaftar" value={scopedKpis.unitTerdaftar.toLocaleString("id-ID")} unit="unit" hint={`${scopedKpis.unitDipantau.toLocaleString("id-ID")} unit pernah ganti part`} />
        <MiniStat icon={Timer} label="Rata-rata umur saat ganti" value={umurRiwayat == null ? "-" : formatHm(umurRiwayat)} unit="HM" hint="Riwayat dengan HM valid" />
      </BentoGrid>
        </div>
        {excludedInstalled>0?<p className="text-xs text-muted">{excludedInstalled.toLocaleString("id-ID")} part terakhir tercatat di luar unit aktif; tetap tersedia di <Link to="/monitoring" search={{scope:"semua-unit",section:selectedSections.join(",")||undefined}} className="font-semibold text-steel underline-offset-2 hover:underline">Daftar part</Link>, tidak dihitung dalam prioritas dan perkiraan.</p>:null}
      </section>

      <section aria-label="Tindak lanjut menurut Section dan jenis part" className="min-w-0 space-y-2">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><AlertTriangle className="h-4 w-4 text-steel" aria-hidden="true" />Tindak lanjut | Saat ini</h2>
          <p className="mt-0.5 break-words text-xs text-muted">Unit aktif · seluruh pemasangan.</p>
        </div>
        <section className="grid min-w-0 items-start gap-2 md:grid-cols-2 lg:gap-2">
  <div className="min-w-0">
        <RankCard
          title="Tindak lanjut per Section"
          nameLabel="Section"
          note="6 teratas · pilih baris untuk rincian status."
          rows={sectionRows} labels={labels}
          empty="Belum ada part terpasang."
          onPick={name=>openParts("Section · "+name,aktif.filter(p=>sectionOf(p)===name),"plan",true,undefined,"part","Saat ini · Unit aktif")}
        />
  </div>
  <div className="min-w-0">
        <RankCard
          title="Tindak lanjut per jenis part"
          nameLabel="Jenis part"
          note="6 teratas · pilih baris untuk rincian status."
          rows={componentRows} labels={labels}
          empty="Belum ada part terpasang."
          onPick={name=>openParts("Part · "+name,aktif.filter(p=>(p.komponen.trim()||"Belum diisi")===name),"plan",false,undefined,"part","Saat ini · Unit aktif")}
        />
        </div>
</section>
      </section>

      <OperationalKpiPanel units={units} events={events} allEvents={allEvents} components={masterComponents} today={kpis.today} sources={operational} selectedSections={selectedSections} />
      <RepeatBreakdownDashboard units={units} events={events} today={kpis.today} workspace={pica} />
      <PostServicePanel units={units} events={events} components={masterComponents} today={kpis.today} workspace={post} dashboard />
      <SectionUnitPanel units={units} events={events} parts={parts} />

      <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><History className="h-4 w-4 text-steel" aria-hidden="true" />Pemeriksaan dan catatan terakhir</h2>
        </div>

      </div>
      <section aria-label="Riwayat dan pemeriksaan catatan" className="grid min-w-0 items-start gap-2 grid-cols-1">
        <DataValidationPanel rows={validation} events={events} units={units} />
        <div className="min-w-0">
          <RecentInputs events={events} checks={checks} />
        </div>
      </section>

      <section aria-label="Grafik periode" className="min-w-0 space-y-2">
        <div className="grid min-w-0 gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,31rem)] lg:items-center lg:gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><CalendarRange className="h-4 w-4 text-steel" aria-hidden="true" />Grafik periode | {periodLabel}</h2>
            <p className="mt-1 break-words text-xs text-muted">Filter ini hanya untuk grafik dan riwayat di bawah.</p>
          </div>
          <PeriodPicker
            years={years}
            year={year}
            span={span}
            monthNum={monthNum}
            onYear={setYear}
            onSpan={setSpan}
            onMonth={setMonthNum}
          />
        </div>
        <div className="grid min-w-0 items-start gap-2 lg:grid-cols-2">
        <Panel compact icon={CalendarRange}
          title={span === "semua" ? "Perkiraan ganti · Semua tahun" : span === "tahun" ? `Perkiraan ganti · ${year}` : `Perkiraan ganti · ${monthLabel(picked)}`}
          note="Unit aktif · perkiraan setelah hari ini."
        >
          {span === "semua" ? (
            <StatusBars labels={labels} months={plannedYears} onPick={i=>openSchedule("plan",String(plannedYears[i].year))} />
          ) : span === "tahun" ? (
            <StatusBars labels={labels} months={planned} onPick={i=>openSchedule("plan",planned[i].month)} />
          ) : (
            <NameBars labels={labels} rows={plannedNames} onPick={name=>openSchedule("plan",picked,name)} empty="0 jadwal ganti bulan ini." />
          )}
          {span === "bulan" ? (
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
              <span className="min-w-0 text-xs text-muted">Perkiraan ganti {monthLabel(picked)}.</span>
              <Link to="/monitoring" search={{ month: picked, scope:"jadwal-mendatang", section:selectedSections.join(",")||undefined }} aria-label={`Buka daftar jadwal ${monthLabel(picked)}`} className={`${btnSecondary} w-auto shrink-0 justify-center px-3`}>
                Lihat daftar
              </Link>
            </div>
          ) : (
            <p className="mt-auto flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] text-muted"><span>Ketuk batang untuk rincian part.</span><span className="font-semibold tabular-nums text-ink">{(span === "semua" ? plannedYears : planned).reduce((n,r)=>n+r.total,0).toLocaleString("id-ID")} part</span></p>
          )}
        </Panel>
        <Panel compact icon={PackageCheck}
          title={span === "semua" ? "Part masih terpasang · Semua tahun" : span === "tahun" ? `Part masih terpasang · ${year}` : `Part masih terpasang · ${monthLabel(picked)}`}
          note="Unit aktif · tanggal pemasangan · termasuk data belum lengkap."
        >
          {span === "semua" ? (
            <StatusBars labels={labels} months={installedYears} onPick={i=>openSchedule("install",String(installedYears[i].year))} />
          ) : span === "tahun" ? (
            <StatusBars labels={labels} months={installed} onPick={i=>openSchedule("install",installed[i].month)} />
          ) : (
            <NameBars labels={labels} rows={installedNames} onPick={name=>openSchedule("install",picked,name)} empty="0 pemasangan bulan ini." />
          )}
          {span === "bulan" ? (
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
              <span className="min-w-0 text-xs text-muted">Masih terpasang sejak {monthLabel(picked)}.</span>
              <Link to="/monitoring" search={{ pasang: picked, scope:"unit-aktif", section:selectedSections.join(",")||undefined }} aria-label={`Buka part yang dipasang ${monthLabel(picked)}`} className={`${btnSecondary} w-auto shrink-0 justify-center px-3`}>
                Lihat dipasang
              </Link>
            </div>
          ) : (
            <p className="mt-auto flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] text-muted"><span>Ketuk batang untuk rincian part.</span><span className="font-semibold tabular-nums text-ink">{(span === "semua" ? installedYears : installed).reduce((n,r)=>n+r.total,0).toLocaleString("id-ID")} part</span></p>
          )}
        </Panel>
      </div>

      <section aria-label="Analisis aktivitas periode" className="min-w-0 space-y-2">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><History className="size-4 text-steel" aria-hidden="true" />Riwayat | {periodLabel}</h2>
          <Link to="/tren" className={btnSecondary+" shrink-0"}>Lihat Tren</Link>
        </div>
        <CardGrid gap="gap-2 lg:gap-2" cols="md:grid-cols-2 lg:grid-cols-3">
        <Panel compact icon={Truck} title="Penggantian part per unit" note={`5 unit teratas · ${periodLabel}.`}>
          <RankBars rows={unitTop} onPick={row=>openParts("Riwayat ganti · "+row.name,periodParts.filter(p=>p.cn===row.name),"history",true,undefined,"catatan ganti")} name="Catatan ganti" empty="Belum ada catatan ganti." mono />
        </Panel>
        <Panel compact icon={Wrench} title="Catatan pekerjaan per kategori" note={`5 teratas · ${periodLabel} · baris ganti part/HM berpekerjaan, bukan jumlah service.`}>
          <RankBars rows={workCategoryRank.rows} onPick={row=>setChartDetail({title:"Kategori · "+row.name,description:siteName+" · "+periodLabel+" · jumlah catatan (bukan service/kunjungan)",rows:workCategoryDetailRows(workCategoryRank.byName.get(row.name)??[]),grouped:true,groupLabel:"Jenis pekerjaan",unit:"catatan pekerjaan"})} name="Catatan pekerjaan" empty="Belum ada catatan pekerjaan." />
        </Panel>
        <div className="min-w-0 md:col-span-2 lg:col-span-1">
          <Panel compact icon={Layers3} title="Part terpasang per kategori unit" note={`Unit aktif · dipasang ${periodLabel}.`}>
            <RankBars rows={perKategori} onPick={row=>openParts("Kategori unit · "+row.name,periodActive.filter(p=>categoryOf(p)===row.name),"install")} name="Part terpasang" empty="Belum ada part terpasang." />
          </Panel>
        </div>
      </CardGrid>
      </section>

      <section aria-label="Analisis umur part" className="min-w-0 space-y-2">
        <Panel compact icon={Timer} title="Rata-rata umur part vs target" note={`Dipasang ${periodLabel} · umur aktual: unit aktif · target HM Master saat ini.`}>
        <LifetimeBars rows={lifetime} onPick={(row,series)=>openParts(row.komponen+" · "+(series==="riwayat"?"Umur hingga diganti":"Umur part terpasang"),lifetimeParts.filter(p=>p.komponen===row.komponen&&(series==="riwayat"?p.lifetimeRiwayat!=null&&p.lifetimeRiwayat>=0:p.aktif&&p.aktual!=null&&p.aktual>=0)),"lifetime",false,{label:"Rata-rata umur",value:row[series]==null?"—":formatAvg(row[series]!)+" HM"})} />
      </Panel>
      </section>
      </section>

      <ChartDetailPopup detail={chartDetail} onClose={()=>setChartDetail(null)} />
    </div>
  );
}

function nextMonthKey(today: string): string {
  const [year, month] = today.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + 1, 1));
  return date.toISOString().slice(0, 7);
}

/** Adds the stack total so small months/names still show a readable number next to a thin bar. */
function withTotals<T extends PeriodStatusCounts>(rows: T[]): (T & { total: number })[] {
  return rows.map((row) => ({ ...row, total: row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE+row["CEK HM"]+row.unclassified }));
}

/** Button text for the keyboard path under a stacked status chart: period/category, total, then the status split. */
function statusDetailLabel(label: string, row: PeriodStatusCounts, labels: Record<StatusName, string>): string {
  const total = row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE+row["CEK HM"]+row.unclassified;
  const split = STATUS_KEYS
    .map((key) => `${labels[key]} ${row[key].toLocaleString("id-ID")} part`)
    .join(", ");
  return `${label} — ${total.toLocaleString("id-ID")} part (${split}${row.unclassified?`, Data belum lengkap ${row.unclassified.toLocaleString("id-ID")} part`:""})`;
}

const statusColors: Record<StatusName, string> = {AMAN:"var(--color-s-aman)", "PREPARE PART":"var(--color-s-prepare)", "URGENT PREPARE":"var(--color-s-urgent)", "CEK HM":"var(--color-s-cekhm)", OVERDUE:"var(--color-s-overdue)"};
function statusSeries(rows: PeriodStatusCounts[], labels: Record<StatusName, string>): ChartSeries[] {
  const known=STATUS_KEYS.map(key => ({label:labels[key],values:rows.map(row=>row[key]),color:statusColors[key],striped:key==="URGENT PREPARE"}));
  return rows.some(row=>row.unclassified>0)?[...known,{label:"Data belum lengkap",values:rows.map(row=>row.unclassified),color:"var(--color-muted)",striped:false}]:known;
}
function StatusBars({ months,onPick,labels }: { months: ({ label: string } & PeriodStatusCounts)[]; onPick:(index:number)=>void; labels: Record<StatusName, string> }) {
  if (!months.some((row) => row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE+row["CEK HM"]+row.unclassified > 0)) {
    return <EmptyState compact message="0 part periode ini." />;
  }
  return (
    <>
    <FitBox>{width => <AnalyticsChart label="Status part per periode" labels={months.map(row=>row.label)} series={statusSeries(months,labels)} totals={withTotals(months).map(row=>row.total)} stacked unit="part" className={width<640?"h-56":"h-52"} onPick={onPick} />}</FitBox>
    <p className="text-[11px] text-muted">Satuan grafik: part</p>
    <StatusLegend labels={labels} unclassified={months.some(r=>r.unclassified>0)} />
    <ChartDetailList items={months.map((row, index) => ({ key: `${row.label}-${index}`, label: statusDetailLabel(row.label, row, labels), onPick: () => onPick(index) }))} />
    </>
  );
}

function NameBars({ rows, empty,onPick,labels }: { rows: NameStatus[]; empty: string; onPick:(name:string)=>void; labels: Record<StatusName, string> }) {
  const shown = rows;
  if (shown.length === 0) return <EmptyState compact message={empty} />;
  return (
    <>
    <FitBox>{width => {
      const {lines}=wrapAxis(width,shown.map(row=>row.name));
      return <AnalyticsChart label="Status part per kategori" labels={shown.map(row=>row.name)} series={statusSeries(shown,labels)} totals={withTotals(shown).map(row=>row.total)} horizontal stacked maxBar={16} unit="part" style={{height:Math.max(88,shown.length*28+lines*12+48)}} onPick={index=>{if(shown[index])onPick(shown[index].name);}} />;
    }}</FitBox>
    <StatusLegend labels={labels} unclassified={rows.some(r=>r.unclassified>0)} />
    <ChartDetailList items={shown.map((row) => ({ key: row.name, label: statusDetailLabel(row.name, row, labels), onPick: () => onPick(row.name) }))} />
    </>
  );
}

/** Legend under the chart, left-aligned so it wraps in one tidy block (never centred two-row). */
function StatusLegend({ labels,unclassified }: { labels: Record<StatusName, string>;unclassified:boolean }) {
  return (
    <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted sm:text-xs" aria-label="Keterangan warna status">
      {STATUS_KEYS.map((key) => (
        <li key={key} className="inline-flex min-w-0 items-center gap-1.5">
          <StatusTile status={key} size="sm" />
          <span className="break-words">{labels[key]}</span>
        </li>
      ))}
      {unclassified?<li className="inline-flex min-w-0 items-center gap-1.5"><span className="size-3 shrink-0 rounded-sm bg-muted"/><span>Data belum lengkap</span></li>:null}
    </ul>
  );
}

function pickRanks(rows: ReturnType<typeof rankGroups>) {
  const risky = rows.filter((row) => row.attention > 0 || row.unclassified > 0);
  return (risky.length > 0 ? risky : rows).slice(0, 6);
}

/** Small stat card: label reserves two lines, value sits below it, hint on its own
 * line — label and value never touch or wrap into each other. */
function MiniStat({ label, value, unit, hint, icon: Icon }: { label: string; value: string; unit: string; hint: string; icon: LucideIcon }) {
  return (
    <div className="flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card p-2.5 sm:p-3">
      <p className="flex min-h-8 min-w-0 items-start gap-1.5">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-soft text-steel">
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span className="min-w-0 break-words text-xs font-semibold leading-tight text-muted">{label}</span>
      </p>
      <p className="mt-auto pt-1.5 text-lg font-bold leading-tight tabular-nums text-ink sm:text-xl">
        {value} {value!=="-"&&value!=="—"?<small className="text-[11px] font-medium text-muted">{unit}</small>:null}
      </p>
      <p className="mt-0.5 break-words text-[11px] leading-tight text-muted">{hint}</p>
    </div>
  );
}

/** Quick cards in the narrow right column: stack icon over text from xl so labels don't wrap. */
const QUICK = "h-full min-h-0 p-2.5 sm:min-h-0 sm:p-3 xl:flex-col xl:items-start xl:justify-center xl:gap-1.5";

function RankCard({
  title,
  nameLabel,
  note,
  rows,
  labels,
  empty,
  onPick,
}: {
  title: string;
  nameLabel: string;
  note: string;
  rows: { name: string; counts: StatusCounts; total: number; attention: number; unclassified:number }[];
  labels: Record<StatusName,string>;
  empty: string;
  onPick: (name:string)=>void;
}) {
  // One grid template for both heading and every row. No flowing status badges.
  const columns = "grid grid-cols-[minmax(0,1fr)_minmax(3.3rem,0.52fr)_minmax(3.9rem,0.44fr)_minmax(4rem,0.52fr)_0.9rem] items-center gap-x-1.5 px-2 sm:px-2.5";
  return (
    <Panel compact naturalHeight icon={AlertTriangle} title={title} note={note}>
      {rows.length === 0 ? (
        <EmptyState compact className="mt-1.5" message={empty} />
      ) : (
        <div className="mt-1.5 overflow-hidden rounded-xl border border-line">
          <div aria-hidden="true" className={`${columns} border-b border-line bg-soft py-1.5 text-[11px] font-semibold leading-tight text-muted`}>
            <span className="min-w-0 break-words">{nameLabel}</span>
            <span className="min-w-0 text-center">Tindak<br/>lanjut</span>
            <span className="min-w-0 text-center">Part<br/>terpasang</span>
            <span className="min-w-0 text-center" title={DATA_INCOMPLETE_HELP}>Data belum<br/>lengkap</span>
            <span/>
          </div>
          <ol className="divide-y divide-line">
            {rows.map((row) => (
              <li key={row.name} className="min-w-0">
                <button type="button" onClick={()=>onPick(row.name)}
                  aria-label={`Lihat detail ${row.name}: ${row.attention} part perlu tindak lanjut, ${row.total} part terpasang, ${row.unclassified} part datanya belum lengkap`}
                  title={STATUS_KEYS.map(status=>`${labels[status]}: ${row.counts[status].toLocaleString("id-ID")} part`).join(" · ")}
                  className={`${columns} min-h-9 w-full py-1.5 text-left text-xs transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-steel sm:text-[13px]`}>
                  <span className="min-w-0 truncate font-semibold leading-snug" title={row.name}>{row.name}</span>
                  <span className={`text-center font-semibold tabular-nums ${row.attention>0?"text-danger":"text-muted"}`}>{row.attention.toLocaleString("id-ID")} <small className="text-[10px] font-normal">part</small></span>
                  <span className="text-center font-semibold tabular-nums text-ink">{row.total.toLocaleString("id-ID")} <small className="text-[10px] font-normal">part</small></span>
                  <span className={`text-center tabular-nums ${row.unclassified>0?"font-semibold text-amber":"text-muted"}`}>{row.unclassified.toLocaleString("id-ID")} <small className="text-[10px] font-normal">part</small></span>
                  <ChevronRight className="size-3.5 text-muted" aria-hidden="true"/>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Panel>
  );
}

function PartList({
  title,
  empty,
  rows,
  today,
  href,
  search,
  more,
  wide=false,
}: {
  title: string;
  empty: string;
  rows: PartRow[];
  today: string;
  href: "/monitoring";
  search: { status?: "aksi" | "non-prioritas"; month?: string; section?: string; scope?:"unit-aktif"|"jadwal-mendatang" };
  more: number;
  wide?:boolean;
}) {
  const navigate = useNavigate();
  return (
    <section className="flex h-auto min-w-0 flex-col rounded-2xl border border-line bg-card">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-line px-2.5 py-1.5 sm:px-3">
        <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold"><ListChecks className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /><span className="break-words" title={title}>{title}</span></h2>
        {more > 0 || rows.length>2 ? (
          <Link to={href} search={search} aria-label={`Lihat daftar lengkap: ${title}`} className="-my-2.5 inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-1 text-[13px] font-semibold text-steel">
            <span className="lg:hidden">+{more+Math.max(0,rows.length-2)} part lagi</span><span className="hidden lg:inline">{more ? `+${more} part lagi` : "Lihat daftar"}</span>
          </Link>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <div className="flex flex-1 items-center p-2.5 sm:p-3"><EmptyState compact className="w-full" message={empty} /></div>
      ) : (
        <ul className={`dashboard-part-list grid content-start items-start gap-1.5 p-2 sm:grid-cols-2 ${wide?(rows.length===3?"lg:grid-cols-3":rows.length>=4?"lg:grid-cols-4":"lg:grid-cols-2"):"lg:grid-cols-1 xl:grid-cols-2"}`}>
          {rows.map((row) => {
            const days = row.tglPlan ? daysFrom(today, row.tglPlan) : null;
            const sisa = displaySisaHm(row, today);
            const sisaEst = displaySisaEstimasiHm(row, today);
            return (
              <li key={row.id} className="min-w-0">
                <button type="button" onClick={()=>void navigate({to:"/unit/$cn",params:{cn:row.cn}})}
                  aria-label={`Lihat unit ${row.cn}, ${row.komponen}`}
                  className="ui-interactive w-full min-w-0 rounded-xl border border-line bg-card px-2.5 py-1.5 text-left">
                  <span className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                    <span className="min-w-0 flex-1 truncate text-[13px] font-bold leading-tight text-ink" title={row.komponen}>{row.komponen}</span>
                    <StatusBadge status={row.status}/>
                  </span>
                  <span className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] leading-snug text-muted"><span className="min-w-0 flex-1 truncate" title={[row.cn,row.section].filter(Boolean).join(" · ")}><span className="font-mono font-semibold text-steel">{row.cn}</span>{row.section ? ` · ${row.section}` : ""}</span><span className="shrink-0" title={row.tglPlan?formatDate(row.tglPlan):"Tanggal target belum tersedia"}>{days==null?"Belum tersedia":relativeDay(days)}</span></span>
                  <PartChangeStamp part={row} className="mt-0.5 text-[11px]"/>
                  <span className="block text-[11px] text-muted">{partTargetDateLabel(row)} | {row.tglPlan?formatDate(row.tglPlan):"Belum tersedia"}</span>
                  <span className="mt-1 block border-t border-line pt-1"><RemainingHm inline actual={sisa} estimate={sisaEst} status={row.status} date={row.tglDasar?formatDate(row.tglDasar):undefined}/></span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function WelcomeClock(){
 const [now,setNow]=useState<Date|null>(null);
 useEffect(()=>{
   const tick=()=>setNow(new Date());
   tick();
   const timer=window.setInterval(tick,1000);
   return ()=>window.clearInterval(timer);
 },[]);
 const clock=now?deviceClock(now,{seconds:true}):null;
 return <div className="flex shrink-0 flex-col items-end gap-0.5 border-l border-line/60 pl-2.5 text-right text-[11px] text-muted" role={now?undefined:"status"} aria-label={now?undefined:"Memuat jam"} aria-busy={!now} title="Jam dan tanggal perangkat; data operasional mengikuti WITA.">
   <span className="inline-flex min-h-5 items-center gap-1.5"><Timer className="h-3.5 w-3.5 shrink-0 text-steel" aria-hidden="true"/>{clock?<><span className="text-sm font-bold tabular-nums text-ink">{clock.time}</span><span>{clock.zone}</span></>:<span className="h-4 w-[5.5rem] animate-pulse rounded bg-line/70 motion-reduce:animate-none" aria-hidden="true"/>}</span>
   <span className="inline-flex min-h-4 min-w-0 items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 shrink-0 text-steel" aria-hidden="true"/>{clock?<span className="whitespace-nowrap">{clock.date}</span>:<span className="h-3 w-24 animate-pulse rounded bg-line/70 motion-reduce:animate-none" aria-hidden="true"/>}</span>
 </div>;
}
