import { DATA_INCOMPLETE_HELP } from "@/lib/part-data-label";
import { statusLabelsFor } from "@/lib/status-label";
import { SectionUnitPanel } from "@/components/section-unit-panel";
import { RemainingHm } from "@/components/remaining-hm";
import { Activity, ArrowUpRight, CalendarDays, CalendarClock, ClipboardCheck, Layers3, LayoutDashboard, PackageCheck, ClipboardList, Truck, Timer, ChartColumnIncreasing, ChartNoAxesCombined, History, ListChecks, CalendarRange, Wrench, AlertTriangle, ChevronRight, type LucideIcon } from "lucide-react";
import { monthAxisProps } from "@/lib/chart-axis";
import { EmptyState } from "@/components/empty-state";
import { KpiCardContent } from "@/components/ui/kpi-card";
import { kpiCardClass } from "@/lib/kpi-card-style";
import { PageHeader } from "@/components/page-header";
import { useEffect, useId, useMemo, useState } from "react";
import { UserAvatar } from "@/components/profile-editor";
import { useAppContext, useSnapshot } from "@/lib/role";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { partDetailRows, type ChartDetail } from "@/lib/chart-detail";
import { WrapTick } from "@/components/excel-charts";
import { wrapAxis } from "@/lib/wrap-label";
import { FitBox } from "@/components/fit-chart";
import { PeriodPicker, type PeriodSpan } from "@/components/period-picker";
import { CardGrid, Panel, StatusPatternDefs } from "@/components/viz";
import { statusSvgFill } from "@/lib/status-style";
import { ListRow, RoleBadge, SectionCard, StatusBadge, StatusTile } from "@/components/ui";
import { btnSecondary, buttonClass, inlineTouchLinkClass } from "@/lib/button-style";
import { formatDate, formatHm } from "@/lib/format";
import {
  countStatus,
  daysFrom,
  namesInMonth,
  percent,
  rankGroups,
  relativeDay,
  yearStatus,
  allYearStatus,
  type NameStatus,
  type StatusCounts,
} from "@/lib/insights";
import { monthLabel, type PartRow, type StatusName } from "@/lib/engine";
import { avgLifetimeRiwayat, eventChecks, lifetimeVsSpo, rankAllPartRows } from "@/lib/analytics";
import { ChartDetailList, CheckList, LifetimeBars, RankBars, RecentInputs } from "@/components/excel-charts";
import { displaySisaEstimasiHm, displaySisaHm } from "@/lib/part-display";
import { SectionMultiPicker, matchesSections, sectionOf, sectionOptions } from "@/components/section-filter";
import { RotateCcw } from "lucide-react";


/** Urutan status konsisten di semua halaman: Aman, Siapkan, Segera, Update HM, Lewat. */
const STATUS_KEYS: StatusName[] = ["AMAN", "PREPARE PART", "URGENT PREPARE", "CEK HM", "OVERDUE"];

/** Batas jadwal dari setting admin site ini (default: siapkan 2 bulan, segera 1 bulan). */
function prepareBand(prepareMonths: number, urgentMonths: number): string {
  return urgentMonths < prepareMonths
    ? `jadwal >${urgentMonths} hingga ${prepareMonths} bulan lagi`
    : "Tidak ada rentang terpisah";
}
function urgentBand(urgentMonths: number): string {
  return urgentMonths === 0 ? "jatuh tempo atau lewat" : `perkiraan ≤${urgentMonths} bulan atau lewat`;
}

/** Label status membedakan waktu: Siapkan = jadwal 1–2 bulan, Segera = jadwal ≤1 bulan (default). */
function sliceLabels(thresholds: { prepareMonths: number; urgentMonths: number }): Record<StatusName, string> {
  return statusLabelsFor(thresholds.prepareMonths, thresholds.urgentMonths);
}

/** Angka status berwarna sesuai urgensi, tidak hanya badge. */
const SLICE_NUM: Record<StatusName, string> = {
  AMAN: "text-ok",
  "PREPARE PART": "text-s-prepare-ink",
  "URGENT PREPARE": "text-s-urgent",
  "CEK HM": "text-s-cekhm",
  OVERDUE: "text-danger",
};

function statusLegendIcon(status: StatusName) {
  return function LegendIcon() {
    return <StatusTile status={status} size="sm" />;
  };
}

/** shadcn chart config for the stacked status charts (legend shows swatch + icon, never colour alone). */
function statusChart(labels: Record<StatusName, string>): ChartConfig {
  return Object.fromEntries(STATUS_KEYS.map((key) => [key, { label: labels[key], icon: statusLegendIcon(key) }]));
}

export const Route = createFileRoute("/_app/")({
  component: Dashboard,
});

const reasonOf=(p:PartRow)=>p.problem.trim()||"Belum diisi";
const categoryOf=(p:PartRow)=>p.kategori.trim()||"Tanpa kategori";

