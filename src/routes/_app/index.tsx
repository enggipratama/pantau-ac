import { Activity, ArrowUpRight, BookOpen, CalendarDays, CalendarClock, ClipboardCheck, Clock3, Layers3, LayoutDashboard, ShieldAlert, ChevronRight, PackageCheck, ClipboardList, Truck, Timer, type LucideIcon } from "lucide-react";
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

/** Phones: month initials (J F M …) flat at 11px instead of tilted 10px labels; years stay whole. */
function shortTick(value: string) {
  return /^\d{4}$/.test(value) ? value : value.slice(0, 1);
}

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
  const aktif = parts.filter((part) => part.aktif);
  const counts = countStatus(aktif);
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
  const bannerLink = "inline-flex min-h-11 items-center font-semibold underline underline-offset-4";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
        <p className="mb-2 hidden items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-steel md:flex"><LayoutDashboard className="h-3.5 w-3.5" /> Overview / Monitoring AC</p>
        <h1 className="flex items-center gap-3 text-2xl font-semibold"><CalendarDays className="h-8 w-8 shrink-0 text-steel md:hidden" aria-hidden="true" />Hari ini</h1>
        <p className="mt-1 text-sm text-muted">Per {formatDate(kpis.today)}. Yang dihitung hanya komponen yang masih terpasang.</p>
        </div>
        <Link to="/monitoring" className="hidden min-h-11 items-center gap-2 rounded-xl border border-line bg-card px-4 text-sm font-semibold text-steel shadow-sm hover:border-steel md:inline-flex">Lihat monitoring <ArrowUpRight className="h-4 w-4" /></Link>
      </div>

      {counts.OVERDUE > 0 || perluDicek > 0 ? (
        <CardGrid gap="gap-2" cols="md:grid-cols-2">
          {counts.OVERDUE > 0 ? (
            <Alert
              tone="danger"
              live="status"
              className="hidden md:flex"
              title={`${unitOverdue.toLocaleString("id-ID")} unit lewat jadwal ganti`}
              action={
                <Link to="/monitoring" search={{ status: "OVERDUE" }} className={`${bannerLink} text-danger`}>
                  Cek sekarang →
                </Link>
              }
            >
              {counts.OVERDUE.toLocaleString("id-ID")} komponen sudah lewat tanggal ganti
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
              Angka HM atau tanggalnya tidak cocok dengan catatan lain unit itu.
            </Alert>
          ) : null}
        </CardGrid>
      ) : null}

      <section className="relative overflow-hidden rounded-[1.3rem] bg-steel px-4 py-4 text-steel-ink shadow-[0_15px_45px_rgba(18,44,68,0.15)] sm:px-7 sm:py-7">
        <div className="pointer-events-none absolute -bottom-14 -right-10 h-48 w-48 rounded-full border-[28px] border-white/5 sm:h-64 sm:w-64" aria-hidden="true" />
        <div className="pointer-events-none absolute bottom-3 right-5 text-white/10" aria-hidden="true"><Layers3 className="h-28 w-28 md:h-36 md:w-36" strokeWidth={1} /></div>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-steel-ink/75"><Activity className="h-4 w-4" /> Yang harus disiapkan</p>
        <p className="relative mt-2 max-w-4xl text-[clamp(1rem,3.8vw,1.25rem)] font-bold text-pretty leading-snug sm:text-2xl">
          {aksi === 0
            ? "Tidak ada komponen yang jatuh tempo dalam sebulan."
            : `${aksi.toLocaleString("id-ID")} komponen di ${unitAksi.toLocaleString("id-ID")} unit jatuh tempo dalam sebulan. ${counts.OVERDUE.toLocaleString("id-ID")} sudah lewat tanggal ganti.`}
        </p>
        {worst?.tglPlan ? (
          <p className="mt-2 text-xs text-pretty text-steel-ink/80 sm:text-sm">
            {daysFrom(kpis.today, worst.tglPlan) < 0 ? "Paling lama lewat jadwal:" : "Jadwal terdekat:"}{" "}
            <Link to="/unit/$cn" params={{ cn: worst.cn }} className="font-mono underline decoration-steel-ink/40">
              {worst.cn}
            </Link>{" "}
            {worst.komponen}, {relativeDay(daysFrom(kpis.today, worst.tglPlan))}.
          </p>
        ) : null}
        <p className="mt-2 hidden text-sm text-pretty text-steel-ink/80 md:block">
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

      <div className="hidden md:block"><CardGrid>
        <PartList
          title="Siapkan sekarang"
          empty="Tidak ada komponen yang segera atau sudah lewat jadwal."
          rows={urgent.slice(0, 8)}
          today={kpis.today}
          href="/monitoring"
          search={{ status: "aksi" }}
          more={Math.max(0, urgent.length - 8)}
        />
        <PartList
          title={`Jadwal ${kpis.bulanDepanLabel}`}
          empty="Tidak ada jadwal ganti di bulan depan."
          rows={next.slice(0, 8)}
          today={kpis.today}
          href="/monitoring"
          search={{ month: nextKey }}
          more={Math.max(0, next.length - 8)}
        />
      </CardGrid></div>

      <section className="grid grid-cols-2 gap-2.5 md:hidden" aria-label="Ringkasan cepat">
        <Link to="/monitoring" search={{ status: "OVERDUE" }} className="flex min-h-[5.75rem] min-w-0 items-center gap-2 rounded-2xl border border-line bg-card p-3 shadow-sm sm:gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full sm:h-12 sm:w-12 bg-red-50 text-danger"><ShieldAlert className="h-5 w-5" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><span className="block text-xs font-medium text-muted">Lewat jadwal</span><span className="mt-1 block text-xl font-bold tabular-nums min-[420px]:text-2xl">{counts.OVERDUE}</span></span>
          <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted min-[390px]:block" aria-hidden="true" />
        </Link>
        {perluDicek > 0 ? (
          <a href="#catatan-dicek" className="flex min-h-[5.5rem] min-w-0 items-center gap-2 rounded-2xl border border-line bg-card p-2.5 sm:gap-3 sm:p-3" aria-label={`${perluDicek} catatan perlu diperiksa, lihat detail`}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full min-[420px]:h-10 min-[420px]:w-10 bg-amber-50 text-amber"><ClipboardCheck className="h-6 w-6" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1"><span className="block text-xs font-medium text-muted">Catatan dicek</span><span className="mt-1 block text-xl font-bold tabular-nums min-[420px]:text-2xl">{perluDicek}</span></span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          </a>
        ) : (
          <div className="flex min-h-[5.5rem] min-w-0 items-center gap-2 rounded-2xl border border-line bg-card p-2.5 sm:gap-3 sm:p-3" aria-label="Semua catatan OK">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full min-[420px]:h-10 min-[420px]:w-10 bg-green-50 text-ok"><ClipboardCheck className="h-6 w-6" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1"><span className="block text-xs font-medium text-muted">Catatan dicek</span><span className="mt-1 block text-xl font-bold tabular-nums min-[420px]:text-2xl">0</span><span className="block text-[11px] text-ok">Semua OK</span></span>
          </div>
        )}
        <Link to="/monitoring" search={{ month: nextKey }} className="flex min-h-[5.5rem] min-w-0 items-center gap-2 rounded-2xl border border-line bg-card p-2.5 sm:gap-3 sm:p-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full min-[420px]:h-10 min-[420px]:w-10 bg-sky-50 text-sky-700"><CalendarClock className="h-6 w-6" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><span className="block text-xs font-medium text-muted">Jadwal {kpis.bulanDepanLabel}</span><span className="mt-1 block text-xl font-bold tabular-nums min-[420px]:text-2xl">{kpis.bulanDepan}</span></span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        </Link>
        <Link to="/master" search={{ catatan: "belum" }} className="flex min-h-[5.5rem] min-w-0 items-center gap-2 rounded-2xl border border-line bg-card p-2.5 sm:gap-3 sm:p-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full min-[420px]:h-10 min-[420px]:w-10 bg-teal-50 text-teal-700"><Layers3 className="h-6 w-6" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><span className="block text-xs font-medium text-muted">Unit belum dicatat</span><span className="mt-1 block text-xl font-bold tabular-nums min-[420px]:text-2xl">{belum}</span></span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        </Link>
      </section>

      <section className="hidden grid-cols-2 gap-3 md:grid lg:grid-cols-4" aria-label="Angka utama">
        <Kpi
          icon={CalendarClock}
          label="Jatuh tempo sebulan"
          value={String(aksi)}
          hint={`${counts["URGENT PREPARE"]} segera, ${counts.OVERDUE} lewat jadwal`}
          tone="text-amber"
          to="/monitoring"
          search={{ status: "aksi" }}
        />
        <Kpi
          icon={ShieldAlert}
          label="Lewat jadwal"
          value={String(counts.OVERDUE)}
          hint={overdueDays == null ? "Tidak ada yang lewat" : `Paling lama ${overdueDays.toLocaleString("id-ID")} hari`}
          tone="text-danger"
          to="/monitoring"
          search={{ status: "OVERDUE" }}
        />
        <Stat
          icon={ClipboardCheck}
          label="Catatan perlu dicek"
          value={perluDicek.toLocaleString("id-ID")}
          hint={perluDicek === 0 ? "Semua catatan OK" : "Daftarnya ada di bawah"}
          tone={perluDicek > 0 ? "text-danger" : "text-ok"}
        />
        <Kpi
          icon={CalendarDays}
          label={`Jadwal ${kpis.bulanDepanLabel}`}
          value={String(kpis.bulanDepan)}
          hint={`${percent(kpis.bulanDepan, kpis.partAktif)} dari yang terpasang`}
          to="/monitoring"
          search={{ month: nextKey }}
        />
      </section>

      <div className="space-y-3 md:hidden">
        <Link to="/monitoring" search={{ status: "aksi" }} className="flex items-center gap-4 rounded-2xl border border-line bg-card p-4 shadow-sm">
          <Clock3 className="h-8 w-8 shrink-0 text-steel" aria-hidden="true" />
          <span className="min-w-0 flex-1"><span className="block text-base font-bold">Siapkan sekarang</span><span className="mt-1 block text-sm text-muted">{aksi === 0 ? "Tidak ada komponen yang segera atau sudah lewat jadwal." : aksi + " komponen perlu ditindaklanjuti."}</span></span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
        </Link>
        <Link to="/panduan" className="flex items-center gap-4 rounded-2xl border border-line bg-card p-4 shadow-sm">
          <BookOpen className="h-8 w-8 shrink-0 text-steel" aria-hidden="true" />
          <span className="min-w-0 flex-1"><span className="block text-base font-bold">Panduan</span><span className="mt-1 block text-sm text-muted">Lihat cara penggunaan dan ketentuan pencatatan.</span></span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
        </Link>
      </div>

      <dl className="hidden grid-cols-2 gap-4 rounded-2xl border border-line bg-card md:grid px-5 py-4 text-sm shadow-sm sm:grid-cols-4">
        <MiniStat icon={PackageCheck} label="Masih terpasang" value={kpis.partAktif.toLocaleString("id-ID")} hint={`${kpis.unitDipantau} unit`} />
        <MiniStat icon={ClipboardList} label="Total riwayat ganti" value={kpis.totalGanti.toLocaleString("id-ID")} hint="semua catatan" />
        <MiniStat icon={Truck} label="Jumlah unit" value={kpis.unitTerdaftar.toLocaleString("id-ID")} hint={`${kpis.unitDipantau.toLocaleString("id-ID")} punya data ganti`} />
        <MiniStat icon={Timer} label="Rata-rata umur riwayat" value={umurRiwayat == null ? "-" : `${formatHm(umurRiwayat)} HM`} hint="antar-ganti" />
      </dl>

      <CardGrid>
        <RecentInputs events={events} checks={checks} />
        {perluDicek > 0 ? (
          <div id="catatan-dicek" className="min-w-0 scroll-mt-20">
            <CheckList events={events} checks={checks} />
          </div>
        ) : (
          <StatusGuideCompact />
        )}
      </CardGrid>

      <StatusGuide />

      <Panel title="Berapa bagian tiap status?" note={`${kpis.partAktif.toLocaleString("id-ID")} komponen terpasang. Ketuk status untuk membuka daftarnya.`}>
        {slices.length === 0 ? (
          <p className="text-sm text-muted">Belum ada komponen dengan status. Isi angka HM di Catat agar jadwal terhitung.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {slices.map((slice) => (
              <li key={slice.key}>
                <Link
                  to="/monitoring"
                  search={{ status: slice.key }}
                  className="flex min-h-11 items-center gap-2 rounded-md px-1 hover:bg-soft"
                >
                  <StatusSwatch status={slice.key} className="h-3.5 w-3.5" />
                  <StatusIcon status={slice.key} className="h-4 w-4 text-ink/70" />
                  <span className="min-w-0">
                    <span className="block text-sm">{slice.name}</span>
                    <span className="font-mono text-xs text-muted">
                      {slice.n} · {percent(slice.n, kpis.partAktif)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <section className="space-y-3">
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

      <div className="grid min-w-0 gap-4">
        <Panel
          title={span === "semua" ? "Kapan jadwal ganti menumpuk, semua tahun?" : span === "tahun" ? `Kapan jadwal ganti menumpuk di ${year}?` : `Komponen apa yang dijadwalkan ${monthLabel(picked)}?`}
          note={
            span === "semua"
              ? "Satu batang per tahun. Warna adalah status hari ini."
              : span === "tahun"
              ? `Januari sampai Desember ${year}. ${outsidePlan.toLocaleString("id-ID")} jadwal ada di tahun lain.`
              : "Dikelompokkan menurut nama komponen. Warna adalah status hari ini."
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
              ? "Hanya yang masih terpasang, dikelompokkan menurut tahun pemasangan."
              : span === "tahun"
              ? `Masih terpasang dan dipasang pada ${year}. ${outsideInstall.toLocaleString("id-ID")} dipasang di tahun lain.`
              : "Status di batang adalah kondisi hari ini, bukan kondisi saat dipasang."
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

      <CardGrid>
        <RankCard
          title="Section mana yang paling mendesak?"
          note="Diurut dari yang lewat jadwal, lalu yang segera, lalu yang perlu disiapkan."
          rows={sectionRows}
          empty="Belum ada komponen terpasang."
          searchOf={(name) => ({ section: name })}
        />
        <RankCard
          title="Komponen mana yang paling mendesak?"
          note="Yang paling sering mendekati atau melewati target HM."
          rows={componentRows}
          empty="Belum ada komponen terpasang."
          searchOf={(name) => ({ komponen: name, status: "aksi" as const })}
        />
      </CardGrid>

      <CardGrid cols="lg:grid-cols-2 xl:grid-cols-3">
        <Panel title="Unit paling sering ganti komponen" note="10 unit teratas, semua catatan ganti termasuk riwayat.">
          <RankBars rows={unitTop} name="Kali diganti" empty="Belum ada catatan ganti." mono />
        </Panel>
        <Panel title="Alasan ganti terbanyak" note="10 kerusakan teratas dari semua catatan ganti.">
          <RankBars rows={problemTop} name="Kali diganti" empty="Belum ada catatan ganti." />
        </Panel>
        <div className="min-w-0 lg:col-span-2 xl:col-span-1">
          <Panel title="Komponen terpasang per kategori unit" note="Hanya yang masih terpasang, 10 kategori teratas.">
            <RankBars rows={perKategori} name="Komponen terpasang" empty="Belum ada komponen terpasang." />
          </Panel>
        </div>
      </CardGrid>

      <Panel title="Umur pakai dibanding target SPO" note="Per komponen, dibanding target SPO masing-masing (100%). Riwayat = umur nyata part yang sudah diganti lagi.">
        <LifetimeBars rows={lifetime} />
      </Panel>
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
  return (
    <FitBox>
      {(width) => {
        const narrow = width < 640;
        return (
          <ChartContainer config={STATUS_CHART} className={narrow ? "h-72" : "h-64"}>
              <BarChart data={withTotals(months)} margin={{ top: 18, right: 4, left: 4, bottom: 0 }}>
                <XAxis
                  dataKey="label"
                  interval={0}
                  tick={{ fontSize: narrow ? 11 : 12 }}
                  tickFormatter={narrow ? shortTick : undefined}
                  height={24}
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
        <ChartContainer config={STATUS_CHART} style={{ height: Math.max(220, shown.length * 22 + lines * 13 + 64) }}>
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

function Stat({ label, value, hint, tone = "text-ink", icon: Icon }: { label: string; value: string; hint: string; tone?: string; icon?: LucideIcon }) {
  return (
    <div className="app-kpi-card px-4 py-4 sm:p-5">
      <p className="flex items-center gap-2 text-xs font-medium text-muted">{Icon ? <Icon className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /> : null}{label}</p>
      <p className={`mt-2 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${tone}`}>{value}</p>
      <p className="text-xs text-pretty text-muted">{hint}</p>
    </div>
  );
}

function MiniStat({ label, value, hint, icon: Icon }: { label: string; value: string; hint: string; icon?: LucideIcon }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-muted">{Icon ? <Icon className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /> : null}{label}</dt>
      <dd className="mt-1 text-base font-semibold tabular-nums">
        {value} <span className="font-sans text-xs font-normal text-muted">{hint}</span>
      </dd>
    </div>
  );
}

function StatusGuideCompact() {
  return (
    <Panel title="Semua catatan OK" note="Tidak ada catatan yang angkanya bertabrakan atau belum lengkap.">
      <Link to="/panduan" className={btnSecondary}>
        Baca panduan
      </Link>
    </Panel>
  );
}

function Kpi({
  label,
  value,
  hint,
  tone = "text-ink",
  to,
  search,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: string;
  icon?: LucideIcon;
  to: "/monitoring";
  search: { status?: "aksi" | "hm" | StatusName; month?: string };
}) {
  return (
    <Link to={to} search={search} className="app-kpi-card group block px-4 py-4 transition-all hover:-translate-y-0.5 hover:border-steel hover:shadow-lg focus-visible:ring-2 focus-visible:ring-steel sm:p-5">
      <p className="flex items-center gap-1.5 text-xs text-muted">{Icon ? <Icon className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /> : null}{label}</p>
      <p className={`text-xl font-medium tabular-nums ${tone}`}>{value}</p>
      <p className="text-xs text-pretty text-muted">{hint}</p>
    </Link>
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
  searchOf: (name: string) => { section?: string; komponen?: string; status?: "aksi" };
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
                <span className="mb-1 flex items-baseline justify-between gap-3 px-1 text-sm">
                  <span className="truncate">{row.name}</span>
                  <span className="shrink-0 font-mono text-xs text-muted">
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
    <section className="min-w-0 rounded-xl border border-line bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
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
                <Link to="/unit/$cn" params={{ cn: row.cn }} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2">
                  <span className="min-w-0">
                    <span className="block font-mono text-sm">{row.cn}</span>
                    <span className="block truncate text-xs text-muted">
                      {row.komponen}
                      {row.section ? ` · ${row.section}` : ""}
                      {row.sisaHm != null ? ` · sisa ${formatHm(row.sisaHm)} HM` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <StatusBadge status={row.status} />
                    <span className="mt-1 block text-xs text-muted">{days == null ? formatDate(row.tglPlan) : relativeDay(days)}</span>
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
