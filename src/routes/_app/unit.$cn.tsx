import { createFileRoute, Link } from "@tanstack/react-router";
import { useSnapshot } from "@/lib/role";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Badge } from "@/components/ui/badge";
import { TableFrame } from "@/components/data-table";
import { useLoadMore } from "@/lib/use-load-more";
import { tableClass, tdClass, tdFirstClass, tdNumClass, thClass, thFirstClass, trClass } from "@/lib/table-style";
import type { EventRec } from "@/lib/engine";
import { Panel } from "@/components/viz";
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
  // One point per date (chart only): the highest HM that day, all of that day's notes listed in the tooltip.
  const points: { label: string; hm: number; jenis: string }[] = [];
  let lastDate = "";
  for (const event of events) {
    if (event.hm == null) continue;
    const jenis = event.jenis === "UPDATE HM" ? "Catatan HM" : event.komponen || "Ganti";
    const prev = points[points.length - 1];
    if (prev && lastDate === event.tanggal) {
      prev.hm = Math.max(prev.hm, event.hm);
      if (!prev.jenis.split(", ").includes(jenis)) prev.jenis = `${prev.jenis}, ${jenis}`;
    } else {
      points.push({ label: formatDate(event.tanggal), hm: event.hm, jenis });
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
        <h1 className="text-2xl font-semibold">Unit tidak ditemukan</h1>
        <Link to="/master" className="mt-3 inline-flex min-h-11 items-center text-sm text-steel">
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
    <div className="space-y-5">
      <div>
        <p className="text-xs text-muted">{unit.site || "Lokasi belum diisi"} · {unit.section || "Section belum diisi"}</p>
        <h1 className="font-mono text-2xl font-semibold">{unit.cn}</h1>
        <p className="text-sm text-muted">{[unit.model, unit.eqType].filter(Boolean).join(" · ") || "Tipe belum diisi"}</p>
        <p className="mt-2 text-sm text-pretty text-muted">
          {aktif.length === 0
            ? "Belum ada komponen yang tercatat pada unit ini."
            : attention > 0
              ? `${attention} dari ${aktif.length} komponen yang masih terpasang perlu disiapkan.`
              : `${aktif.length} komponen masih terpasang, belum ada yang jatuh tempo dalam sebulan.`}
        </p>
      </div>
      {overdue.length > 0 ? (
        <Alert tone="danger" live="off" title={`${overdue.length} komponen lewat jadwal ganti`}>
          {overdue.map((part) => part.komponen).join(", ")}. Paling lama lewat {maxLate.toLocaleString("id-ID")} hari.
        </Alert>
      ) : null}
      {soon.length > 0 ? (
        <Alert tone="caution" live="off" title={`${soon.length} komponen jatuh tempo dalam sebulan`}>
          {soon.map((part) => part.komponen).join(", ")}. Paling dekat {nearest <= 0 ? "hari ini" : `${nearest.toLocaleString("id-ID")} hari lagi`}.
        </Alert>
      ) : null}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Info label="HM terakhir" value={last ? formatHm(last.hm) : "-"} />
        <Info label="Tanggal dicatat" value={formatDate(last?.tanggal)} />
        <Info label="HM per hari dipakai" value={formatAvg(unit.avgOverride ?? category?.avgHmHari ?? null)} />
        <Info label="HM per hari dari catatan" value={measured == null ? "Catatan belum cukup" : formatAvg(measured)} />
      </section>
      {last?.hm != null ? (
        <section className="rounded-xl border border-line bg-card p-4" aria-labelledby="hm-now">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="hm-now" className="text-sm font-semibold">
              HM unit hari ini
            </h2>
            {check?.suspect ? <Badge tone="warning">Rata-rata HM/hari unit ini perlu dicek</Badge> : null}
          </div>
          <p className="mt-1 text-2xl">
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
              Uji rata-rata: {formatDate(check.fromDate)} ke {formatDate(check.toDate)} ({check.days.toLocaleString("id-ID")} hari) hour meter naik{" "}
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
          <ChartContainer config={{ hm: { label: "HM", color: "var(--color-steel)" } }} className="h-56">
              <LineChart data={points} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={28} />
                <YAxis
                  width={56}
                  tick={{ fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  domain={[(min: number) => Math.max(0, Math.floor((min * 0.98) / 100) * 100), (max: number) => Math.ceil((max * 1.02) / 100) * 100]}
                  allowDataOverflow={false}
                  tickFormatter={(value: number) => formatHm(value)}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      valueFormatter={(value) => formatHm(Number(value))}
                      extra={(payload) => <p className="mt-1 text-muted">{String(payload[0]?.payload?.jenis ?? "")}</p>}
                    />
                  }
                />
                <Line dataKey="hm" name="HM" stroke="var(--color-hm)" strokeWidth={2} dot={points.length <= 16} isAnimationActive={false} />
              </LineChart>
          </ChartContainer>
        )}
      </Panel>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Komponen yang masih terpasang</h2>
        {aktif.length === 0 ? (
          <p className="rounded-xl border border-line bg-card px-4 py-6 text-sm text-muted">Belum ada penggantian komponen untuk unit ini.</p>
        ) : (
          aktif.map((part) => <PartCard key={part.id} part={part} today={data.today} showUnit={false} />)
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Riwayat</h2>
        <History events={newest} resetKey={unit.cn} />
      </section>
    </div>
  );
}

function History({ events, resetKey }: { events: EventRec[]; resetKey: string }) {
  const page = useLoadMore(events, 30, resetKey);
  if (events.length === 0) return <p className="rounded-xl border border-line bg-card px-4 py-6 text-sm text-muted">Belum ada catatan.</p>;
  const what = (event: EventRec) => (event.jenis === "UPDATE HM" ? "Catatan angka HM" : event.komponen);
  return (
    <>
      <div className="md:hidden">
        <TableFrame label="Riwayat unit" total={page.total} shown={page.shown} noun="catatan" onMore={page.more} step={page.step} maxHeight="">
          <ul>
            {page.visible.map((event) => (
              <li key={event.id} className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3 text-sm last:border-b-0 even:bg-[#faf7f1]">
                <span className="min-w-0">
                  <span className="block">{what(event)}</span>
                  <span className="text-xs text-muted">{event.problem || "Update angka HM"}</span>
                  {event.jenis === "GANTI KOMPONEN" ? <span className="block text-xs text-muted">Mekanik: {event.mechanicName || "Belum dicatat"}</span> : null}
                </span>
                <span className="shrink-0 text-right text-xs tabular-nums">
                  {formatDate(event.tanggal)}
                  <span className="block">HM {formatHm(event.hm)}</span>
                </span>
              </li>
            ))}
          </ul>
        </TableFrame>
      </div>
      <div className="hidden md:block">
        <TableFrame label="Riwayat unit" total={page.total} shown={page.shown} noun="catatan" onMore={page.more} step={page.step}>
          <table className={tableClass}>
            <thead>
              <tr>
                <th scope="col" className={thFirstClass}>Tanggal</th>
                <th scope="col" className={thClass}>Catatan</th>
                <th scope="col" className={thClass}>Kerusakan</th>
                <th scope="col" className={thClass}>Mekanik</th>
                <th scope="col" className={`${thClass} text-right`}>HM</th>
              </tr>
            </thead>
            <tbody>
              {page.visible.map((event) => (
                <tr key={event.id} className={trClass}>
                  <th scope="row" className={`${tdFirstClass} whitespace-nowrap text-left font-normal`}>{formatDate(event.tanggal)}</th>
                  <td className={tdClass}>{what(event)}</td>
                  <td className={`${tdClass} text-muted`}>{event.problem || "-"}</td>
                  <td className={tdClass}>{event.jenis === "GANTI KOMPONEN" ? event.mechanicName || "Belum dicatat" : "-"}</td>
                  <td className={tdNumClass}>{formatHm(event.hm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      </div>
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-lg tabular-nums">{value}</p>
    </div>
  );
}