function Dashboard() {
  const app = useAppContext();
  const data = useSnapshot();
  const { kpis, parts: allParts, units: allUnits, events: allEvents, thresholds } = data;
  const labels = sliceLabels(thresholds);
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const unitSection = useMemo(() => new Map(allUnits.map((u) => [u.cn, sectionOf(u)])), [allUnits]);
  const parts = useMemo(() => allParts.filter((part) => matchesSections(sectionOf(part), selectedSections)), [allParts, selectedSections]);
  const units = useMemo(() => allUnits.filter((unit) => matchesSections(sectionOf(unit), selectedSections)), [allUnits, selectedSections]);
  const events = useMemo(() => allEvents.filter((event) => matchesSections(unitSection.get(event.cn) ?? "Tanpa lokasi", selectedSections)), [allEvents, unitSection, selectedSections]);
  const scopedKpis = {
    partAktif: parts.filter((part) => part.aktif).length,
    bulanDepan: parts.filter((part) => part.aktif && part.tglPlan && part.tglPlan.slice(0, 7) === nextMonthKey(kpis.today)).length,
    totalGanti: events.filter((event) => event.jenis === "GANTI KOMPONEN").length,
    unitTerdaftar: units.length,
    unitDipantau: new Set(events.filter((event) => event.jenis === "GANTI KOMPONEN").map((event) => event.cn)).size,
    unitAdaPart: new Set(parts.filter(p=>p.aktif).map(p=>p.cn)).size,
  };
  const [chartDetail,setChartDetail]=useState<ChartDetail|null>(null);
  const masterComponents = data.components;
  const displayName = app.user.name.trim() || "Pengguna";
  const siteName = app.active?.nama || data.site.nama;
  const roleName = app.isSuperAdmin ? "superadmin" : app.sites.some(site => site.role === "admin") ? "admin" : app.user.globalRole === "viewer_all" ? "viewer_all" : "viewer";
  const checks = useMemo(() => eventChecks(events, parts, units, kpis.today), [events, parts, units, kpis.today]);
  const perluDicek = useMemo(() => [...checks.values()].filter((value) => value !== "OK").length, [checks]);
  const umurRiwayat = useMemo(() => avgLifetimeRiwayat(parts), [parts]);
  const unitTop = useMemo(() => rankAllPartRows(parts, p=>p.cn), [parts]);
  const problemTop = useMemo(() => rankAllPartRows(parts, reasonOf), [parts]);
  const perKategori = useMemo(() => rankAllPartRows(parts, categoryOf, true), [parts]);
  const lifetime = useMemo(() => lifetimeVsSpo(parts, masterComponents), [parts, masterComponents]);
  const aktif = useMemo(() => parts.filter((part) => part.aktif), [parts]);
  const counts = useMemo(() => countStatus(aktif), [aktif]);
  const aksi = counts.OVERDUE + counts["URGENT PREPARE"];
  const unitAksi = new Set(aktif.filter((part) => part.status === "OVERDUE" || part.status === "URGENT PREPARE").map((part) => part.cn)).size;
  const tanpaHm = aktif.filter((part) => part.hmGanti == null).length;
  const tanpaAngka = aktif.filter((part) => part.hmGanti != null && !part.tglPlan).length;
  // Align "belum pernah dicatat" with the actual Data Master filter: any recorded event counts.
  const pernahDicatat = new Set(events.map((event) => event.cn));
  const belum = units.filter((unit) => unit.status === "Aktif" && !pernahDicatat.has(unit.cn)).length;
  const urgent = aktif
    .filter((part) => part.status === "URGENT PREPARE" || part.status === "OVERDUE")
    .sort((a, b) => (a.tglPlan ?? "").localeCompare(b.tglPlan ?? ""));
  const worst = urgent.find(p=>p.tglPlan);
  const nextKey = nextMonthKey(kpis.today);
  const next = aktif
    .filter((part) => part.tglPlan && part.tglPlan.slice(0, 7) === nextKey)
    .sort((a, b) => (a.tglPlan ?? "").localeCompare(b.tglPlan ?? ""));
  const todayYear = Number(kpis.today.slice(0, 4));
  const years = useMemo(() => {
    const found = new Set<number>([todayYear]);
    for (const part of parts) {
      if (part.tglGanti) found.add(Number(part.tglGanti.slice(0, 4)));
      if (part.tglPlan) found.add(Number(part.tglPlan.slice(0, 4)));
    }
    return [...found].filter((item) => item > 2000 && item < 2100).sort((a, b) => a - b);
  }, [parts, todayYear]);
  const [year, setYear] = useState(todayYear);
  const [span, setSpan] = useState<PeriodSpan>("tahun");
  const [monthNum, setMonthNum] = useState(Number(kpis.today.slice(5, 7)) || 1);
  const picked = `${year}-${String(monthNum).padStart(2, "0")}`;
  const plannedYears = allYearStatus(parts, (part) => part.tglPlan);
  const installedYears = allYearStatus(parts, (part) => part.tglGanti);
  const planned = yearStatus(parts, year, kpis.today, (part) => part.tglPlan);
  const installed = yearStatus(parts, year, kpis.today, (part) => part.tglGanti);
  const plannedNames = namesInMonth(parts, picked, (part) => part.tglPlan, (part) => part.komponen);
  const installedNames = namesInMonth(parts, picked, (part) => part.tglGanti, (part) => part.komponen);
  const outsidePlan = parts.filter((part) => part.aktif && part.status != null && part.tglPlan && Number(part.tglPlan.slice(0, 4)) !== year).length;
  const outsideInstall = parts.filter((part) => part.aktif && part.status != null && Number(part.tglGanti.slice(0, 4)) !== year).length;
  const sections = rankGroups(parts, (part) => part.section || part.site || "Tanpa lokasi");
  const components = rankGroups(parts, (part) => part.komponen);
  const sectionRows = pickRanks(sections);
  const componentRows = pickRanks(components);
  const openParts=(title:string,rows:PartRow[],mode:"plan"|"install"|"lifetime"|"history"="plan",grouped=true,metric?:ChartDetail["metric"],unit?:string)=>setChartDetail({title,description:siteName,rows:partDetailRows(rows,mode),grouped,metric,unit});
  const openSchedule=(mode:"plan"|"install",key:string,name?:string)=>{
    const rows=parts.filter(p=>{const date=mode==="plan"?p.tglPlan:p.tglGanti;return p.aktif&&p.status&&date?.startsWith(key)&&(!name||(p.komponen.trim()||"Lainnya")===name);});
    openParts((mode==="plan"?"Perkiraan ganti":"Part masih terpasang")+" · "+(name??(key.length===4?key:monthLabel(key))),rows,mode,!name);
  };
  const heroStats = 1 + (belum > 0 ? 1 : 0) + (tanpaHm > 0 ? 1 : 0) + (tanpaAngka > 0 ? 1 : 0);
  const slices = STATUS_KEYS
    .map((key) => ({ key, name: labels[key], n: counts[key] }))
    .filter((slice) => slice.n > 0);
  const berstatus = STATUS_KEYS.reduce((sum, key) => sum + counts[key], 0);
  const tanpaStatus = aktif.length - berstatus;

  return (
    <div className="min-w-0 space-y-2 pb-3">
      <PageHeader icon={LayoutDashboard} title="Hari ini"
        description={<>{formatDate(kpis.today)} · {aktif.length.toLocaleString("id-ID")} part terpasang</>}
        actions={<div aria-label="Filter bagian hari ini" className="flex w-full min-w-0 items-center gap-1.5 sm:w-auto [&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0">
          <div className="min-w-0 flex-1 sm:w-56 sm:flex-none"><SectionMultiPicker value={selectedSections} options={sectionOptions(allUnits)} onChange={setSelectedSections} /></div>
          {selectedSections.length>0 ? <button type="button" className={buttonClass("secondary",{size:"iconSm"})+" shrink-0"} onClick={()=>setSelectedSections([])} title="Atur ulang bagian" aria-label="Atur ulang filter bagian"><RotateCcw className="size-4" aria-hidden="true"/></button>:null}
        </div>}
      />

      <section aria-label="Ringkasan operasional hari ini" className="dashboard-top grid min-w-0 items-stretch gap-2 lg:grid-cols-12 lg:gap-2">
        <div className="dashboard-priority min-w-0 lg:col-span-7 lg:h-full">
          <section className="flex h-full min-w-0 flex-col rounded-2xl bg-steel p-2.5 text-steel-ink sm:p-3">
        <p className="flex items-center gap-2 text-xs font-semibold text-steel-ink/80"><Activity className="h-4 w-4" aria-hidden="true" /> Part prioritas segera</p>
        <p className="mt-1 text-balance text-[15px] font-bold leading-snug sm:text-lg lg:text-xl">
          {aksi === 0
            ? "0 part prioritas segera."
            : `${aksi.toLocaleString("id-ID")} part · ${unitAksi.toLocaleString("id-ID")} unit`}
        </p>
        <p className="mt-0.5 text-xs font-semibold text-steel-ink/85">{counts.OVERDUE.toLocaleString("id-ID")} part perlu diganti · {counts["URGENT PREPARE"].toLocaleString("id-ID")} part segera disiapkan ({urgentBand(thresholds.urgentMonths)})
        </p>
        {worst?.tglPlan ? (
          <p className="mt-1 max-w-xl break-words text-xs leading-relaxed text-steel-ink/85 sm:text-sm">
            {daysFrom(kpis.today, worst.tglPlan) < 0 ? "Perkiraan ganti paling lewat:" : "Perkiraan ganti terdekat:"}{" "}
            <Link to="/unit/$cn" params={{ cn: worst.cn }} className={`${inlineTouchLinkClass} break-all font-mono underline decoration-steel/40`}>
              {worst.cn}
            </Link>{" "}
            {worst.komponen}, <span className="whitespace-nowrap">{relativeDay(daysFrom(kpis.today, worst.tglPlan))}</span>.
          </p>
        ) : null}
        <div className={`dashboard-hero-stats mt-auto grid min-w-0 items-stretch gap-2 border-t border-white/20 pt-2.5 ${heroStats === 3 ? "grid-cols-3" : heroStats === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2"} [&>*]:min-w-0`}>
          <div className="flex h-full min-w-0 flex-col rounded-xl bg-white/10 px-2.5 py-1.5">
            <p className="min-h-7 break-words text-[11px] leading-tight text-steel-ink/75">Perkiraan ganti {kpis.bulanDepanLabel}</p>
            <p className="mt-auto break-words pt-1 text-lg font-bold leading-tight tabular-nums">{scopedKpis.bulanDepan.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">part</small></p>
          </div>
          {belum > 0 ? (
            <Link to="/master" search={{ catatan: "belum", section:selectedSections.join(",")||undefined }} className="flex h-full min-w-0 flex-col rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/15">
              <p className="min-h-7 break-words text-[11px] leading-tight text-steel-ink/75">Unit aktif tanpa catatan</p>
              <p className="mt-auto break-words pt-1 text-lg font-bold leading-tight tabular-nums">{belum.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">unit aktif</small></p>
            </Link>
          ) : null}
          {tanpaHm > 0 ? (
            <Link to="/monitoring" search={{ status: "hm", section:selectedSections.join(",")||undefined }} className="flex h-full min-w-0 flex-col rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/15">
              <p className="min-h-7 break-words text-[11px] leading-tight text-steel-ink/75">HM saat ganti belum diisi</p>
              <p className="mt-auto break-words pt-1 text-lg font-bold leading-tight tabular-nums">{tanpaHm.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">part</small></p>
            </Link>
          ) : null}
          {tanpaAngka > 0 ? (
            <Link to="/monitoring" search={{status:"belum",section:selectedSections.join(",")||undefined}} title="HM ganti ada, tetapi target umur part atau rata-rata HM/hari belum lengkap" className="flex h-full min-w-0 flex-col rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/15">
              <p className="min-h-7 break-words text-[11px] leading-tight text-steel-ink/75">Target HM / HM per hari belum lengkap</p>
              <p className="mt-auto break-words pt-1 text-lg font-bold leading-tight tabular-nums">{tanpaAngka.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">part belum bisa dijadwalkan</small></p>
            </Link>
          ) : null}
        </div>
      </section>
        </div>
        <div className="dashboard-quick flex h-full min-w-0 flex-col gap-2 lg:col-span-5">
          <SectionCard title="Selamat datang" className="hidden h-auto shrink-0 lg:block" actions={<RoleBadge role={roleName} />}>
            <div className="flex min-w-0 items-center gap-2">
              <UserAvatar image={app.user.image} name={displayName} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold leading-tight text-ink" title={displayName}>{displayName}</p>
                <p className="mt-0.5 break-words text-xs text-muted" title={siteName}>{siteName}</p>
              </div>
              <WelcomeClock />
            </div>
          </SectionCard>
          <section className="grid min-h-0 min-w-0 flex-1 grid-cols-3 items-stretch gap-2 [&>*]:h-full" aria-label="Ringkasan cepat">
        {perluDicek > 0 ? (
          <a href="#catatan-dicek" className={kpiCardClass({ interactive: true, className: QUICK })} aria-label={`${perluDicek} catatan data perlu diperiksa isinya, lihat detail`}>
            <KpiCardContent icon={ClipboardCheck} tone="prepare" label="Catatan perlu diperiksa" value={perluDicek.toLocaleString("id-ID")} unit="catatan" />
          </a>
        ) : (
          <div className={kpiCardClass({ className: QUICK })} aria-label="Semua catatan data OK">
            <KpiCardContent icon={ClipboardCheck} tone="ok" label="Catatan perlu diperiksa" value="0" unit="catatan" />
          </div>
        )}
        <Link to="/monitoring" search={{ status: "CEK HM", section:selectedSections.join(",")||undefined }} className={kpiCardClass({ interactive: true, className: QUICK })}>
          <KpiCardContent icon={Timer} tone="hm" label="Update HM" value={counts["CEK HM"].toLocaleString("id-ID")} unit="part" />
        </Link>
        <Link to="/monitoring" search={{ status: "PREPARE PART", section:selectedSections.join(",")||undefined }} className={kpiCardClass({ interactive: true, className: QUICK })}>
          <KpiCardContent icon={CalendarClock} tone="prepare" label="Siapkan part" hint={prepareBand(thresholds.prepareMonths, thresholds.urgentMonths)} value={counts["PREPARE PART"].toLocaleString("id-ID")} unit="part" />
        </Link>
      </section>
        </div>

      <div className="dashboard-action-heading flex min-w-0 flex-wrap items-end justify-between gap-2 lg:col-span-12">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><ListChecks className="h-4 w-4 text-steel" aria-hidden="true" />Tindak lanjut</h2>
          <p className="mt-0.5 break-words text-xs text-muted">Prioritas penggantian dan perkiraan ganti bulan depan.</p>
        </div>
        <Link to="/monitoring" aria-label="Lihat daftar part" className={buttonClass("secondary", { size: "sm", className: "shrink-0" })}>Lihat daftar part <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" /></Link>
      </div>
      <section aria-label="Tindak lanjut operasional" className="dashboard-actions grid min-w-0 items-start gap-2 lg:col-span-12 lg:grid-cols-2 lg:gap-2">
  <div className="min-w-0">
        <PartList
          title="Prioritas segera"
          empty="Tidak ada part yang perlu segera disiapkan atau diganti."
          rows={urgent.slice(0, 4)}
          today={kpis.today}
          href="/monitoring"
          search={{ status: "aksi", section:selectedSections.join(",")||undefined }}
          more={Math.max(0, urgent.length - 4)}
        />
  </div>
  <div className="min-w-0">
        <PartList
          title={`Perkiraan ganti ${kpis.bulanDepanLabel}`}
          empty="Tidak ada perkiraan ganti bulan depan."
          rows={next.slice(0, 4)}
          today={kpis.today}
          href="/monitoring"
          search={{ month: nextKey, section:selectedSections.join(",")||undefined }}
          more={Math.max(0, next.length - 4)}
        />
        </div>
</section>
      </section>

      <section aria-label="Kondisi aset dan statistik" className="min-w-0 space-y-2">
        <div className="min-w-0">
          <section aria-labelledby="status-summary-title" className="flex min-w-0 flex-col gap-2">
        <div>
          <h2 id="status-summary-title" className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><ChartNoAxesCombined className="h-4 w-4 text-steel" aria-hidden="true" />Status part</h2>
          <p className="mt-0.5 text-xs text-muted">{berstatus.toLocaleString("id-ID")}/{scopedKpis.partAktif.toLocaleString("id-ID")} part terpasang berstatus{tanpaStatus > 0 ? <> · <Link to="/monitoring" search={{status:"data",section:selectedSections.join(",")||undefined}} title={DATA_INCOMPLETE_HELP} className="font-semibold text-steel underline-offset-2 hover:underline">{tanpaStatus.toLocaleString("id-ID")} part datanya belum lengkap</Link></> : null}.</p>
        </div>
        <ul className="grid min-w-0 grid-cols-2 items-stretch gap-2 md:grid-cols-6 lg:grid-cols-5">
          {STATUS_KEYS.map((status, index) => (
            <li key={status} className={`h-full min-w-0 ${index === STATUS_KEYS.length - 1 ? "col-span-2 md:col-span-3 lg:col-span-1" : index >= 3 ? "md:col-span-3 lg:col-span-1" : "md:col-span-2 lg:col-span-1"}`}>
              <Link
                to="/monitoring"
                search={{ status, section:selectedSections.join(",")||undefined }}
                aria-label={`${labels[status]}: ${counts[status].toLocaleString("id-ID")} part, ${percent(counts[status], scopedKpis.partAktif)} dari part terpasang`}
                className="flex h-full min-w-0 flex-col gap-1 rounded-2xl border border-line bg-card p-2.5 transition-colors sm:p-3 hover:border-steel/40 hover:bg-soft/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"
              >
                <span className="flex min-h-10 min-w-0 items-start gap-2">
                  <StatusTile status={status} />
                  <span className="min-w-0 break-words text-xs font-semibold leading-tight text-ink [hyphens:none] sm:text-[13px]" title={labels[status]}>{labels[status]}</span>
                </span>
                <span className="mt-auto flex items-baseline justify-between gap-2 pt-0.5">
                  <span className={`min-w-0 break-words text-lg font-bold leading-none tabular-nums sm:text-xl ${SLICE_NUM[status]}`}>{counts[status].toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">part</small></span>
                  <span className="shrink-0 text-[11px] font-medium tabular-nums text-muted sm:text-xs" title={`${percent(counts[status], scopedKpis.partAktif)} dari part terpasang`}>{percent(counts[status], scopedKpis.partAktif)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {slices.length === 0 ? <EmptyState compact message="Status belum dapat dihitung. Periksa HM saat ganti, target HM, dan HM/hari." /> : null}
      </section>
        </div>
        <div className="flex min-w-0 flex-col">
          <div className="mb-2">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><ChartColumnIncreasing className="h-4 w-4 text-steel" aria-hidden="true" />Statistik operasional</h2>
            <p className="mt-0.5 text-xs text-muted"></p>
          </div>
          <div role="group" aria-label="Statistik operasional" className="grid min-w-0 grid-cols-2 items-stretch gap-2 md:grid-cols-4 [&>*]:h-full">
        <MiniStat icon={PackageCheck} label="Part terpasang" value={scopedKpis.partAktif.toLocaleString("id-ID")} unit="part" hint={`di ${scopedKpis.unitAdaPart.toLocaleString("id-ID")} unit`} />
        <MiniStat icon={ClipboardList} label="Catatan ganti part" value={scopedKpis.totalGanti.toLocaleString("id-ID")} unit="catatan" hint="seluruh riwayat" />
        <MiniStat icon={Truck} label="Unit terdaftar" value={scopedKpis.unitTerdaftar.toLocaleString("id-ID")} unit="unit" hint={`${scopedKpis.unitDipantau.toLocaleString("id-ID")} unit pernah ganti part`} />
        <MiniStat icon={Timer} label="Rata-rata umur saat ganti" value={umurRiwayat == null ? "-" : formatHm(umurRiwayat)} unit="HM" hint="Riwayat dengan HM valid" />
      </div>
        </div>
      </section>

      <SectionUnitPanel units={units} events={events} parts={parts} />

      <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><History className="h-4 w-4 text-steel" aria-hidden="true" />Aktivitas terakhir</h2>
          <p className="mt-0.5 break-words text-xs text-muted">Catatan terbaru + yang perlu dicek.</p>
        </div>

      </div>
      <section aria-label="Riwayat dan pemeriksaan catatan" className="grid min-w-0 items-start gap-2 lg:grid-cols-2 lg:gap-2">
        {perluDicek > 0 ? (
          <div id="catatan-dicek" className="min-w-0 scroll-mt-24">
            <CheckList events={events} checks={checks} />
          </div>
        ) : null}
        <div className={perluDicek > 0 ? "min-w-0" : "min-w-0 lg:col-span-2"}>
          <RecentInputs events={events} checks={checks} />
        </div>
      </section>

      <section aria-label="Grafik periode" className="min-w-0 space-y-2">
        <div className="grid min-w-0 gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,31rem)] lg:items-center lg:gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><CalendarRange className="h-4 w-4 text-steel" aria-hidden="true" />Perkiraan ganti dan part terpasang</h2>
            <p className="mt-1 break-words text-xs text-muted"></p>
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
        <div className="grid min-w-0 items-stretch gap-2 lg:grid-cols-2 lg:gap-2">
        <Panel compact icon={CalendarRange}
          title={span === "semua" ? "Perkiraan ganti · Semua tahun" : span === "tahun" ? `Perkiraan ganti · ${year}` : `Perkiraan ganti · ${monthLabel(picked)}`}
          note={
            span === "semua"
              ? "Perkiraan ganti part terpasang berstatus; warna = status saat ini."
              : span === "tahun"
              ? `Part terpasang berstatus · ${outsidePlan.toLocaleString("id-ID")} part dengan perkiraan ganti di tahun lain.`
              : "Jenis part yang masih terpasang dan berstatus; warna = status saat ini."
          }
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
              <Link to="/monitoring" search={{ month: picked, scope:"terpasang-berstatus", section:selectedSections.join(",")||undefined }} aria-label={`Buka daftar jadwal ${monthLabel(picked)}`} className={`${btnSecondary} w-auto shrink-0 justify-center px-3`}>
                Lihat daftar
              </Link>
            </div>
          ) : (
            <p className="mt-auto flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] text-muted"><span>Ketuk batang untuk rincian part.</span><span className="font-semibold tabular-nums text-ink">{(span === "semua" ? plannedYears : planned).reduce((n,r)=>n+r.AMAN+r["PREPARE PART"]+r["URGENT PREPARE"]+r.OVERDUE+r["CEK HM"],0).toLocaleString("id-ID")} jadwal</span></p>
          )}
        </Panel>
        <Panel compact icon={PackageCheck}
          title={span === "semua" ? "Part masih terpasang · Semua tahun" : span === "tahun" ? `Part masih terpasang · ${year}` : `Part masih terpasang · ${monthLabel(picked)}`}
          note={
            span === "semua"
              ? "Tahun pemasangan part yang masih terpasang dan berstatus."
              : span === "tahun"
              ? `Masih terpasang, berstatus · ${outsideInstall.toLocaleString("id-ID")} part dipasang di tahun lain.`
              : "Jenis part yang masih terpasang dan berstatus; warna = status saat ini."
          }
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
              <Link to="/monitoring" search={{ pasang: picked, scope:"terpasang-berstatus", section:selectedSections.join(",")||undefined }} aria-label={`Buka part yang dipasang ${monthLabel(picked)}`} className={`${btnSecondary} w-auto shrink-0 justify-center px-3`}>
                Lihat dipasang
              </Link>
            </div>
          ) : (
            <p className="mt-auto flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] text-muted"><span>Ketuk batang untuk rincian part.</span><span className="font-semibold tabular-nums text-ink">{(span === "semua" ? installedYears : installed).reduce((n,r)=>n+r.AMAN+r["PREPARE PART"]+r["URGENT PREPARE"]+r.OVERDUE+r["CEK HM"],0).toLocaleString("id-ID")} part berstatus</span></p>
          )}
        </Panel>
      </div>
      </section>

      <section aria-label="Peringkat part dan unit" className="min-w-0 space-y-2">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><AlertTriangle className="h-4 w-4 text-steel" aria-hidden="true" />Part perlu tindak lanjut terbanyak</h2>
          <p className="mt-0.5 break-words text-xs text-muted">Siapkan part, segera siapkan, perbarui HM, atau perlu ganti part. Bukan penilaian keselamatan.</p>
        </div>
        <section className="grid min-w-0 items-start gap-2 md:grid-cols-2 lg:gap-2">
  <div className="min-w-0">
        <RankCard
          title="Tindak lanjut per bagian"
          nameLabel="Bagian"
          note="6 teratas · pilih baris untuk rincian status."
          rows={sectionRows} labels={labels}
          empty="Belum ada part terpasang."
          onPick={name=>openParts("Bagian · "+name,aktif.filter(p=>((p.section||p.site||"Tanpa lokasi").trim()||"Tanpa lokasi")===name))}
        />
  </div>
  <div className="min-w-0">
        <RankCard
          title="Tindak lanjut per jenis part"
          nameLabel="Jenis part"
          note="6 teratas · pilih baris untuk rincian status."
          rows={componentRows} labels={labels}
          empty="Belum ada part terpasang."
          onPick={name=>openParts("Part · "+name,aktif.filter(p=>(p.komponen.trim()||"Tanpa lokasi")===name),"plan",false)}
        />
        </div>
</section>
        <CardGrid gap="gap-2 lg:gap-2" cols="md:grid-cols-2 lg:grid-cols-3">
        <Panel compact icon={Truck} title="Penggantian part per unit" note="5 unit teratas · seluruh catatan ganti.">
          <RankBars rows={unitTop} onPick={row=>openParts("Riwayat ganti · "+row.name,parts.filter(p=>p.cn===row.name),"history",true,undefined,"catatan ganti")} name="Catatan ganti" empty="Belum ada catatan ganti." mono slots={5} />
        </Panel>
        <Panel compact icon={Wrench} title="Catatan ganti per pekerjaan/kerusakan" note="5 teratas · jumlah catatan ganti.">
          <RankBars rows={problemTop} onPick={row=>openParts("Alasan ganti · "+row.name,parts.filter(p=>reasonOf(p)===row.name),"history",true,undefined,"catatan ganti")} name="Catatan ganti" empty="Belum ada catatan ganti." slots={5} />
        </Panel>
        <div className="h-full min-w-0 md:col-span-2 lg:col-span-1">
          <Panel compact icon={Layers3} title="Part terpasang per kategori unit" note="5 kategori teratas · jumlah part, bukan unit.">
            <RankBars rows={perKategori} onPick={row=>openParts("Kategori unit · "+row.name,aktif.filter(p=>categoryOf(p)===row.name),"install")} name="Part terpasang" empty="Belum ada part terpasang." slots={5} />
          </Panel>
        </div>
      </CardGrid>
      </section>

      <section aria-label="Analisis umur part" className="min-w-0 space-y-2">
        <Panel compact icon={Timer} title="Umur pakai part vs target ganti" note="8 jenis part dengan rasio umur pakai terhadap batas HM tertinggi; riwayat dan part terpasang dipisah.">
        <LifetimeBars rows={lifetime} onPick={(row,series)=>openParts(row.komponen+" · "+(series==="riwayat"?"Umur hingga diganti":"Umur part terpasang"),parts.filter(p=>p.komponen===row.komponen&&(series==="riwayat"?p.lifetimeRiwayat!=null&&p.lifetimeRiwayat>=0:p.aktif&&p.aktual!=null&&p.aktual>=0)),"lifetime",false,{label:"Rata-rata umur",value:row[series]==null?"—":formatHm(row[series]!)+" HM"})} />
      </Panel>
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

function usePatternId() {
  return `st${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
}

/** Adds the stack total so small months/names still show a readable number next to a thin bar. */
function withTotals<T extends StatusCounts>(rows: T[]): (T & { total: number })[] {
  return rows.map((row) => ({ ...row, total: row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE+row["CEK HM"] }));
}

/** Button text for the keyboard path under a stacked status chart: period/category, total, then the status split. */
function statusDetailLabel(label: string, row: StatusCounts, labels: Record<StatusName, string>): string {
  const total = row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE+row["CEK HM"];
  const split = STATUS_KEYS
    .map((key) => `${labels[key]} ${row[key].toLocaleString("id-ID")} part`)
    .join(", ");
  return `${label} — ${total.toLocaleString("id-ID")} part (${split})`;
}

/** Stacked status bars; a thin card-colored stroke separates segments, "Segera" is striped. The total sits at the end of the stack. */
function statusBars(pid: string, totalAt: "top" | "right", onPick: (index:number)=>void, labels: Record<StatusName, string>) {
  return STATUS_KEYS.map((key, index) => (
    <Bar
      key={key}
      dataKey={key}
      name={labels[key]}
      stackId="status"
      maxBarSize={totalAt === "top" ? 40 : 16}
      className="cursor-pointer"
      onClick={(_,index)=>onPick(index)}
      fill={statusSvgFill(key, pid)}
      stroke="var(--color-card)"
      strokeWidth={1}
      isAnimationActive={false}
    >
      {index === STATUS_KEYS.length - 1 ? (
        <LabelList
          dataKey="total"
          position={totalAt}
          offset={4}
          fontSize={11}
          fill="var(--color-muted)"
          formatter={(value: number) => (value > 0 ? value.toLocaleString("id-ID") + (totalAt==="right"?" part":"") : "")}
        />
      ) : null}
    </Bar>
  ));
}

function StatusBars({ months,onPick,labels }: { months: ({ label: string } & StatusCounts)[]; onPick:(index:number)=>void; labels: Record<StatusName, string> }) {
  const pid = usePatternId();
  if (!months.some((row) => row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE+row["CEK HM"] > 0)) {
    return <EmptyState compact message="0 part periode ini." />;
  }
  return (
    <>
    <FitBox>
      {(width) => {
        const narrow = width < 640;
        return (
          <ChartContainer touchTooltip={false} config={statusChart(labels)} className={narrow ? "h-56" : "h-52"}>
              <BarChart data={withTotals(months)} margin={{ top: 18, right: 4, left: 4, bottom: 0 }}>
                <XAxis dataKey="label" {...monthAxisProps(narrow)} />
                <YAxis allowDecimals={false} domain={[0, "dataMax"]} tickCount={5} width={narrow ? 40 : 44} tick={{ fontSize: 11 }} tickFormatter={(value: number) => value.toLocaleString("id-ID")} axisLine={false} tickLine={false} />
                {StatusPatternDefs({ prefix: pid })}
                {statusBars(pid, "top",onPick,labels)}
              </BarChart>
          </ChartContainer>
        );
      }}
    </FitBox>
    <p className="text-[11px] text-muted">Satuan grafik: part</p>
    <StatusLegend labels={labels} />
    <ChartDetailList items={months.map((row, index) => ({ key: `${row.label}-${index}`, label: statusDetailLabel(row.label, row, labels), onPick: () => onPick(index) }))} />
    </>
  );
}

function NameBars({ rows, empty,onPick,labels }: { rows: NameStatus[]; empty: string; onPick:(name:string)=>void; labels: Record<StatusName, string> }) {
  const pid = usePatternId();
  const shown = rows.slice(0, 8);
  if (shown.length === 0) return <EmptyState compact message={empty} />;
  return (
    <>
    <FitBox>
      {(width) => {
        const { axis, maxChars, lines } = wrapAxis(width, shown.map((row) => row.name));
        return (
        <ChartContainer touchTooltip={false} config={statusChart(labels)} style={{ height: Math.max(176, shown.length * 28 + lines * 8 + 48) }}>
            <BarChart layout="vertical" data={withTotals(shown)} margin={{ top: 4, right: 62, left: 0, bottom: 0 }}>
              <XAxis type="number" allowDecimals={false} domain={[0, "dataMax"]} tickCount={5} tick={{ fontSize: 11 }} tickFormatter={(value: number) => value.toLocaleString("id-ID")} axisLine={false} tickLine={false} />
              <YAxis
                type="category"
                dataKey="name"
                width={axis}
                tick={<WrapTick maxChars={maxChars} mono={false} />}
                interval={0}
                axisLine={false}
                tickLine={false}
              />
              {StatusPatternDefs({ prefix: pid })}
              {statusBars(pid, "right",index=>{if(shown[index])onPick(shown[index].name);},labels)}
            </BarChart>
        </ChartContainer>
        );
      }}
    </FitBox>
    <StatusLegend labels={labels} />
    <ChartDetailList items={shown.map((row) => ({ key: row.name, label: statusDetailLabel(row.name, row, labels), onPick: () => onPick(row.name) }))} />
    </>
  );
}

/** Legend under the chart, left-aligned so it wraps in one tidy block (never centred two-row). */
function StatusLegend({ labels }: { labels: Record<StatusName, string> }) {
  return (
    <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted sm:text-xs" aria-label="Keterangan warna status">
      {STATUS_KEYS.map((key) => (
        <li key={key} className="inline-flex min-w-0 items-center gap-1.5">
          <StatusTile status={key} size="sm" />
          <span className="break-words">{labels[key]}</span>
        </li>
      ))}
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
                  <span className="min-w-0 break-words font-semibold leading-snug">{row.name}</span>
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
}: {
  title: string;
  empty: string;
  rows: PartRow[];
  today: string;
  href: "/monitoring";
  search: { status?: "aksi"; month?: string; section?: string };
  more: number;
}) {
  const navigate = useNavigate();
  return (
    <section className="flex h-auto min-w-0 flex-col rounded-2xl border border-line bg-card">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-line px-2.5 py-1.5 sm:px-3">
        <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold"><ListChecks className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /><span className="break-words" title={title}>{title}</span></h2>
        {more > 0 ? (
          <Link to={href} search={search} aria-label={`Lihat ${more} part lainnya: ${title}`} className="-my-2.5 inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-1 text-[13px] font-semibold text-steel">
            +{more} part lagi
          </Link>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <div className="flex flex-1 items-center p-2.5 sm:p-3"><EmptyState compact className="w-full" message={empty} /></div>
      ) : (
        <ul className="grid flex-1 content-start items-stretch gap-1.5 p-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 [&>*]:h-full">
          {rows.map((row) => {
            const days = row.tglPlan ? daysFrom(today, row.tglPlan) : null;
            const sisa = displaySisaHm(row, today);
            const sisaEst = displaySisaEstimasiHm(row, today);
            return (
              <li key={row.id} className="min-w-0">
                <ListRow onOpen={() => void navigate({ to: "/unit/$cn", params: { cn: row.cn } })} openLabel={`Lihat unit ${row.cn}`}
                  title={<Link to="/unit/$cn" params={{ cn: row.cn }} title={row.komponen} className="line-clamp-2 break-words text-ink hover:text-steel hover:underline">{row.komponen}</Link>}
                  meta={<><span className="break-all font-mono font-semibold text-steel">{row.cn}</span>{row.section ? ` · ${row.section}` : ""} · <span className="whitespace-nowrap">{days == null ? formatDate(row.tglPlan) : relativeDay(days)}</span></>}
                  value={<RemainingHm actual={sisa} estimate={sisaEst} status={row.status} date={row.tglDasar ? formatDate(row.tglDasar) : undefined}/>}
                  valueLabel={sisa != null ? (sisa < 0 ? "dari target HM" : "Sisa HM aktual") : undefined}
                  badge={<StatusBadge status={row.status} />}
                />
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
 const date=now?new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",weekday:"short",day:"numeric",month:"short",year:"numeric"}).format(now):null;
 const time=now?new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Makassar",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(now):null;
 return <div className="flex shrink-0 flex-col items-end gap-0.5 border-l border-line/60 pl-2.5 text-right text-[11px] text-muted" role={now?undefined:"status"} aria-label={now?undefined:"Memuat jam"} aria-busy={!now}>
   <span className="inline-flex min-h-5 items-center gap-1.5"><Timer className="h-3.5 w-3.5 shrink-0 text-steel" aria-hidden="true"/>{time?<><span className="text-sm font-bold tabular-nums text-ink">{time}</span><span>WITA</span></>:<span className="h-4 w-[5.5rem] animate-pulse rounded bg-line/70 motion-reduce:animate-none" aria-hidden="true"/>}</span>
   <span className="inline-flex min-h-4 min-w-0 items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 shrink-0 text-steel" aria-hidden="true"/>{date?<span className="whitespace-nowrap" title={date}>{date}</span>:<span className="h-3 w-24 animate-pulse rounded bg-line/70 motion-reduce:animate-none" aria-hidden="true"/>}</span>
 </div>;
}
