import { Activity, ArrowUpRight, CalendarDays, CalendarClock, ClipboardCheck, Layers3, LayoutDashboard, PackageCheck, ClipboardList, Truck, Timer, ChartColumnIncreasing, ChartNoAxesCombined, History, ListChecks, CalendarRange, Wrench, AlertTriangle, type LucideIcon } from "lucide-react";
import { monthAxisProps } from "@/lib/chart-axis";
import { EmptyState } from "@/components/empty-state";
import { KpiCard, KpiCardContent } from "@/components/ui/kpi-card";
import { kpiCardClass } from "@/lib/kpi-card-style";
import { PageHeader } from "@/components/page-header";
import { useEffect, useId, useMemo, useState } from "react";
import { UserAvatar } from "@/components/profile-editor";
import { Badge } from "@/components/ui/badge";
import { useAppContext, useSnapshot } from "@/lib/role";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, type ChartConfig } from "@/components/ui/chart";
import { ChartDetailPopup } from "@/components/chart-detail-popup";
import { partDetailRows, type ChartDetail } from "@/lib/chart-detail";
import { WrapTick } from "@/components/excel-charts";
import { wrapAxis } from "@/lib/wrap-label";
import { FitBox } from "@/components/fit-chart";
import { PeriodPicker, type PeriodSpan } from "@/components/period-picker";
import { CardGrid, Panel, StackMeter, StatusKey, StatusPatternDefs, StatusSwatch } from "@/components/viz";
import { statusSvgFill } from "@/lib/status-style";
import { StatusBadge, StatusIcon } from "@/components/ui";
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
import { ChartDetailList, CheckList, LifetimeBars, RankBars, RecentInputs } from "@/components/excel-charts";
import { displaySisaHm } from "@/lib/part-display";


const SLICE_LABEL: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan",
  OVERDUE: "Lewat jadwal",
};

