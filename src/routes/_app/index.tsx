import { useMemo, useState } from "react";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FitBox } from "@/components/fit-chart";
import { PeriodPicker, type PeriodSpan } from "@/components/period-picker";
import { ChartTip, Panel, StackMeter, StatusGuide, StatusKey } from "@/components/viz";
import { btnSecondary, StatusBadge } from "@/components/ui";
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

const appRoute = getRouteApi("/_app");

const SLICE_FILL: Record<StatusName, string> = {
  AMAN: "var(--color-ok)",
  "PREPARE PART": "var(--color-prepare)",
  "URGENT PREPARE": "var(--color-amber)",
  OVERDUE: "var(--color-danger)",
};

const SLICE_LABEL: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan",
  OVERDUE: "Lewat jadwal",
};

export const Route = createFileRoute("/_app/")({
  component: Dashboard,
});

function Dashboard() {
  const data = appRoute.useLoaderData();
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
  const dipantau = new Set(aktif.map((part) => part.cn));
  const belum = units.filter((unit) => unit.status === "Aktif" && !dipantau.has(unit.cn)).length;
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
    .map((key) => ({ key, name: SLICE_LABEL[key], n: counts[key], fill: SLICE_FILL[key] }))
    .filter((slice) => slice.n > 0);
  const oldestOverdue = urgent.find((part) => part.status === "OVERDUE");
  const overdueDays = oldestOverdue?.tglPlan ? Math.abs(daysFrom(kpis.today, oldestOverdue.tglPlan)) : null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Hari ini</h1>
        <p className="mt-1 text-sm text-muted">Per {formatDate(kpis.today)}. Yang dihitung hanya komponen yang masih terpasang.</p>
      </div>

      <section className="rounded-xl bg-steel px-4 py-4 text-steel-ink">
        <p className="text-xs text-steel-ink/75">Yang harus disiapkan</p>
        <p className="mt-1 text-lg font-medium text-pretty leading-snug">
          {aksi === 0
            ? "Tidak ada komponen yang jatuh tempo dalam sebulan."
            : `${aksi.toLocaleString("id-ID")} komponen di ${unitAksi.toLocaleString("id-ID")} unit jatuh tempo dalam sebulan. ${counts.OVERDUE.toLocaleString("id-ID")} sudah lewat tanggal ganti.`}
        </p>
        {worst?.tglPlan ? (
          <p className="mt-2 text-sm text-pretty text-steel-ink/80">
            Paling dekat:{" "}
            <Link to="/unit/$cn" params={{ cn: worst.cn }} className="font-mono underline decoration-steel-ink/40">
              {worst.cn}
            </Link>{" "}
            {worst.komponen}, {relativeDay(daysFrom(kpis.today, worst.tglPlan))}.
          </p>
        ) : null}
        <p className="mt-2 text-sm text-pretty text-steel-ink/80">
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

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Jatuh tempo sebulan"
          value={String(aksi)}
          hint={`${counts["URGENT PREPARE"]} segera, ${counts.OVERDUE} lewat jadwal`}
          tone="text-amber"
          to="/monitoring"
          search={{ status: "aksi" }}
        />
        <Kpi
          label="Lewat jadwal"
          value={String(counts.OVERDUE)}
          hint={overdueDays == null ? "Tidak ada yang lewat" : `Paling lama ${overdueDays.toLocaleString("id-ID")} hari`}
          tone="text-danger"
          to="/monitoring"
          search={{ status: "OVERDUE" }}
        />
        <Kpi
          label={`Jadwal ${kpis.bulanDepanLabel}`}
          value={String(kpis.bulanDepan)}
          hint={`${percent(kpis.bulanDepan, kpis.partAktif)} dari yang terpasang`}
          to="/monitoring"
          search={{ month: nextKey }}
        />
        <Kpi
          label="Masih terpasang"
          value={String(kpis.partAktif)}
          hint={`${kpis.unitDipantau} unit, ${kpis.totalGanti} kali diganti`}
          tone="text-ink"
          to="/monitoring"
          search={{}}
        />
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total riwayat ganti" value={kpis.totalGanti.toLocaleString("id-ID")} hint="Semua catatan ganti komponen" />
        <Stat label="Jumlah unit" value={kpis.unitTerdaftar.toLocaleString("id-ID")} hint={`${kpis.unitDipantau.toLocaleString("id-ID")} unit punya data ganti`} />
        <Stat
          label="Rata-rata umur riwayat"
          value={umurRiwayat == null ? "-" : `${formatHm(umurRiwayat)} HM`}
          hint="HM ganti berikutnya dikurangi HM ganti ini"
        />
        <Stat
          label="Catatan perlu dicek"
          value={perluDicek.toLocaleString("id-ID")}
          hint={perluDicek === 0 ? "Semua catatan OK" : "Lihat daftar di bawah"}
          tone={perluDicek > 0 ? "text-danger" : "text-ok"}
        />
      </section>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <RecentInputs events={events} checks={checks} />
        {perluDicek > 0 ? <CheckList events={events} checks={checks} /> : <StatusGuideCompact />}
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <PartList
          title="Siapkan sekarang"
          empty="Tidak ada komponen yang segera atau sudah lewat jadwal."
          rows={urgent.slice(0, 8)}
          today={kpis.today}
          href="/monitoring"
          search={{ status: "aksi" }}
          more={urgent.length > 8 ? urgent.length : 0}
        />
        <PartList
          title={`Jadwal ${kpis.bulanDepanLabel}`}
          empty="Tidak ada jadwal ganti di bulan depan."
          rows={next.slice(0, 8)}
          today={kpis.today}
          href="/monitoring"
          search={{ month: nextKey }}
          more={next.length > 8 ? next.length : 0}
        />
      </div>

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
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: slice.fill }} />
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

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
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
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <Panel title="Unit paling sering ganti komponen" note="10 unit teratas, semua catatan ganti termasuk riwayat.">
          <RankBars rows={unitTop} name="Kali diganti" empty="Belum ada catatan ganti." mono />
        </Panel>
        <Panel title="Alasan ganti terbanyak" note="10 kerusakan teratas dari semua catatan ganti.">
          <RankBars rows={problemTop} name="Kali diganti" empty="Belum ada catatan ganti." />
        </Panel>
        <Panel title="Komponen terpasang per kategori unit" note="Hanya yang masih terpasang, 10 kategori teratas.">
          <RankBars rows={perKategori} name="Komponen terpasang" empty="Belum ada komponen terpasang." />
        </Panel>
        <Panel title="Umur pakai dibanding target SPO" note="Per komponen, dalam HM. Riwayat = umur nyata part yang sudah diganti lagi.">
          <LifetimeBars rows={lifetime} />
        </Panel>
      </div>
    </div>
  );
}

