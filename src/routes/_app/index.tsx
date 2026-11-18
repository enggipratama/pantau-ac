import { Activity, ArrowUpRight, BookOpen, CalendarDays, CalendarClock, ClipboardCheck, Layers3, LayoutDashboard, ShieldAlert, ChevronRight, PackageCheck, ClipboardList, Truck, Timer, type LucideIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useSnapshot } from "@/lib/role";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { WrapTick } from "@/components/excel-charts";
import { wrapAxis } from "@/lib/wrap-label";
import { FitBox } from "@/components/fit-chart";
import { PeriodPicker, type PeriodSpan } from "@/components/period-picker";
import { CardGrid, Panel, StackMeter, StatusGuide, StatusKey, StatusPatternDefs, StatusSwatch } from "@/components/viz";
import { statusSvgFill } from "@/lib/status-style";
import { StatusBadge, StatusIcon } from "@/components/ui";
import { btnSecondary } from "@/lib/button-style";
import { Alert } from "@/components/alert";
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
import { CheckList, LifetimeBars, RankBars, RecentInputs } from "@/components/excel-charts";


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
  const data = useSnapshot();
  const { kpis, parts, units, events, problems, categories } = data;
  const masterComponents = data.components;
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
  const slices = (Object.keys(SLICE_LABEL) as StatusName[])
    .map((key) => ({ key, name: SLICE_LABEL[key], n: counts[key] }))
    .filter((slice) => slice.n > 0);
  const oldestOverdue = urgent.find((part) => part.status === "OVERDUE");
  const overdueDays = oldestOverdue?.tglPlan ? Math.abs(daysFrom(kpis.today, oldestOverdue.tglPlan)) : null;
  const unitOverdue = new Set(aktif.filter((part) => part.status === "OVERDUE").map((part) => part.cn)).size;
  const bannerLink = "inline-flex min-h-10 items-center gap-1 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2";

  return (
    <div className="min-w-0 space-y-5 pb-2 sm:space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
        <p className="mb-2 hidden items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-steel md:flex"><LayoutDashboard className="h-3.5 w-3.5" /> Overview / Monitoring AC</p>
        <h1 className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-ink sm:text-2xl"><CalendarDays className="h-6 w-6 shrink-0 text-steel" aria-hidden="true" />Hari ini</h1>
        <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">Data per {formatDate(kpis.today)} · Berdasarkan komponen yang masih terpasang.</p>
        </div>
        <Link to="/monitoring" className="hidden min-h-11 items-center gap-2 rounded-xl border border-line bg-card px-4 text-sm font-semibold text-steel shadow-sm hover:border-steel sm:inline-flex">Lihat monitoring <ArrowUpRight className="h-4 w-4" /></Link>
      </div>

      <section aria-label="Ringkasan operasional hari ini" className="grid min-w-0 items-stretch gap-3 xl:grid-cols-12 xl:gap-4">
        <div className="min-w-0 xl:col-span-7">
          <section className="relative flex h-full min-w-0 flex-col overflow-hidden rounded-[1.6rem] bg-steel px-5 py-5 text-steel-ink shadow-sm sm:px-7 sm:py-7 lg:min-h-[17rem]">
        <div className="pointer-events-none absolute -bottom-14 -right-10 h-48 w-48 rounded-full border-[28px] border-white/5 sm:h-64 sm:w-64" aria-hidden="true" />
        <div className="pointer-events-none absolute bottom-3 right-5 text-white/[0.08]" aria-hidden="true"><Layers3 className="h-28 w-28 md:h-36 md:w-36" strokeWidth={1} /></div>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-steel-ink/75"><Activity className="h-4 w-4" /> Prioritas penggantian</p>
        <p className="relative mt-4 max-w-3xl text-balance text-[clamp(1.18rem,2.1vw,1.85rem)] font-bold leading-tight">
          {aksi === 0
            ? "Belum ada komponen lewat jadwal atau perlu segera disiapkan."
            : `${aksi.toLocaleString("id-ID")} komponen pada ${unitAksi.toLocaleString("id-ID")} unit memerlukan tindak lanjut. ${counts.OVERDUE.toLocaleString("id-ID")} komponen sudah melewati jadwal ganti.`}
        </p>
        {worst?.tglPlan ? (
          <p className="relative mt-3 max-w-xl break-words text-xs leading-relaxed text-steel-ink/85 sm:text-sm">
            {daysFrom(kpis.today, worst.tglPlan) < 0 ? "Paling lama lewat jadwal:" : "Jadwal terdekat:"}{" "}
            <Link to="/unit/$cn" params={{ cn: worst.cn }} className="break-all font-mono underline decoration-steel-ink/40">
              {worst.cn}
            </Link>{" "}
            {worst.komponen}, {relativeDay(daysFrom(kpis.today, worst.tglPlan))}.
          </p>
        ) : null}
        <p className="relative mt-auto break-words pt-4 text-xs leading-relaxed text-steel-ink/80 sm:text-sm">
          {kpis.bulanDepan.toLocaleString("id-ID")} komponen dijadwalkan ganti {kpis.bulanDepanLabel}.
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
                {tanpaHm.toLocaleString("id-ID")} komponen belum ada angka HM.
              </Link>
            </>
          ) : null}
          {tanpaAngka > 0
            ? ` ${tanpaAngka.toLocaleString("id-ID")} komponen belum punya jadwal karena target HM atau HM per hari kosong.`
            : ""}
        </p>
      </section>
        </div>
        <div className="min-w-0 xl:col-span-5">
          <section className="grid h-full min-w-0 auto-rows-fr grid-cols-2 items-stretch gap-2.5 sm:gap-3" aria-label="Ringkasan cepat">
        <Link to="/monitoring" search={{ status: "OVERDUE" }} className="group flex min-h-[7.8rem] min-w-0 flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-card p-3.5 shadow-sm transition-colors hover:border-steel/35 hover:bg-soft/60 focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-[8.3rem] sm:p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-danger"><ShieldAlert className="h-5 w-5" aria-hidden="true" /></span>
          <span className="min-w-0 w-full"><span className="block break-words text-xs font-medium leading-snug text-muted">Lewat jadwal</span><span className="mt-1.5 block text-2xl font-bold leading-none tabular-nums text-ink sm:text-3xl">{counts.OVERDUE.toLocaleString("id-ID")}</span></span>
          
        </Link>
        {perluDicek > 0 ? (
          <a href="#catatan-dicek" className="group flex min-h-[7.8rem] min-w-0 flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-card p-3.5 shadow-sm transition-colors hover:border-steel/35 hover:bg-soft/60 focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-[8.3rem] sm:p-4" aria-label={`${perluDicek} catatan perlu diperiksa, lihat detail`}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber"><ClipboardCheck className="h-5 w-5" aria-hidden="true" /></span>
            <span className="min-w-0 w-full"><span className="block text-xs font-medium text-muted">Periksa catatan</span><span className="mt-1.5 block text-2xl font-bold leading-none tabular-nums text-ink sm:text-3xl">{perluDicek}</span></span>
            
          </a>
        ) : (
          <div className="group flex min-h-[7.8rem] min-w-0 flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-card p-3.5 shadow-sm transition-colors hover:border-steel/35 hover:bg-soft/60 focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-[8.3rem] sm:p-4" aria-label="Semua catatan OK">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-50 text-ok"><ClipboardCheck className="h-6 w-6" aria-hidden="true" /></span>
            <span className="min-w-0 w-full"><span className="block text-xs font-medium text-muted">Periksa catatan</span><span className="mt-1.5 block text-2xl font-bold leading-none tabular-nums text-ink sm:text-3xl">0</span><span className="block text-[11px] text-ok">Semua OK</span></span>
          </div>
        )}
        <Link to="/monitoring" search={{ month: nextKey }} className="group flex min-h-[7.8rem] min-w-0 flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-card p-3.5 shadow-sm transition-colors hover:border-steel/35 hover:bg-soft/60 focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-[8.3rem] sm:p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-700"><CalendarClock className="h-6 w-6" aria-hidden="true" /></span>
          <span className="min-w-0 w-full"><span className="block text-xs font-medium text-muted">Jadwal {kpis.bulanDepanLabel}</span><span className="mt-1.5 block text-2xl font-bold leading-none tabular-nums text-ink sm:text-3xl">{kpis.bulanDepan.toLocaleString("id-ID")}</span></span>
          
        </Link>
        <Link to="/master" search={{ catatan: "belum" }} className="group flex min-h-[7.8rem] min-w-0 flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-card p-3.5 shadow-sm transition-colors hover:border-steel/35 hover:bg-soft/60 focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-[8.3rem] sm:p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700"><Layers3 className="h-6 w-6" aria-hidden="true" /></span>
          <span className="min-w-0 w-full"><span className="block text-xs font-medium text-muted">Unit tanpa catatan</span><span className="mt-1.5 block text-2xl font-bold leading-none tabular-nums text-ink sm:text-3xl">{belum.toLocaleString("id-ID")}</span></span>
          
        </Link>
      </section>
        </div>
      </section>

      {counts.OVERDUE > 0 || perluDicek > 0 ? (
        <CardGrid gap="gap-3" cols={counts.OVERDUE > 0 && perluDicek > 0 ? "md:grid-cols-2" : "md:grid-cols-1"}>
          {counts.OVERDUE > 0 ? (
            <Alert
              tone="danger"
              live="status"
              title={`${unitOverdue.toLocaleString("id-ID")} unit lewat jadwal ganti`}
              action={
                <Link to="/monitoring" search={{ status: "OVERDUE" }} className={`${bannerLink} text-danger`}>
                  Cek sekarang →
                </Link>
              }
            >
              {counts.OVERDUE.toLocaleString("id-ID")} komponen telah melewati jadwal penggantian
              {overdueDays != null ? `, paling lama ${overdueDays.toLocaleString("id-ID")} hari` : ""}.
            </Alert>
          ) : null}
          {perluDicek > 0 ? (
            <Alert
              tone="warning"
              compact
              className="dashboard-priority-notice"
              title={`${perluDicek.toLocaleString("id-ID")} catatan perlu dicek`}
              action={
                <a href="#catatan-dicek" className={`${bannerLink} text-amber`}>
                  Lihat catatannya →
                </a>
              }
            >
              Periksa HM, tanggal, atau kelengkapan data pada catatan yang ditandai.
            </Alert>
          ) : null}
        </CardGrid>
      ) : null}

      <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-ink sm:text-base">Tindak lanjut</h2>
          <p className="mt-0.5 text-xs text-muted">Komponen prioritas dan jadwal penggantian berikutnya.</p>
        </div>
      </div>
      <section aria-label="Tindak lanjut operasional" className="grid min-w-0 items-stretch gap-4 lg:grid-cols-12">
  <div className="min-w-0 lg:col-span-7">
        <PartList
          title="Siapkan sekarang"
          empty="Tidak ada komponen yang segera atau sudah lewat jadwal."
          rows={urgent.slice(0, 4)}
          today={kpis.today}
          href="/monitoring"
          search={{ status: "aksi" }}
          more={Math.max(0, urgent.length - 4)}
        />
  </div>
  <div className="min-w-0 lg:col-span-5">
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

      <section aria-label="Kondisi aset dan statistik" className="grid min-w-0 items-stretch gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <section aria-labelledby="status-summary-title" className="flex h-full min-w-0 flex-col gap-3">
        <div>
          <h2 id="status-summary-title" className="text-sm font-bold text-ink sm:text-base">Status komponen</h2>
          <p className="mt-0.5 text-xs text-muted">{kpis.partAktif.toLocaleString("id-ID")} komponen aktif. Pilih status untuk melihat daftar.</p>
        </div>
        <ul className="grid min-w-0 flex-1 auto-rows-fr grid-cols-2 items-stretch gap-2.5 sm:gap-3">
          {(Object.keys(SLICE_LABEL) as StatusName[]).map((status) => (
            <li key={status} className="min-w-0">
              <Link
                to="/monitoring"
                search={{ status }}
                aria-label={`${SLICE_LABEL[status]}: ${counts[status].toLocaleString("id-ID")} komponen, ${percent(counts[status], kpis.partAktif)}`}
                className="flex h-full min-h-[7rem] min-w-0 flex-col justify-between gap-3 rounded-2xl border border-line bg-card p-3 shadow-sm transition-colors hover:border-steel/40 hover:bg-soft/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel sm:p-4"
              >
                <span className="flex min-w-0 items-start gap-2">
                  <StatusSwatch status={status} className="mt-1 h-3.5 w-3.5" />
                  <StatusIcon status={status} className="mt-0.5 h-4 w-4 shrink-0 text-ink/70" />
                  <span className="min-w-0 break-words text-xs font-semibold leading-snug text-ink sm:text-sm">{SLICE_LABEL[status]}</span>
                </span>
                <span className="flex items-end justify-between gap-2">
                  <span className="min-w-0 break-words text-xl font-bold leading-tight tabular-nums text-ink sm:text-2xl">{counts[status].toLocaleString("id-ID")}</span>
                  <span className="shrink-0 text-[11px] font-medium tabular-nums text-muted sm:text-xs">{percent(counts[status], kpis.partAktif)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {slices.length === 0 ? <p className="text-xs text-muted">Belum ada komponen dengan status. Isi angka HM di Catat agar jadwal terhitung.</p> : null}
      </section>
        </div>
        <div className="flex h-full min-w-0 flex-col lg:col-span-5">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-ink sm:text-base">Statistik operasional</h2>
            <p className="mt-0.5 text-xs text-muted">Angka kumulatif dari data site yang dipilih.</p>
          </div>
          <dl aria-label="Statistik operasional" className="grid min-w-0 flex-1 auto-rows-fr grid-cols-2 items-stretch gap-2.5 sm:gap-3">
        <MiniStat icon={PackageCheck} label="Masih terpasang" value={kpis.partAktif.toLocaleString("id-ID")} hint={`${kpis.unitDipantau} unit`} />
        <MiniStat icon={ClipboardList} label="Total riwayat ganti" value={kpis.totalGanti.toLocaleString("id-ID")} hint="semua catatan" />
        <MiniStat icon={Truck} label="Jumlah unit" value={kpis.unitTerdaftar.toLocaleString("id-ID")} hint={`${kpis.unitDipantau.toLocaleString("id-ID")} punya data ganti`} />
        <MiniStat icon={Timer} label="Rata-rata umur riwayat" value={umurRiwayat == null ? "-" : `${formatHm(umurRiwayat)} HM`} hint="antar-ganti" />
      </dl>
        </div>
      </section>

      <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-ink sm:text-base">Aktivitas terakhir</h2>
          <p className="mt-0.5 text-xs text-muted">Riwayat pencatatan dan pemeriksaan kualitas data.</p>
        </div>
        <Link to="/panduan" className="inline-flex min-h-12 w-fit max-w-full items-center gap-2.5 rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm text-ink shadow-sm transition-colors hover:border-steel/40 hover:bg-soft/40 focus-visible:outline-2 focus-visible:outline-offset-2 sm:px-4">
        <BookOpen className="h-5 w-5 shrink-0 text-steel" aria-hidden="true" />
        <span className="min-w-0"><span className="block text-sm font-semibold">Panduan penggunaan</span><span className="block text-xs text-muted">Cara mencatat dan memantau komponen</span></span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
      </Link>
      </div>
      <section className="grid min-w-0 items-stretch gap-4 lg:grid-cols-12">
  <div className="min-w-0 lg:col-span-7">
        <RecentInputs events={events} checks={checks} />
  </div>
  <div className="min-w-0 lg:col-span-5">
        {perluDicek > 0 ? (
          <div id="catatan-dicek" className="min-w-0 scroll-mt-20">
            <CheckList events={events} checks={checks} />
          </div>
        ) : (
          <StatusGuideCompact />
        )}
        </div>
</section>

      <section aria-label="Grafik periode" className="min-w-0 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-ink sm:text-base">Analisis jadwal</h2>
          <p className="mt-0.5 text-xs text-muted">Tren penggantian dan pemasangan komponen berdasarkan periode.</p>
        </div>
        <section className="space-y-3" aria-label="Analisis jadwal dan pemasangan">
        <p className="text-xs leading-relaxed text-muted">Filter periode hanya berlaku untuk dua grafik jadwal dan pemasangan di bawah. Ringkasan Hari ini tetap berdasarkan data saat ini.</p>
        <PeriodPicker
          years={years}
          year={year}
          span={span}
          monthNum={monthNum}
          onYear={setYear}
          onSpan={setSpan}
          onMonth={setMonthNum}
        />
      </section>
        <div className="grid min-w-0 items-stretch gap-4 xl:grid-cols-2">
        <Panel
          title={span === "semua" ? "Kapan jadwal ganti menumpuk, semua tahun?" : span === "tahun" ? `Kapan jadwal ganti menumpuk di ${year}?` : `Komponen apa yang dijadwalkan ${monthLabel(picked)}?`}
          note={
            span === "semua"
              ? "Jumlah jadwal per tahun, dibedakan berdasarkan status saat ini."
              : span === "tahun"
              ? `Januari sampai Desember ${year}. ${outsidePlan.toLocaleString("id-ID")} jadwal ada di tahun lain.`
              : "Jumlah jadwal per komponen. Warna menunjukkan status saat ini."
          }
        >
          {span === "semua" ? (
            <StatusBars months={plannedYears} />
          ) : span === "tahun" ? (
            <StatusBars months={planned} />
          ) : (
            <NameBars rows={plannedNames} empty="Tidak ada jadwal ganti pada bulan ini." />
          )}
          {span === "bulan" ? (
            <div className="mt-3">
              <Link to="/monitoring" search={{ month: picked }} className={btnSecondary}>
                Buka daftar {monthLabel(picked)}
              </Link>
            </div>
          ) : null}
        </Panel>
        <Panel
          title={span === "semua" ? "Tahun berapa komponen yang sekarang terpasang dipasang?" : span === "tahun" ? `Komponen mana yang dipasang pada ${year}?` : `Apa yang dipasang ${monthLabel(picked)}?`}
          note={
            span === "semua"
              ? "Komponen aktif berdasarkan tahun pemasangannya."
              : span === "tahun"
              ? `Masih terpasang dan dipasang pada ${year}. ${outsideInstall.toLocaleString("id-ID")} dipasang di tahun lain.`
              : "Status menunjukkan kondisi sekarang, bukan saat pemasangan."
          }
        >
          {span === "semua" ? (
            <StatusBars months={installedYears} />
          ) : span === "tahun" ? (
            <StatusBars months={installed} />
          ) : (
            <NameBars rows={installedNames} empty="Tidak ada komponen yang dipasang pada bulan ini." />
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

      <section aria-label="Peringkat komponen dan unit" className="min-w-0 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-ink sm:text-base">Peta perhatian</h2>
          <p className="mt-0.5 text-xs text-muted">Section, komponen, dan unit dengan aktivitas penggantian terbanyak.</p>
        </div>
        <section className="grid min-w-0 items-stretch gap-4 lg:grid-cols-12">
  <div className="min-w-0 lg:col-span-7">
        <RankCard
          title="Section yang memerlukan perhatian"
          note="Urutan mengikuti tingkat risiko penggantian komponen aktif."
          rows={sectionRows}
          empty="Belum ada komponen terpasang."
          searchOf={(name) => ({ section: name })}
        />
  </div>
  <div className="min-w-0 lg:col-span-5">
        <RankCard
          title="Komponen yang memerlukan perhatian"
          note="Berdasarkan status komponen terpasang; pilih untuk melihat seluruh status komponen tersebut."
          rows={componentRows}
          empty="Belum ada komponen terpasang."
          searchOf={(name) => ({ komponen: name })}
        />
        </div>
</section>
        <CardGrid cols="md:grid-cols-2 xl:grid-cols-3">
        <Panel title="Unit paling sering ganti komponen" note="10 unit teratas, semua catatan ganti termasuk riwayat.">
          <RankBars rows={unitTop} name="Kali diganti" empty="Belum ada catatan ganti." mono />
        </Panel>
        <Panel title="Alasan ganti terbanyak" note="10 kerusakan teratas dari semua catatan ganti.">
          <RankBars rows={problemTop} name="Kali diganti" empty="Belum ada catatan ganti." />
        </Panel>
        <div className="min-w-0 md:col-span-2 xl:col-span-1">
          <Panel title="Komponen terpasang per kategori unit" note="Hanya yang masih terpasang, 10 kategori teratas.">
            <RankBars rows={perKategori} name="Komponen terpasang" empty="Belum ada komponen terpasang." />
          </Panel>
        </div>
      </CardGrid>
      </section>

      <section aria-label="Analisis umur komponen" className="min-w-0 space-y-4">
        <Panel title="Umur pakai dibanding target SPO" note="Per komponen, dibanding target SPO masing-masing (100%). Riwayat = umur nyata part yang sudah diganti lagi.">
        <LifetimeBars rows={lifetime} />
      </Panel>
      </section>

      <details className="group rounded-2xl border border-line bg-card shadow-sm">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-semibold text-steel focus-visible:outline-2 focus-visible:outline-offset-2">Panduan arti status <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden="true" /></summary>
        <div className="border-t border-line p-3 sm:p-4"><StatusGuide /></div>
      </details>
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

/** Stacked status bars; a thin card-colored stroke separates segments, "Segera" is striped. The total sits at the end of the stack. */
function statusBars(pid: string, totalAt: "top" | "right") {
  const keys = Object.keys(SLICE_LABEL) as StatusName[];
  return keys.map((key, index) => (
    <Bar
      key={key}
      dataKey={key}
      name={SLICE_LABEL[key]}
      stackId="status"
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

function StatusBars({ months }: { months: ({ label: string } & StatusCounts)[] }) {
  const pid = usePatternId();
  if (!months.some((row) => row.AMAN + row["PREPARE PART"] + row["URGENT PREPARE"] + row.OVERDUE > 0)) {
    return <div className="flex min-h-36 items-center justify-center rounded-xl bg-soft/50 px-4 text-center text-sm text-muted">Belum ada komponen untuk periode ini.</div>;
  }
  return (
    <FitBox>
      {(width) => {
        const narrow = width < 640;
        return (
          <ChartContainer config={STATUS_CHART} className={narrow ? "h-64" : "h-72"}>
              <BarChart data={withTotals(months)} margin={{ top: 18, right: 4, left: 4, bottom: 0 }}>
                <XAxis
                  dataKey="label"
                  interval={0}
                  tick={{ fontSize: narrow ? 10 : 12 }}
                  tickFormatter={undefined}
                  height={30}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis allowDecimals={false} width={narrow ? 40 : 44} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <ChartTooltip content={<ChartTooltipContent />} cursor={{ fill: "var(--color-soft)" }} />
                <ChartLegend content={<ChartLegendContent reverse />} verticalAlign="bottom" />
                {StatusPatternDefs({ prefix: pid })}
                {statusBars(pid, "top")}
              </BarChart>
          </ChartContainer>
        );
      }}
    </FitBox>
  );
}

function NameBars({ rows, empty }: { rows: NameStatus[]; empty: string }) {
  const pid = usePatternId();
  const shown = rows.slice(0, 8);
  if (shown.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <FitBox>
      {(width) => {
        const { axis, maxChars, lines } = wrapAxis(width, shown.map((row) => row.name));
        return (
        <ChartContainer config={STATUS_CHART} style={{ height: Math.max(210, shown.length * 25 + lines * 12 + 58) }}>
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
              <ChartTooltip content={<ChartTooltipContent />} cursor={{ fill: "var(--color-soft)" }} />
              <ChartLegend content={<ChartLegendContent reverse />} verticalAlign="bottom" />
              {StatusPatternDefs({ prefix: pid })}
              {statusBars(pid, "right")}
            </BarChart>
        </ChartContainer>
        );
      }}
    </FitBox>
  );
}

function pickRanks(rows: ReturnType<typeof rankGroups>) {
  const risky = rows.filter((row) => row.attention > 0);
  return (risky.length > 0 ? risky : rows).slice(0, 6);
}

function StatusGuideCompact() {
  return (
    <Panel title="Semua catatan OK" note="Tidak ada catatan yang angkanya bertabrakan atau belum lengkap.">
      <Link to="/panduan" className={btnSecondary}>Baca panduan</Link>
    </Panel>
  );
}

function MiniStat({ label, value, hint, icon: Icon }: { label: string; value: string; hint: string; icon?: LucideIcon }) {
  return (
    <div className="flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card p-3 shadow-sm sm:p-4">
      <dt className="flex min-w-0 items-start gap-1.5 break-words text-[11px] leading-snug text-muted sm:text-xs">{Icon ? <Icon className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /> : null}{label}</dt>
      <dd className="mt-auto min-w-0 break-words pt-3 text-xl font-bold leading-tight tabular-nums sm:text-2xl">
        {value}<span className="mt-2 block break-words font-sans text-xs font-normal leading-snug text-muted">{hint}</span>
      </dd>
    </div>
  );
}

function RankCard({
  title,
  note,
  rows,
  empty,
  searchOf,
}: {
  title: string;
  note: string;
  rows: { name: string; counts: StatusCounts; total: number; attention: number }[];
  empty: string;
  searchOf: (name: string) => { section?: string; komponen?: string };
}) {
  return (
    <Panel title={title} note={note}>
      <StatusKey />
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{empty}</p>
      ) : (
        <ol className="mt-3 space-y-3">
          {rows.map((row) => (
            <li key={row.name}>
              <Link to="/monitoring" search={searchOf(row.name)} className="block min-h-11 rounded-md py-1 hover:bg-soft">
                <span className="mb-1 flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1 px-1 text-xs sm:text-sm">
                  <span className="min-w-0 break-words font-medium leading-snug">{row.name}</span>
                  <span className="max-w-full break-words text-right font-mono text-[11px] tabular-nums text-muted">
                    {row.attention > 0 ? `${row.attention} perlu perhatian` : `${row.total} aman`} · {row.total}
                  </span>
                </span>
                <span className="block px-1 pb-1">
                  <StackMeter counts={row.counts} />
                </span>
              </Link>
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
        <h2 className="text-sm font-semibold">{title}</h2>
        {more > 0 ? (
          <Link to={href} search={search} className="-my-2 inline-flex min-h-11 items-center text-sm text-steel">
            {more} lainnya
          </Link>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted">{empty}</p>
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
                      {row.sisaHm != null ? ` · sisa ${formatHm(row.sisaHm)} HM` : ""}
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