function statusLegendIcon(status: StatusName) {
  return function LegendIcon() {
    return (
      <>
        <StatusSwatch status={status} className="h-3 w-3 border border-ink/30" />
        <StatusIcon status={status} className="h-3.5 w-3.5 text-ink/70" />
      </>
    );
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
  const roleName = app.isSuperAdmin ? "Superadmin" : app.sites.some(site => site.role === "admin") ? "Admin Site" : app.user.globalRole === "viewer_all" ? "Viewer All" : "Viewer";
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
  const slices = (Object.keys(SLICE_LABEL) as StatusName[])
    .map((key) => ({ key, name: SLICE_LABEL[key], n: counts[key] }))
    .filter((slice) => slice.n > 0);

  return (
    <div className="min-w-0 space-y-3 pb-4 sm:space-y-4">
      <PageHeader icon={LayoutDashboard} eyebrow="Overview / Monitoring AC" title="Hari ini"
        description={<>Data per {formatDate(kpis.today)} · Berdasarkan part yang masih terpasang.</>}
        actions={<Link to="/monitoring" className={buttonClass("secondary", { size: "sm", className: "hidden sm:inline-flex" })}>Lihat monitoring <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></Link>} />

      <section aria-label="Ringkasan operasional hari ini" className="grid min-w-0 items-stretch gap-2.5 xl:grid-cols-12 xl:gap-3">
        <div className="min-w-0 xl:col-span-7">
          <section className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl bg-steel px-4 py-4 text-steel-ink shadow-sm sm:px-5 sm:py-4 xl:h-full">
        <div className="pointer-events-none absolute -bottom-14 -right-10 h-48 w-48 rounded-full border-[28px] border-white/5 sm:h-64 sm:w-64" aria-hidden="true" />
        <div className="pointer-events-none absolute bottom-3 right-5 text-white/[0.08]" aria-hidden="true"><Layers3 className="h-28 w-28 md:h-36 md:w-36" strokeWidth={1} /></div>
        <p className="relative flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-steel-ink/75"><Activity className="h-4 w-4" /> Prioritas ganti part</p>
        <p className="relative mt-2 max-w-3xl text-balance text-[clamp(1.05rem,2.1vw,1.55rem)] font-bold leading-snug">
          {aksi === 0
            ? "Belum ada part yang melewati jadwal atau perlu segera disiapkan."
            : `${aksi.toLocaleString("id-ID")} part pada ${unitAksi.toLocaleString("id-ID")} unit memerlukan tindak lanjut. ${counts.OVERDUE.toLocaleString("id-ID")} part sudah melewati jadwal ganti.`}
        </p>
        {worst?.tglPlan ? (
          <p className="relative mt-2 max-w-xl break-words text-xs leading-relaxed text-steel-ink/85 sm:text-sm">
            {daysFrom(kpis.today, worst.tglPlan) < 0 ? "Paling lama lewat jadwal:" : "Jadwal terdekat:"}{" "}
            <Link to="/unit/$cn" params={{ cn: worst.cn }} className="break-all font-mono underline decoration-steel/40">
              {worst.cn}
            </Link>{" "}
            {worst.komponen}, {relativeDay(daysFrom(kpis.today, worst.tglPlan))}.
          </p>
        ) : null}
        <p className="relative mt-auto break-words pt-2 text-xs leading-snug text-steel-ink/80 sm:text-sm">
          {kpis.bulanDepan.toLocaleString("id-ID")} part dijadwalkan ganti {kpis.bulanDepanLabel}.
          {belum > 0 ? (
            <>
              {" "}
              <Link to="/master" search={{ catatan: "belum" }} className="underline decoration-steel-ink/40">
                {belum.toLocaleString("id-ID")} unit aktif belum pernah dicatat.
              </Link>
            </>
          ) : null}
          {tanpaHm > 0 ? (
            <>
              {" "}
              <Link to="/monitoring" search={{ status: "hm" }} className="underline decoration-steel-ink/40">
                {tanpaHm.toLocaleString("id-ID")} part belum memiliki data HM.
              </Link>
            </>
          ) : null}
          {tanpaAngka > 0
            ? ` ${tanpaAngka.toLocaleString("id-ID")} part belum memiliki jadwal karena target HM atau rata-rata HM/hari kosong.`
            : ""}
        </p>
      </section>
        </div>
        <div className="flex min-w-0 flex-col gap-4 xl:col-span-5">
          <section aria-label="Sambutan pengguna" className="min-w-0 rounded-xl border border-line bg-card px-3 py-2.5">
            <div className="flex min-w-0 items-start justify-between gap-2">
              <h2 className="min-w-0 text-base font-bold leading-tight text-ink sm:text-lg">Selamat datang</h2>
              <Badge tone={roleName === "Superadmin" ? "danger" : roleName === "Admin Site" ? "warning" : roleName === "Viewer All" ? "info" : "neutral"} className={roleName === "Viewer" ? "text-steel" : undefined}>{roleName}</Badge>
            </div>
            <div className="mt-1.5 flex min-w-0 items-center gap-2">
              <UserAvatar image={app.user.image} name={displayName} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold leading-tight text-ink">{displayName}</p>
                <p className="mt-0.5 break-words text-xs text-muted">{siteName}</p>
              </div>
            </div>
            <WelcomeClock />
          </section>
          <section className="grid min-w-0 grid-cols-2 content-start items-stretch gap-2 sm:gap-2.5 xl:grid-cols-3" aria-label="Ringkasan cepat">
        {perluDicek > 0 ? (
          <a href="#catatan-dicek" className={kpiCardClass({ interactive: true, className: QUICK })} aria-label={`${perluDicek} catatan perlu diperiksa, lihat detail`}>
            <KpiCardContent icon={ClipboardCheck} tone="prepare" label="Periksa catatan" value={perluDicek.toLocaleString("id-ID")} unit="catatan" />
          </a>
        ) : (
          <div className={kpiCardClass({ className: QUICK })} aria-label="Semua catatan OK">
            <KpiCardContent icon={ClipboardCheck} tone="ok" label="Periksa catatan" value="0" unit="catatan" hint="Semua OK" />
          </div>
        )}
        <Link to="/monitoring" search={{ month: nextKey }} className={kpiCardClass({ interactive: true, className: QUICK })}>
          <KpiCardContent icon={CalendarClock} tone="steel" label={`Jadwal ${kpis.bulanDepanLabel}`} value={kpis.bulanDepan.toLocaleString("id-ID")} unit="komponen" />
        </Link>
        <Link to="/master" search={{ catatan: "belum" }} className={kpiCardClass({ interactive: true, className: `col-span-2 xl:col-span-1 ${QUICK}` })}>
          <KpiCardContent icon={Layers3} tone="neutral" label="Unit tanpa catatan" value={belum.toLocaleString("id-ID")} unit="unit" />
        </Link>
      </section>
        </div>
      </section>

      <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base"><ListChecks className="h-4 w-4 text-steel" aria-hidden="true" />Tindak lanjut</h2>
          <p className="mt-0.5 text-xs text-muted">Part yang perlu ditindaklanjuti dan jadwal ganti berikutnya.</p>
        </div>
      </div>
      <section aria-label="Tindak lanjut operasional" className="grid min-w-0 items-stretch gap-3 lg:grid-cols-2">
  <div className="min-w-0">
        <PartList
          title="Siapkan sekarang"
          empty="Tidak ada part yang segera jatuh tempo atau melewati jadwal."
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
          empty="Tidak ada jadwal ganti di bulan depan."
          rows={next.slice(0, 4)}
          today={kpis.today}
          href="/monitoring"
          search={{ month: nextKey }}
          more={Math.max(0, next.length - 4)}
        />
        </div>
</section>

      <section aria-label="Kondisi aset dan statistik" className="min-w-0 space-y-4">
        <div className="min-w-0">
          <section aria-labelledby="status-summary-title" className="flex min-w-0 flex-col gap-2">
        <div>
          <h2 id="status-summary-title" className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base"><ChartNoAxesCombined className="h-4 w-4 text-steel" aria-hidden="true" />Status part</h2>
          <p className="mt-0.5 text-xs text-muted">{kpis.partAktif.toLocaleString("id-ID")} part aktif. Pilih status untuk melihat daftar.</p>
        </div>
        <ul className="grid min-w-0 auto-rows-fr grid-cols-2 items-stretch gap-2 sm:gap-2.5 lg:grid-cols-4">
          {(Object.keys(SLICE_LABEL) as StatusName[]).map((status) => (
            <li key={status} className="min-w-0 h-full">
              <Link
                to="/monitoring"
                search={{ status }}
                aria-label={`${SLICE_LABEL[status]}: ${counts[status].toLocaleString("id-ID")} part, ${percent(counts[status], kpis.partAktif)}`}
                className="flex h-full min-w-0 flex-col justify-between gap-1.5 rounded-xl border border-line bg-card p-2.5 transition-colors hover:border-steel/40 hover:bg-soft/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel sm:p-3"
              >
                <span className="flex min-w-0 items-start gap-2">
                  <StatusSwatch status={status} className="mt-1 h-3.5 w-3.5" />
                  <StatusIcon status={status} className="mt-0.5 h-4 w-4 shrink-0 text-ink/70" />
                  <span className="min-w-0 break-words text-xs font-semibold leading-snug text-ink sm:text-sm">{SLICE_LABEL[status]}</span>
                </span>
                <span className="mt-auto flex items-baseline justify-between gap-2 pt-1.5">
                  <span className="min-w-0 break-words text-xl font-bold leading-tight tabular-nums text-ink">{counts[status].toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">part</small></span>
                  <span className="shrink-0 text-[11px] font-medium tabular-nums text-muted sm:text-xs">{percent(counts[status], kpis.partAktif)}</span>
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
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base"><ChartColumnIncreasing className="h-4 w-4 text-steel" aria-hidden="true" />Statistik operasional</h2>
            <p className="mt-0.5 text-xs text-muted">Ringkasan data site aktif.</p>
          </div>
          <div role="group" aria-label="Statistik operasional" className="grid min-w-0 auto-rows-fr grid-cols-2 items-stretch gap-2 sm:gap-2.5 lg:grid-cols-4">
        <MiniStat icon={PackageCheck} label="Masih terpasang" value={kpis.partAktif.toLocaleString("id-ID")} unit="part" hint={`${kpis.unitDipantau.toLocaleString("id-ID")} unit`} />
        <MiniStat icon={ClipboardList} label="Total ganti part" value={kpis.totalGanti.toLocaleString("id-ID")} unit="kali" hint="Seluruh riwayat" />
        <MiniStat icon={Truck} label="Jumlah unit" value={kpis.unitTerdaftar.toLocaleString("id-ID")} unit="unit" hint={`${kpis.unitDipantau.toLocaleString("id-ID")} ada riwayat`} />
        <MiniStat icon={Timer} label="Rata-rata umur pakai" value={umurRiwayat == null ? "-" : formatHm(umurRiwayat)} unit="HM" hint="Dari riwayat ganti" />
      </div>
        </div>
      </section>

      <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base"><History className="h-4 w-4 text-steel" aria-hidden="true" />Aktivitas terakhir</h2>
          <p className="mt-0.5 text-xs text-muted">Catatan terbaru dan yang perlu diperbaiki.</p>
        </div>

      </div>
      <section aria-label="Riwayat dan pemeriksaan catatan" className="grid min-w-0 items-stretch gap-3 lg:grid-cols-2">
        {perluDicek > 0 ? (
          <div id="catatan-dicek" className="min-w-0 scroll-mt-24 lg:h-full">
            <CheckList events={events} checks={checks} />
          </div>
        ) : null}
        <div className={perluDicek > 0 ? "min-w-0 lg:h-full" : "min-w-0 lg:col-span-2"}>
          <RecentInputs events={events} checks={checks} />
        </div>
      </section>

      <section aria-label="Grafik periode" className="min-w-0 space-y-3">
        <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,31rem)] lg:items-center">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base"><CalendarRange className="h-4 w-4 text-steel" aria-hidden="true" />Analisis jadwal</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">Jadwal ganti dan pemasangan part sesuai periode yang dipilih.</p>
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
        <div className="grid min-w-0 items-stretch gap-4 xl:grid-cols-2">
        <Panel compact icon={CalendarRange}
          title={span === "semua" ? "Jadwal ganti part · Semua tahun" : span === "tahun" ? `Jadwal ganti part · ${year}` : `Jadwal ganti part · ${monthLabel(picked)}`}
          note={
            span === "semua"
              ? "Jumlah jadwal per tahun, dibedakan berdasarkan status saat ini."
              : span === "tahun"
              ? `Januari sampai Desember ${year}. ${outsidePlan.toLocaleString("id-ID")} jadwal ada di tahun lain.`
              : "Jumlah jadwal per jenis part. Warna menunjukkan status saat ini."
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
            <div className="mt-3">
              <Link to="/monitoring" search={{ month: picked }} className={btnSecondary}>
                Buka daftar {monthLabel(picked)}
              </Link>
            </div>
          ) : null}
        </Panel>
        <Panel compact icon={PackageCheck}
          title={span === "semua" ? "Pemasangan part · Semua tahun" : span === "tahun" ? `Pemasangan part · ${year}` : `Pemasangan part · ${monthLabel(picked)}`}
          note={
            span === "semua"
              ? "Part aktif dikelompokkan menurut tahun pemasangan."
              : span === "tahun"
              ? `Masih terpasang dan dipasang pada ${year}. ${outsideInstall.toLocaleString("id-ID")} dipasang di tahun lain.`
              : "Status menunjukkan kondisi sekarang, bukan saat pemasangan."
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
            <div className="mt-3">
              <Link to="/monitoring" search={{ pasang: picked }} className={btnSecondary}>
                Buka yang dipasang {monthLabel(picked)}
              </Link>
            </div>
          ) : null}
        </Panel>
      </div>
      </section>

      <section aria-label="Peringkat part dan unit" className="min-w-0 space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base"><AlertTriangle className="h-4 w-4 text-steel" aria-hidden="true" />Peta perhatian</h2>
          <p className="mt-0.5 text-xs text-muted">Section, jenis part, dan unit dengan catatan ganti terbanyak.</p>
        </div>
        <section className="grid min-w-0 items-stretch gap-3 lg:grid-cols-2">
  <div className="min-w-0">
        <RankCard
          title="Section yang memerlukan perhatian"
          note="Diurutkan menurut jumlah part terpasang yang perlu perhatian."
          rows={sectionRows}
          empty="Belum ada part terpasang."
          onPick={name=>openParts("Section · "+name,aktif.filter(p=>p.status&&((p.section||p.site||"Tanpa lokasi").trim()||"Tanpa lokasi")===name))}
        />
  </div>
  <div className="min-w-0">
        <RankCard
          title="Part yang perlu perhatian"
          note="Berdasarkan status part terpasang. Ketuk untuk melihat detail."
          rows={componentRows}
          empty="Belum ada part terpasang."
          onPick={name=>openParts("Part · "+name,aktif.filter(p=>p.status&&(p.komponen.trim()||"Tanpa lokasi")===name),"plan",false)}
        />
        </div>
</section>
        <CardGrid cols="md:grid-cols-2 xl:grid-cols-3">
        <Panel compact icon={Truck} title="Unit paling sering ganti part" note="10 unit teratas, semua catatan ganti termasuk riwayat.">
          <RankBars rows={unitTop} onPick={row=>openParts("Riwayat ganti · "+row.name,parts.filter(p=>p.cn===row.name),"install")} name="Kali diganti" empty="Belum ada catatan ganti." mono slots={10} />
        </Panel>
        <Panel compact icon={Wrench} title="Alasan ganti terbanyak" note="10 kerusakan teratas dari semua catatan ganti.">
          <RankBars rows={problemTop} onPick={row=>openParts("Alasan ganti · "+row.name,parts.filter(p=>p.problem===row.name),"install")} name="Kali diganti" empty="Belum ada catatan ganti." slots={10} />
        </Panel>
        <div className="min-w-0 md:col-span-2 xl:col-span-1">
          <Panel compact icon={Layers3} title="Part terpasang per kategori unit" note="Hanya yang masih terpasang, 10 kategori teratas.">
            <RankBars rows={perKategori} onPick={row=>openParts("Kategori unit · "+row.name,aktif.filter(p=>p.kategori===row.name),"install")} name="Part terpasang" empty="Belum ada part terpasang." slots={10} />
          </Panel>
        </div>
      </CardGrid>
      </section>

      <section aria-label="Analisis umur part" className="min-w-0 space-y-4">
        <Panel compact icon={Timer} title="Umur pakai dibanding target SPO" note="Umur pakai dibanding target HM setiap part. Riwayat menampilkan umur aktual part yang telah diganti.">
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
          fontSize={10}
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
    return <EmptyState compact className="min-h-36" message="Belum ada part pada periode ini." />;
  }
  return (
    <>
    <FitBox>
      {(width) => {
        const narrow = width < 640;
        return (
          <ChartContainer touchTooltip={false} config={STATUS_CHART} className={narrow ? "h-64" : "h-72"}>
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
    <ChartDetailList items={months.map((row, index) => ({ key: `${row.label}-${index}`, label: statusDetailLabel(row.label, row), onPick: () => onPick(index) }))} />
    </>
  );
}

function NameBars({ rows, empty,onPick }: { rows: NameStatus[]; empty: string; onPick:(name:string)=>void }) {
  const pid = usePatternId();
  const shown = rows.slice(0, 8);
  if (shown.length === 0) return <EmptyState compact message={empty} />;
  return (
    <>
    <FitBox>
      {(width) => {
        const { axis, maxChars, lines } = wrapAxis(width, shown.map((row) => row.name));
        return (
        <ChartContainer touchTooltip={false} config={STATUS_CHART} style={{ height: Math.max(210, shown.length * 25 + lines * 12 + 58) }}>
            <BarChart layout="vertical" data={withTotals(shown)} margin={{ top: 4, right: 28, left: 0, bottom: 0 }}>
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis
                type="category"
                dataKey="name"
                width={axis}
                tick={<WrapTick maxChars={maxChars} mono={false} />}
                interval={0}
                axisLine={false}
                tickLine={false}
              />
              <ChartLegend content={<ChartLegendContent reverse />} verticalAlign="bottom" />
              {StatusPatternDefs({ prefix: pid })}
              {statusBars(pid, "right",index=>{if(shown[index])onPick(shown[index].name);})}
            </BarChart>
        </ChartContainer>
        );
      }}
    </FitBox>
    <ChartDetailList items={shown.map((row) => ({ key: row.name, label: statusDetailLabel(row.name, row), onPick: () => onPick(row.name) }))} />
    </>
  );
}

function pickRanks(rows: ReturnType<typeof rankGroups>) {
  const risky = rows.filter((row) => row.attention > 0);
  return (risky.length > 0 ? risky : rows).slice(0, 6);
}

function MiniStat({ label, value, unit, hint, icon }: { label: string; value: string; unit: string; hint: string; icon: LucideIcon }) {
  return <KpiCard label={label} value={value} unit={unit} hint={hint} icon={icon} tone="neutral" className="h-full" />;
}

/** Quick cards in the narrow right column: stack icon over text from xl so labels don't wrap. */
const QUICK = "xl:flex-col xl:items-start xl:justify-center xl:gap-2";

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
      <StatusKey />
      {rows.length === 0 ? (
        <EmptyState compact className="mt-3" message={empty} />
      ) : (
        <ol className="mt-3 space-y-3">
          {rows.map((row) => (
            <li key={row.name}>
              <button type="button" onClick={()=>onPick(row.name)} className="block min-h-10 w-full rounded-md py-1 text-left hover:bg-soft">
                <span className="mb-1 flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1 px-1 text-xs sm:text-sm">
                  <span className="min-w-0 break-words font-medium leading-snug">{row.name}</span>
                  <span className="max-w-full break-words text-right font-mono text-[11px] tabular-nums text-muted">
                    {row.attention > 0 ? `${row.attention} part perlu perhatian` : `${row.total} part aman`} · {row.total} part total
                  </span>
                </span>
                <span className="block px-1 pb-1">
                  <StackMeter counts={row.counts} />
                </span>
              </button>
            </li>
          ))}
        </ol>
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
  search: { status?: "aksi"; month?: string };
  more: number;
}) {
  return (
    <section className="flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card shadow-sm">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-line px-3.5 py-2.5 sm:px-4 sm:py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><ListChecks className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" />{title}</h2>
        {more > 0 ? (
          <Link to={href} search={search} className="-my-2 inline-flex min-h-10 items-center text-sm text-steel">
            {more} lainnya
          </Link>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <div className="p-3"><EmptyState compact message={empty} /></div>
      ) : (
        <ul>
          {rows.map((row) => {
            const days = row.tglPlan ? daysFrom(today, row.tglPlan) : null;
            return (
              <li key={row.id} className="border-b border-line last:border-b-0">
                <Link to="/unit/$cn" params={{ cn: row.cn }} className="flex min-h-12 min-w-0 flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2 transition-colors hover:bg-soft/60 focus-visible:outline-2 focus-visible:outline-offset-2 sm:flex-nowrap sm:px-4">
                  <span className="min-w-0 flex-1 break-words">
                    <span className="block break-all font-mono text-xs font-semibold sm:text-sm">{row.cn}</span>
                    <span className="block break-words text-xs leading-relaxed text-muted">
                      {row.komponen}
                      {row.section ? ` · ${row.section}` : ""}
                      {displaySisaHm(row, today) != null ? ` · sisa ${formatHm(displaySisaHm(row, today)!)} HM` : ""}
                    </span>
                  </span>
                  <span className="min-w-0 max-w-full shrink-0 break-words text-right">
                    <StatusBadge status={row.status} />
                    <span className="mt-1 block break-words text-[11px] leading-snug text-muted">{days == null ? formatDate(row.tglPlan) : relativeDay(days)}</span>
                  </span>
                </Link>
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
 const date=now?new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(now):"—";
 const time=now?new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Makassar",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(now):"--:--:--";
 return <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-line/60 pt-1.5 text-[11px] text-muted">
   <span className="inline-flex min-w-0 items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 shrink-0 text-steel" aria-hidden="true"/>{date}</span>
   <span className="inline-flex shrink-0 items-center gap-1.5"><Timer className="h-3.5 w-3.5 text-steel" aria-hidden="true"/><span className="font-semibold tabular-nums text-ink">{time}</span><span>WITA</span></span>
 </div>;
}