function nextMonthKey(today: string): string {
  const [year, month] = today.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + 1, 1));
  return date.toISOString().slice(0, 7);
}

function StatusBars({ months }: { months: ({ label: string } & StatusCounts)[] }) {
  return (
    <FitBox>
      {(width) => {
        const narrow = width < 640;
        return (
          <div className={narrow ? "h-64" : "h-56"}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <XAxis
                  dataKey="label"
                  interval={0}
                  tick={{ fontSize: narrow ? 10 : 12, fill: "var(--color-muted)" }}
                  angle={narrow ? -40 : 0}
                  textAnchor={narrow ? "end" : "middle"}
                  height={narrow ? 46 : 24}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis allowDecimals={false} width={narrow ? 24 : 28} tick={{ fontSize: 11, fill: "var(--color-muted)" }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTip />} cursor={{ fill: "var(--color-soft)" }} />
                <Bar dataKey="AMAN" name="Aman" stackId="status" fill="var(--color-ok)" isAnimationActive={false} />
                <Bar dataKey="PREPARE PART" name="Siapkan part" stackId="status" fill="var(--color-prepare)" isAnimationActive={false} />
                <Bar dataKey="URGENT PREPARE" name="Segera siapkan" stackId="status" fill="var(--color-amber)" isAnimationActive={false} />
                <Bar dataKey="OVERDUE" name="Lewat jadwal" stackId="status" fill="var(--color-danger)" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        );
      }}
    </FitBox>
  );
}

function NameBars({ rows, empty }: { rows: NameStatus[]; empty: string }) {
  const shown = rows.slice(0, 8);
  if (shown.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <FitBox>
      {(width) => (
        <div style={{ height: Math.max(180, shown.length * 36) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart layout="vertical" data={shown} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "var(--color-muted)" }} axisLine={false} tickLine={false} />
              <YAxis
                type="category"
                dataKey="name"
                width={width < 520 ? 96 : 140}
                tick={{ fontSize: 11, fill: "var(--color-ink)" }}
                tickFormatter={(value: string) => (value.length > (width < 520 ? 12 : 18) ? `${value.slice(0, width < 520 ? 11 : 17)}…` : value)}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<ChartTip />} cursor={{ fill: "var(--color-soft)" }} />
              <Bar dataKey="AMAN" name="Aman" stackId="status" fill="var(--color-ok)" isAnimationActive={false} />
              <Bar dataKey="PREPARE PART" name="Siapkan part" stackId="status" fill="var(--color-prepare)" isAnimationActive={false} />
              <Bar dataKey="URGENT PREPARE" name="Segera siapkan" stackId="status" fill="var(--color-amber)" isAnimationActive={false} />
              <Bar dataKey="OVERDUE" name="Lewat jadwal" stackId="status" fill="var(--color-danger)" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </FitBox>
  );
}

function pickRanks(rows: ReturnType<typeof rankGroups>) {
  const risky = rows.filter((row) => row.attention > 0);
  return (risky.length > 0 ? risky : rows).slice(0, 6);
}

function Stat({ label, value, hint, tone = "text-ink" }: { label: string; value: string; hint: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-1 font-mono text-2xl font-medium tabular-nums ${tone}`}>{value}</p>
      <p className="mt-1 text-xs text-pretty text-muted">{hint}</p>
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
}: {
  label: string;
  value: string;
  hint: string;
  tone?: string;
  to: "/monitoring";
  search: { status?: "aksi" | "hm" | StatusName; month?: string };
}) {
  return (
    <Link to={to} search={search} className="block rounded-xl border border-line bg-card px-4 py-3 hover:border-steel focus-visible:ring-2 focus-visible:ring-steel">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-1 font-mono text-2xl font-medium tabular-nums ${tone}`}>{value}</p>
      <p className="mt-1 text-xs text-pretty text-muted">{hint}</p>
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
              <Link to="/monitoring" search={searchOf(row.name)} className="block rounded-md hover:bg-soft">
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
    <section className="rounded-xl border border-line bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {more > 0 ? (
          <Link to={href} search={search} className="text-xs text-steel">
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
