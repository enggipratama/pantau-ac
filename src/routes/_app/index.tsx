import { Activity, ArrowUpRight, CalendarDays, CalendarClock, ClipboardCheck, Layers3, LayoutDashboard, PackageCheck, ClipboardList, Truck, Timer, ChartColumnIncreasing, ChartNoAxesCombined, History, ListChecks, CalendarRange, Wrench, AlertTriangle, type LucideIcon } from "lucide-react";
import { monthAxisProps } from "@/lib/chart-axis";
import { EmptyState } from "@/components/empty-state";
import { KpiCard, KpiCardContent } from "@/components/ui/kpi-card";
import { kpiCardClass } from "@/lib/kpi-card-style";
import { PageHeader } from "@/components/page-header";
import { useEffect, useId, useMemo, useState } from "react";
import { UserAvatar } from "@/components/profile-editor";
import { useAppContext, useSnapshot } from "@/lib/role";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, type ChartConfig } from "@/components/ui/chart";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { partDetailRows, type ChartDetail } from "@/lib/chart-detail";
import { FitBox } from "@/components/fit-chart";
import { PeriodPicker, type PeriodSpan } from "@/components/period-picker";
import { CardGrid, Panel, StackMeter, StatusKey, StatusPatternDefs } from "@/components/viz";
import { statusSvgFill } from "@/lib/status-style";
import { ListRow, RoleBadge, SectionCard, StatusBadge, StatusTile } from "@/components/ui";
import { btnSecondary, buttonClass } from "@/lib/button-style";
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
import { aktifPerKategori, avgLifetimeRiwayat, eventChecks, lifetimeVsSpo, topProblems, topUnits } from "@/lib/analytics";
import { ChartDetailList, CheckList, LifetimeBars, RecentInputs } from "@/components/excel-charts";
import { displaySisaHm } from "@/lib/part-display";


const SLICE_LABEL: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan",
  OVERDUE: "Lewat jadwal",
};

/** Angka status berwarna sesuai urgensi, tidak hanya badge. */
const SLICE_NUM: Record<StatusName, string> = {
  AMAN: "text-ok",
  "PREPARE PART": "text-s-prepare-ink",
  "URGENT PREPARE": "text-s-urgent",
  OVERDUE: "text-danger",
};

function statusLegendIcon(status: StatusName) {
  return function LegendIcon() {
    return <StatusTile status={status} size="sm" />;
  };
}

/** shadcn chart config for the stacked status charts (legend shows swatch + icon, never colour alone). */
const STATUS_CHART: ChartConfig = Object.fromEntries(
  (Object.keys(SLICE_LABEL) as StatusName[]).map((key) => [key, { label: SLICE_LABEL[key], icon: statusLegendIcon(key) }]),
);

export const Route = createFileRoute("/_app/")({
  component: Dashboard,
});

function Dashboard() {
  const app = useAppContext();
  const data = useSnapshot();
  const { kpis, parts, units, events, problems, categories } = data;
  const [chartDetail,setChartDetail]=useState<ChartDetail|null>(null);
  const masterComponents = data.components;
  const displayName = app.user.name.trim() || "Pengguna";
  const siteName = app.active?.nama || data.site.nama;
  const roleName = app.isSuperAdmin ? "superadmin" : app.sites.some(site => site.role === "admin") ? "admin" : app.user.globalRole === "viewer_all" ? "viewer_all" : "viewer";
  const checks = useMemo(() => eventChecks(events, parts, units, kpis.today), [events, parts, units, kpis.today]);
  const perluDicek = useMemo(() => [...checks.values()].filter((value) => value !== "OK").length, [checks]);
  const umurRiwayat = useMemo(() => avgLifetimeRiwayat(parts), [parts]);
  const unitTop = useMemo(() => topUnits(parts), [parts]);
  const problemTop = useMemo(() => topProblems(parts, problems), [parts, problems]);
  const perKategori = useMemo(() => aktifPerKategori(parts, categories), [parts, categories]);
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
  const worst = urgent[0];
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
  const outsidePlan = parts.filter((part) => part.aktif && part.tglPlan && Number(part.tglPlan.slice(0, 4)) !== year).length;
  const outsideInstall = parts.filter((part) => part.aktif && Number(part.tglGanti.slice(0, 4)) !== year).length;
  const sections = rankGroups(parts, (part) => part.section || part.site || "Tanpa lokasi");
  const components = rankGroups(parts, (part) => part.komponen);
  const sectionRows = pickRanks(sections);
  const componentRows = pickRanks(components);
  const openParts=(title:string,rows:PartRow[],mode:"plan"|"install"|"lifetime"="plan",grouped=true,metric?:ChartDetail["metric"])=>setChartDetail({title,description:siteName,rows:partDetailRows(rows,mode),grouped,metric});
  const openSchedule=(mode:"plan"|"install",key:string,name?:string)=>{
    const rows=parts.filter(p=>{const date=mode==="plan"?p.tglPlan:p.tglGanti;return p.aktif&&p.status&&date?.startsWith(key)&&(!name||(p.komponen.trim()||"Lainnya")===name);});
    openParts((mode==="plan"?"Jadwal ganti":"Pemasangan Part")+" · "+(name??(key.length===4?key:monthLabel(key))),rows,mode,!name);
  };
  const heroStats = 1 + (belum > 0 ? 1 : 0) + (tanpaHm > 0 ? 1 : 0) + (tanpaAngka > 0 ? 1 : 0);
  const slices = (Object.keys(SLICE_LABEL) as StatusName[])
    .map((key) => ({ key, name: SLICE_LABEL[key], n: counts[key] }))
    .filter((slice) => slice.n > 0);

  return (
    <div className="min-w-0 space-y-2.5 pb-3">
      <PageHeader icon={LayoutDashboard} eyebrow="Ringkasan operasional" title="Hari ini"
        description={<>Data {formatDate(kpis.today)} · part terpasang.</>}
        actions={<Link to="/monitoring" aria-label="Buka Daftar Part" className={buttonClass("primary")}>Buka Daftar Part <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" /></Link>} />

      <section aria-label="Ringkasan operasional hari ini" className="grid min-w-0 items-stretch gap-2 lg:grid-cols-12 lg:gap-3">
        <div className="min-w-0 lg:col-span-7">
          <section className="flex min-w-0 flex-col rounded-2xl bg-steel p-3 text-steel-ink lg:h-full">
        <p className="flex items-center gap-2 text-xs font-semibold text-steel-ink/80"><Activity className="h-4 w-4" aria-hidden="true" /> Prioritas ganti part</p>
        <p className="mt-1 text-balance text-[15px] font-bold leading-snug sm:text-lg lg:text-xl">
          {aksi === 0
            ? "Tidak ada part lewat jadwal atau perlu segera disiapkan."
            : `${aksi.toLocaleString("id-ID")} part pada ${unitAksi.toLocaleString("id-ID")} unit memerlukan tindak lanjut. ${counts.OVERDUE.toLocaleString("id-ID")} part sudah melewati jadwal ganti.`}
        </p>
        {worst?.tglPlan ? (
          <p className="mt-1 max-w-xl break-words text-xs leading-relaxed text-steel-ink/85 sm:text-sm">
            {daysFrom(kpis.today, worst.tglPlan) < 0 ? "Paling lama lewat jadwal:" : "Jadwal terdekat:"}{" "}
            <Link to="/unit/$cn" params={{ cn: worst.cn }} className="break-all font-mono underline decoration-steel/40">
              {worst.cn}
            </Link>{" "}
            {worst.komponen}, {relativeDay(daysFrom(kpis.today, worst.tglPlan))}.
          </p>
        ) : null}
        <dl className="mt-2.5 grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 border-t border-white/20 pt-2.5 sm:grid-cols-4" aria-label="Rincian status part">
          {(Object.keys(SLICE_LABEL) as StatusName[]).map((status) => (
            <div key={status} className="min-w-0">
              <dt className="break-words text-[11px] leading-tight text-steel-ink/75">{SLICE_LABEL[status]}</dt>
              <dd className="mt-0.5 text-lg font-bold leading-tight tabular-nums">{counts[status].toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">part · {percent(counts[status], kpis.partAktif)}</small></dd>
            </div>
          ))}
        </dl>
        <div className={`mt-2.5 grid min-w-0 auto-rows-fr items-stretch gap-2 border-t border-white/20 pt-2.5 lg:mt-auto ${heroStats === 3 ? "grid-cols-2 min-[430px]:grid-cols-3 [&>*:last-child]:col-span-2 min-[430px]:[&>*:last-child]:col-span-1" : heroStats === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2"} [&>*]:min-w-0`}>
          <div className="rounded-xl bg-white/10 px-2.5 py-2">
            <p className="text-[11px] leading-tight text-steel-ink/75">Jadwal {kpis.bulanDepanLabel}</p>
            <p className="mt-0.5 text-lg font-bold leading-tight tabular-nums">{kpis.bulanDepan.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">part ganti</small></p>
          </div>
          {belum > 0 ? (
            <Link to="/master" search={{ catatan: "belum" }} className="rounded-xl bg-white/10 px-2.5 py-2 hover:bg-white/15">
              <p className="text-[11px] leading-tight text-steel-ink/75">Belum pernah dicatat</p>
              <p className="mt-0.5 text-lg font-bold leading-tight tabular-nums">{belum.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">unit aktif</small></p>
            </Link>
          ) : null}
          {tanpaHm > 0 ? (
            <Link to="/monitoring" search={{ status: "hm" }} className="rounded-xl bg-white/10 px-2.5 py-2 hover:bg-white/15">
              <p className="text-[11px] leading-tight text-steel-ink/75">Belum ada data HM</p>
              <p className="mt-0.5 text-lg font-bold leading-tight tabular-nums">{tanpaHm.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">part</small></p>
            </Link>
          ) : null}
          {tanpaAngka > 0 ? (
            <div className="rounded-xl bg-white/10 px-2.5 py-2">
              <p className="text-[11px] leading-tight text-steel-ink/75">Belum ada jadwal</p>
              <p className="mt-0.5 text-lg font-bold leading-tight tabular-nums">{tanpaAngka.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-steel-ink/75">part, target/HM kosong</small></p>
            </div>
          ) : null}
        </div>
      </section>
        </div>
        <div className="flex min-w-0 flex-col gap-2 lg:col-span-5 lg:h-full">
          <SectionCard title="Selamat datang" className="h-auto shrink-0" actions={<RoleBadge role={roleName} />}>
            <div className="flex min-w-0 items-center gap-2.5">
              <UserAvatar image={app.user.image} name={displayName} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold leading-tight text-ink" title={displayName}>{displayName}</p>
                <p className="mt-0.5 break-words text-xs text-muted" title={siteName}>{siteName}</p>
              </div>
              <WelcomeClock />
            </div>
            <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-2.5 min-[430px]:grid-cols-3">
              <div className="min-w-0">
                <dt className="break-words text-xs leading-tight text-muted">Part terpasang</dt>
                <dd className="mt-0.5 break-words text-base font-bold leading-tight tabular-nums text-ink">{kpis.partAktif.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">part</small></dd>
              </div>
              <div className="min-w-0">
                <dt className="break-words text-xs leading-tight text-muted">Unit dipantau</dt>
                <dd className="mt-0.5 break-words text-base font-bold leading-tight tabular-nums text-ink">{kpis.unitDipantau.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">unit</small></dd>
              </div>
              <div className="col-span-2 min-w-0 min-[430px]:col-span-1">
                <dt className="break-words text-xs leading-tight text-muted">Perlu tindak lanjut</dt>
                <dd className={`mt-0.5 break-words text-base font-bold leading-tight tabular-nums ${aksi > 0 ? "text-danger" : "text-ok"}`}>{aksi.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">part</small></dd>
              </div>
            </dl>
          </SectionCard>
          <section className="grid min-w-0 flex-1 auto-rows-fr grid-cols-2 items-stretch gap-2 sm:grid-cols-3" aria-label="Ringkasan cepat">
        {perluDicek > 0 ? (
          <a href="#catatan-dicek" className={kpiCardClass({ interactive: true, className: QUICK })} aria-label={`${perluDicek} catatan perlu diperiksa, lihat detail`}>
            <KpiCardContent icon={ClipboardCheck} tone="prepare" label="Catatan perlu diperiksa" value={perluDicek.toLocaleString("id-ID")} unit="catatan" />
          </a>
        ) : (
          <div className={kpiCardClass({ className: QUICK })} aria-label="Semua catatan OK">
            <KpiCardContent icon={ClipboardCheck} tone="ok" label="Catatan perlu diperiksa" value="0" unit="catatan" hint="Semua catatan OK" />
          </div>
        )}
        <Link to="/monitoring" search={{ month: nextKey }} className={kpiCardClass({ interactive: true, className: QUICK })}>
          <KpiCardContent icon={CalendarClock} tone="steel" label="Jadwal ganti" hint={kpis.bulanDepanLabel} value={kpis.bulanDepan.toLocaleString("id-ID")} unit="komponen" />
        </Link>
        <Link to="/master" search={{ catatan: "belum" }} className={kpiCardClass({ interactive: true, className: `${QUICK} col-span-2 sm:col-span-1` })}>
          <KpiCardContent icon={Layers3} tone="neutral" label="Unit tanpa catatan" value={belum.toLocaleString("id-ID")} unit="unit" hint="Unit aktif" />
        </Link>
      </section>
        </div>
      </section>

      <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><ListChecks className="h-4 w-4 text-steel" aria-hidden="true" />Tindak lanjut</h2>
          <p className="mt-0.5 break-words text-xs text-muted">Part mendesak dan jadwal berikutnya.</p>
        </div>
      </div>
      <section aria-label="Tindak lanjut operasional" className="grid min-w-0 items-stretch gap-2 lg:grid-cols-2 lg:gap-3">
  <div className="min-w-0">
        <PartList
          title="Siapkan sekarang"
          empty="Tidak ada part mendesak."
          rows={urgent.slice(0, 4)}
          today={kpis.today}
          href="/monitoring"
          search={{ status: "aksi" }}
          more={Math.max(0, urgent.length - 4)}
        />
  </div>
  <div className="min-w-0">
        <PartList
          title={`Jadwal ${kpis.bulanDepanLabel}`}
          empty="Tidak ada jadwal bulan depan."
          rows={next.slice(0, 4)}
          today={kpis.today}
          href="/monitoring"
          search={{ month: nextKey }}
          more={Math.max(0, next.length - 4)}
        />
        </div>
</section>

      <section aria-label="Kondisi aset dan statistik" className="min-w-0 space-y-2.5">
        <div className="min-w-0">
          <section aria-labelledby="status-summary-title" className="flex min-w-0 flex-col gap-2">
        <div>
          <h2 id="status-summary-title" className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><ChartNoAxesCombined className="h-4 w-4 text-steel" aria-hidden="true" />Status part</h2>
          <p className="mt-0.5 text-xs text-muted">{kpis.partAktif.toLocaleString("id-ID")} part aktif. Pilih status untuk melihat daftar.</p>
        </div>
        <ul className="grid min-w-0 auto-rows-fr grid-cols-2 items-stretch gap-2 md:grid-cols-4">
          {(Object.keys(SLICE_LABEL) as StatusName[]).map((status) => (
            <li key={status} className="min-w-0 h-full">
              <Link
                to="/monitoring"
                search={{ status }}
                aria-label={`${SLICE_LABEL[status]}: ${counts[status].toLocaleString("id-ID")} part, ${percent(counts[status], kpis.partAktif)}`}
                className="flex h-full min-w-0 flex-col justify-between gap-1 rounded-2xl border border-line bg-card p-2.5 transition-colors hover:border-steel/40 hover:bg-soft/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <StatusTile status={status} />
                  <span className="min-w-0 break-words text-xs font-semibold leading-snug text-ink sm:text-sm" title={SLICE_LABEL[status]}>{SLICE_LABEL[status]}</span>
                </span>
                <span className="mt-auto flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-1.5">
                  <span className={`min-w-0 break-words text-xl font-bold leading-none tabular-nums sm:text-2xl ${SLICE_NUM[status]}`}>{counts[status].toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">part</small></span>
                  <span className="text-xs font-medium tabular-nums text-muted">· {percent(counts[status], kpis.partAktif)} dari part aktif</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {slices.length === 0 ? <EmptyState compact message="Belum ada part dengan status. Isi angka HM di Catat agar jadwal terhitung." /> : null}
      </section>
        </div>
        <div className="flex min-w-0 flex-col">
          <div className="mb-2">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><ChartColumnIncreasing className="h-4 w-4 text-steel" aria-hidden="true" />Statistik operasional</h2>
            <p className="mt-0.5 text-xs text-muted">Ringkasan data site aktif.</p>
          </div>
          <div role="group" aria-label="Statistik operasional" className="grid min-w-0 auto-rows-fr grid-cols-2 items-stretch gap-2 md:grid-cols-4">
        <MiniStat icon={PackageCheck} label="Part terpasang" value={kpis.partAktif.toLocaleString("id-ID")} unit="part" hint={`${kpis.unitDipantau.toLocaleString("id-ID")} unit`} />
        <MiniStat icon={ClipboardList} label="Total ganti" value={kpis.totalGanti.toLocaleString("id-ID")} unit="kali" hint="Semua riwayat" />
        <MiniStat icon={Truck} label="Unit terdaftar" value={kpis.unitTerdaftar.toLocaleString("id-ID")} unit="unit" hint={`${kpis.unitDipantau.toLocaleString("id-ID")} unit ada riwayat`} />
        <MiniStat icon={Timer} label="Umur rata-rata" value={umurRiwayat == null ? "-" : formatHm(umurRiwayat)} unit="HM" hint="Riwayat ganti" />
      </div>
        </div>
      </section>

      <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><History className="h-4 w-4 text-steel" aria-hidden="true" />Aktivitas terakhir</h2>
          <p className="mt-0.5 break-words text-xs text-muted">Catatan terbaru dan perlu diperbaiki.</p>
        </div>

      </div>
      <section aria-label="Riwayat dan pemeriksaan catatan" className="grid min-w-0 items-stretch gap-2 lg:grid-cols-2 lg:gap-3">
        {perluDicek > 0 ? (
          <div id="catatan-dicek" className="min-w-0 scroll-mt-24 lg:h-full">
            <CheckList events={events} checks={checks} />
          </div>
        ) : null}
        <div className={perluDicek > 0 ? "min-w-0 lg:h-full" : "min-w-0 lg:col-span-2"}>
          <RecentInputs events={events} checks={checks} />
        </div>
      </section>

      <section aria-label="Grafik periode" className="min-w-0 space-y-2.5">
        <div className="grid min-w-0 gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-stretch lg:gap-3">
          <div className="flex min-w-0 flex-col justify-center rounded-2xl border border-line bg-card p-3 sm:p-3.5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><CalendarRange className="h-4 w-4 text-steel" aria-hidden="true" />Analisis jadwal</h2>
            <p className="mt-1 break-words text-xs text-muted">Jadwal dan pemasangan per periode.</p>
            <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2.5 xl:grid-cols-4">
              <div className="min-w-0 border-t border-line pt-2">
                <dt className="break-words text-xs leading-tight text-muted">Jadwal ganti {span === "semua" ? "semua tahun" : span === "tahun" ? `tahun ${year}` : monthLabel(picked)}</dt>
                <dd className="mt-0.5 text-lg font-bold leading-tight tabular-nums text-ink">{(span === "bulan" ? plannedNames.reduce((sum, row) => sum + row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE, 0) : (span === "semua" ? plannedYears : planned).reduce((sum, row) => sum + row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE, 0)).toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">part</small></dd>
              </div>
              <div className="min-w-0 border-t border-line pt-2">
                <dt className="break-words text-xs leading-tight text-muted">Pemasangan {span === "semua" ? "semua tahun" : span === "tahun" ? `tahun ${year}` : monthLabel(picked)}</dt>
                <dd className="mt-0.5 text-lg font-bold leading-tight tabular-nums text-ink">{(span === "bulan" ? installedNames.reduce((sum, row) => sum + row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE, 0) : (span === "semua" ? installedYears : installed).reduce((sum, row) => sum + row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE, 0)).toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">part</small></dd>
              </div>
              <div className="min-w-0 border-t border-line pt-2">
                <dt className="break-words text-xs leading-tight text-muted">Lewat jadwal saat ini</dt>
                <dd className="mt-0.5 text-lg font-bold leading-tight tabular-nums text-danger">{counts.OVERDUE.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">part</small></dd>
              </div>
              <div className="min-w-0 border-t border-line pt-2">
                <dt className="break-words text-xs leading-tight text-muted">Segera siapkan saat ini</dt>
                <dd className="mt-0.5 text-lg font-bold leading-tight tabular-nums text-s-urgent">{counts["URGENT PREPARE"].toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">part</small></dd>
              </div>
            </dl>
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
        <div className="grid min-w-0 items-stretch gap-2 lg:grid-cols-2 lg:gap-3">
        <Panel compact icon={CalendarRange}
          title={span === "semua" ? "Jadwal ganti · Semua tahun" : span === "tahun" ? `Jadwal ganti · ${year}` : `Jadwal ganti · ${monthLabel(picked)}`}
          note={
            span === "semua"
              ? "Jadwal per tahun menurut status kini."
              : span === "tahun"
              ? `Jan–Des ${year}. ${outsidePlan.toLocaleString("id-ID")} jadwal di tahun lain.`
              : "Per jenis part, warna = status kini."
          }
        >
          {span === "semua" ? (
            <StatusBars months={plannedYears} onPick={i=>openSchedule("plan",String(plannedYears[i].year))} />
          ) : span === "tahun" ? (
            <StatusBars months={planned} onPick={i=>openSchedule("plan",planned[i].month)} />
          ) : (
            <NameBars rows={plannedNames} onPick={name=>openSchedule("plan",picked,name)} empty="Tidak ada jadwal ganti pada bulan ini." />
          )}
          {span === "bulan" ? (
            <div className="mt-auto flex pt-2 sm:justify-end">
              <Link to="/monitoring" search={{ month: picked }} aria-label={`Buka daftar jadwal ${monthLabel(picked)}`} className={`${btnSecondary} w-full justify-center sm:w-auto sm:min-w-36`}>
                Lihat daftar jadwal
              </Link>
            </div>
          ) : null}
        </Panel>
        <Panel compact icon={PackageCheck}
          title={span === "semua" ? "Pemasangan · Semua tahun" : span === "tahun" ? `Pemasangan · ${year}` : `Pemasangan · ${monthLabel(picked)}`}
          note={
            span === "semua"
              ? "Part aktif menurut tahun pasang."
              : span === "tahun"
              ? `Terpasang, dipasang ${year}. ${outsideInstall.toLocaleString("id-ID")} di tahun lain.`
              : "Status kini, bukan saat pemasangan."
          }
        >
          {span === "semua" ? (
            <StatusBars months={installedYears} onPick={i=>openSchedule("install",String(installedYears[i].year))} />
          ) : span === "tahun" ? (
            <StatusBars months={installed} onPick={i=>openSchedule("install",installed[i].month)} />
          ) : (
            <NameBars rows={installedNames} onPick={name=>openSchedule("install",picked,name)} empty="Tidak ada part yang dipasang pada bulan ini." />
          )}
          {span === "bulan" ? (
            <div className="mt-auto flex pt-2 sm:justify-end">
              <Link to="/monitoring" search={{ pasang: picked }} aria-label={`Buka part yang dipasang ${monthLabel(picked)}`} className={`${btnSecondary} w-full justify-center sm:w-auto sm:min-w-36`}>
                Lihat part dipasang
              </Link>
            </div>
          ) : null}
        </Panel>
      </div>
      </section>

      <section aria-label="Peringkat part dan unit" className="min-w-0 space-y-2.5">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base"><AlertTriangle className="h-4 w-4 text-steel" aria-hidden="true" />Peta perhatian</h2>
          <p className="mt-0.5 break-words text-xs text-muted">Section, part, dan unit tersering.</p>
        </div>
        <section className="grid min-w-0 items-stretch gap-2 md:grid-cols-2 lg:gap-3">
  <div className="min-w-0">
        <RankCard
          title="Section perlu perhatian"
          note="Menurut part terpasang perlu perhatian."
          rows={sectionRows}
          empty="Belum ada part terpasang."
          onPick={name=>openParts("Section · "+name,aktif.filter(p=>p.status&&((p.section||p.site||"Tanpa lokasi").trim()||"Tanpa lokasi")===name))}
        />
  </div>
  <div className="min-w-0">
        <RankCard
          title="Part perlu perhatian"
          note="Status part terpasang. Pilih part untuk rincian."
          rows={componentRows}
          empty="Belum ada part terpasang."
          onPick={name=>openParts("Part · "+name,aktif.filter(p=>p.status&&(p.komponen.trim()||"Tanpa lokasi")===name),"plan",false)}
        />
        </div>
</section>
        <CardGrid gap="gap-2 lg:gap-3" cols="md:grid-cols-2 lg:grid-cols-3">
        <Panel compact icon={Truck} title="Unit tersering ganti" note="10 teratas · semua riwayat.">
          <RankList rows={unitTop} onPick={row=>openParts("Riwayat ganti · "+row.name,parts.filter(p=>p.cn===row.name),"install")} unit="kali diganti" empty="Belum ada catatan ganti." mono />
        </Panel>
        <Panel compact icon={Wrench} title="Alasan ganti terbanyak" note="10 teratas · semua catatan.">
          <RankList rows={problemTop} onPick={row=>openParts("Alasan ganti · "+row.name,parts.filter(p=>p.problem===row.name),"install")} unit="kali diganti" empty="Belum ada catatan ganti." />
        </Panel>
        <div className="min-w-0 md:col-span-2 lg:col-span-1">
          <Panel compact icon={Layers3} title="Part per kategori" note="Terpasang · 10 kategori teratas.">
            <RankList rows={perKategori} onPick={row=>openParts("Kategori unit · "+row.name,aktif.filter(p=>p.kategori===row.name),"install")} unit="part terpasang" empty="Belum ada part terpasang." />
          </Panel>
        </div>
      </CardGrid>
      </section>

      <section aria-label="Analisis umur part" className="min-w-0 space-y-2.5">
        <Panel compact icon={Timer} title="Umur pakai vs target SPO" note="Umur vs target HM. Riwayat = umur aktual.">
        <LifetimeBars rows={lifetime} onPick={(row,series)=>openParts(row.komponen+" · "+(series==="riwayat"?"Umur riwayat":"Umur terpasang"),parts.filter(p=>p.komponen===row.komponen&&(series==="riwayat"?p.lifetimeRiwayat!=null:p.aktif&&p.aktual!=null)),"lifetime",false,{label:"Rata-rata umur",value:row[series]==null?"—":formatHm(row[series]!)+" HM"})} />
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
  return rows.map((row) => ({ ...row, total: row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE }));
}

/** Button text for the keyboard path under a stacked status chart: period/category, total, then the status split. */
function statusDetailLabel(label: string, row: StatusCounts): string {
  const total = row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE;
  const split = (["OVERDUE", "URGENT PREPARE", "PREPARE PART", "AMAN"] as StatusName[])
    .map((key) => `${SLICE_LABEL[key]} ${row[key].toLocaleString("id-ID")}`)
    .join(", ");
  return `${label} — ${total.toLocaleString("id-ID")} part (${split})`;
}

/** Stacked status bars; a thin card-colored stroke separates segments, "Segera" is striped. The total sits at the end of the stack. */
function statusBars(pid: string, totalAt: "top" | "right", onPick: (index:number)=>void) {
  const keys = Object.keys(SLICE_LABEL) as StatusName[];
  return keys.map((key, index) => (
    <Bar
      key={key}
      dataKey={key}
      name={SLICE_LABEL[key]}
      stackId="status"
      maxBarSize={72}
      className="cursor-pointer"
      onClick={(_,index)=>onPick(index)}
      fill={statusSvgFill(key, pid)}
      stroke="var(--color-card)"
      strokeWidth={1}
      isAnimationActive={false}
    >
      {index === keys.length - 1 ? (
        <LabelList
          dataKey="total"
          position={totalAt}
          offset={4}
          fontSize={11}
          fill="var(--color-muted)"
          formatter={(value: number) => (value > 0 ? value.toLocaleString("id-ID") : "")}
        />
      ) : null}
    </Bar>
  ));
}

function StatusBars({ months,onPick }: { months: ({ label: string } & StatusCounts)[]; onPick:(index:number)=>void }) {
  const pid = usePatternId();
  if (!months.some((row) => row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE > 0)) {
    return <EmptyState compact className="min-h-28 px-3 py-3" message="Belum ada part pada periode ini." />;
  }
  return (
    <>
    <FitBox>
      {(width) => {
        const narrow = width < 640;
        return (
          <ChartContainer touchTooltip={false} config={STATUS_CHART} className={narrow ? "h-52" : "h-56"}>
              <BarChart data={withTotals(months)} margin={{ top: 18, right: 4, left: 4, bottom: 0 }}>
                <XAxis dataKey="label" {...monthAxisProps(narrow)} />
                <YAxis allowDecimals={false} width={narrow ? 40 : 44} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <ChartLegend content={<ChartLegendContent reverse />} verticalAlign="bottom" />
                {StatusPatternDefs({ prefix: pid })}
                {statusBars(pid, "top",onPick)}
              </BarChart>
          </ChartContainer>
        );
      }}
    </FitBox>
    <ChartDetailList items={months.map((row, index) => ({ key: `${row.label}-${index}`, label: statusDetailLabel(row.label, row), count: row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE, shortLabel: row.label, onPick: () => onPick(index) }))} />
    </>
  );
}

/** Per-component stacked status: label above the bar (never a narrow left
 *  axis column), status legend below, whole row opens the detail popup. */
function NameBars({ rows, empty, onPick }: { rows: NameStatus[]; empty: string; onPick: (name: string) => void }) {
  const shown = rows.slice(0, 8);
  if (shown.length === 0) return <EmptyState compact message={empty} />;
  return (
    <div className="min-w-0">
      <ol className="min-w-0">
        {shown.map((row) => {
          const total = row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE;
          return (
            <li key={row.name} className="border-b border-line last:border-b-0">
              <button type="button" onClick={() => onPick(row.name)} aria-label={statusDetailLabel(row.name, row)} className="block min-h-11 w-full rounded-lg px-2 py-2 text-left transition-colors hover:bg-soft/60 md:min-h-10">
                <span className="mb-1 flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1 text-[13px] sm:text-sm">
                  <span className="min-w-0 break-words text-pretty font-medium leading-snug" title={row.name}>{row.name}</span>
                  <span className="shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-muted">{total.toLocaleString("id-ID")} part</span>
                </span>
                <span className="block pb-0.5"><StackMeter counts={row} /></span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 border-t border-line pt-2"><StatusKey /></div>
    </div>
  );
}

/** Ranked counts with the label above each bar; whole row opens detail. */
function RankList({ rows, unit, empty, mono = false, onPick }: {
  rows: { name: string; n: number }[]; unit: string; empty: string; mono?: boolean;
  onPick: (row: { name: string; n: number }) => void;
}) {
  if (rows.length === 0) return <EmptyState compact message={empty} />;
  const max = Math.max(1, ...rows.map((row) => row.n));
  return (
    <div className="min-w-0">
      <ol className="min-w-0">
        {rows.map((row) => (
          <li key={row.name} className="border-b border-line last:border-b-0">
            <button type="button" onClick={() => onPick(row)} aria-label={`${row.name} — ${row.n.toLocaleString("id-ID")} ${unit}`} className="block min-h-11 w-full rounded-lg px-2 py-2 text-left transition-colors hover:bg-soft/60 md:min-h-10">
              <span className="mb-1 flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1 text-[13px] sm:text-sm">
                <span className={`min-w-0 break-words text-pretty font-medium leading-snug ${mono ? "font-mono" : ""}`} title={row.name}>{row.name}</span>
                <span className="shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-muted">{row.n.toLocaleString("id-ID")} {unit}</span>
              </span>
              <span className="block h-2.5 overflow-hidden rounded-md bg-soft" aria-hidden="true">
                <span className="block h-full rounded-md bg-steel" style={{ width: `${Math.max(2, (row.n / max) * 100)}%` }} />
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted">Bar mengikuti jumlah terbanyak. Pilih baris untuk rincian.</p>
    </div>
  );
}

function pickRanks(rows: ReturnType<typeof rankGroups>) {
  const risky = rows.filter((row) => row.attention > 0);
  return (risky.length > 0 ? risky : rows).slice(0, 6);
}

function MiniStat({ label, value, unit, hint, icon }: { label: string; value: string; unit: string; hint: string; icon: LucideIcon }) {
  return <KpiCard label={label} value={value} unit={unit} hint={hint} icon={icon} tone="neutral" className="h-full" />;
}

/** Quick cards in the narrow right column: compact padding, content fills the card. */
const QUICK = "h-full";

function RankCard({
  title,
  note,
  rows,
  empty,
  onPick,
}: {
  title: string;
  note: string;
  rows: { name: string; counts: StatusCounts; total: number; attention: number }[];
  empty: string;
  onPick: (name:string)=>void;
}) {
  return (
    <Panel compact icon={AlertTriangle} title={title} note={note}>
      {rows.length === 0 ? (
        <EmptyState compact className="mt-3" message={empty} />
      ) : (
        <ol className="min-w-0">
          {rows.map((row) => (
            <li key={row.name} className="border-b border-line last:border-b-0">
              <button type="button" onClick={()=>onPick(row.name)} aria-label={`Lihat detail ${row.name}`} className="block min-h-11 w-full rounded-lg px-2 py-2 text-left transition-colors hover:bg-soft/60 md:min-h-10">
                <span className="mb-1 flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1 text-xs sm:text-sm">
                  <span className="min-w-0 break-words text-pretty font-medium leading-snug" title={row.name}>{row.name}</span>
                  <span className="shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-muted">
                    {row.attention > 0 ? <span className="font-semibold text-danger">{row.attention} perhatian</span> : <span className="font-semibold text-ok">{row.total} aman</span>} · {row.total} total
                  </span>
                </span>
                <span className="block pb-0.5">
                  <StackMeter counts={row.counts} />
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-auto border-t border-line pt-2">
        <StatusKey />
      </div>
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
  search: { status?: "aksi"; month?: string };
  more: number;
}) {
  return (
    <section className="flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold"><ListChecks className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /><span className="break-words" title={title}>{title}</span></h2>
      </div>
      {rows.length === 0 ? (
        <div className="p-2"><EmptyState compact className="px-3 py-3" message={empty} /></div>
      ) : (
        <ul className="grid auto-rows-fr gap-x-4 px-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {rows.map((row) => {
            const days = row.tglPlan ? daysFrom(today, row.tglPlan) : null;
            const sisa = displaySisaHm(row, today);
            return (
              <li key={row.id} className="min-w-0">
                <ListRow
                  flat
                  title={<Link to="/unit/$cn" params={{ cn: row.cn }} title={row.komponen} className="break-words text-pretty text-ink hover:text-steel hover:underline">{row.komponen}</Link>}
                  meta={<><span className="break-all font-mono font-semibold text-steel">{row.cn}</span>{row.section ? ` · ${row.section}` : ""} · {days == null ? formatDate(row.tglPlan) : relativeDay(days)}</>}
                  value={sisa != null ? <span className={sisa < 0 ? "text-danger" : row.status === "URGENT PREPARE" ? "text-s-urgent" : row.status === "PREPARE PART" ? "text-s-prepare-ink" : undefined}>{formatHm(sisa)}</span> : undefined}
                  valueLabel={sisa != null ? "HM sisa" : undefined}
                  badge={<StatusBadge status={row.status} />}
                  actions={<Link to="/unit/$cn" params={{ cn: row.cn }} aria-label={`Lihat unit ${row.cn}`} className={buttonClass("secondary")}>Lihat unit</Link>}
                />
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-auto flex flex-col gap-2 border-t border-line px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <p className="min-w-0 break-words text-[13px] tabular-nums text-muted">
          {rows.length > 0 ? `${rows.length.toLocaleString("id-ID")} part ditampilkan${more > 0 ? `, ${more.toLocaleString("id-ID")} part lagi di daftar` : ""}` : "Tidak ada part pada daftar ini"}
        </p>
        <Link to={href} search={search} aria-label={`Lihat daftar lengkap: ${title}`} className={`${btnSecondary} w-full justify-center sm:w-auto sm:min-w-36`}>
          Lihat daftar lengkap
        </Link>
      </div>
    </section>
  );
}

function WelcomeClock(){
 const [now,setNow]=useState<Date|null>(null);
 useEffect(()=>{
   const tick=()=>setNow(new Date());
   tick();
   const timer=window.setInterval(tick,15000);
   return ()=>window.clearInterval(timer);
 },[]);
 const date=now?new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",weekday:"short",day:"numeric",month:"short",year:"numeric"}).format(now):"—";
 const time=now?new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Makassar",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(now):"--:--";
 return <div className="flex shrink-0 flex-col items-end gap-0.5 border-l border-line/60 pl-2.5 text-right text-[11px] text-muted">
   <span className="inline-flex items-center gap-1.5"><Timer className="h-3.5 w-3.5 shrink-0 text-steel" aria-hidden="true"/><span className="text-sm font-bold tabular-nums text-ink">{time}</span><span>WITA</span></span>
   <span className="inline-flex min-w-0 items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 shrink-0 text-steel" aria-hidden="true"/><span className="whitespace-nowrap" title={date}>{date}</span></span>
 </div>;
}
