import { BentoGrid } from "@/components/ui/bento-grid";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Clock3, Eye, Gauge, Layers3, Wrench, TrendingUp } from "lucide-react";
import { useSnapshot } from "@/lib/role";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui";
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
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-steel">
            <Gauge className="h-3.5 w-3.5" aria-hidden="true" /> Asset monitoring / Detail unit
          </p>
          <h1 className="break-all font-mono text-xl font-bold tracking-tight text-ink sm:text-2xl">{unit.cn}</h1>
          <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
            {[unit.model, unit.eqType, unit.section || unit.site].filter(Boolean).join(" · ") || "Data unit belum lengkap"}
          </p>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
            {aktif.length === 0
              ? "Belum ada part yang tercatat pada unit ini."
              : attention > 0
                ? `${attention} dari ${aktif.length} part terpasang perlu diperiksa.`
                : `${aktif.length} part terpasang. Tidak ada jadwal ganti mendesak dalam 30 hari.`}
          </p>
        </div>
        <Link to="/monitoring" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-card px-3 text-xs font-semibold text-steel shadow-sm hover:bg-soft">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Daftar Part
        </Link>
      </header>
      {overdue.length > 0 ? (
        <Alert tone="danger" live="off" title={`${overdue.length} part melewati jadwal ganti`}>
          {overdue.map((part) => part.komponen).join(", ")}. Paling lama lewat {maxLate.toLocaleString("id-ID")} hari.
        </Alert>
      ) : null}
      {soon.length > 0 ? (
        <Alert tone="caution" live="off" title={`${soon.length} part perlu diganti dalam 30 hari`}>
          {soon.map((part) => part.komponen).join(", ")}. Paling dekat {nearest <= 0 ? "hari ini" : `${nearest.toLocaleString("id-ID")} hari lagi`}.
        </Alert>
      ) : null}
      <BentoGrid role="group" aria-label="Ringkasan unit" className="grid-cols-2 gap-2.5 xl:gap-3">
        <Info icon={Gauge} iconClass="bg-[#e7f0fa] text-[#165d8a]" label="HM terakhir" value={last ? `${formatHm(last.hm)} HM` : "-"} hint="Angka HM tercatat" />
        <Info icon={CalendarDays} iconClass="bg-ok-bg text-ok" label="Tanggal dicatat" value={formatDate(last?.tanggal)} hint="Pencatatan terbaru" />
        <Info icon={TrendingUp} iconClass="bg-amber-bg text-amber" label="HM/hari jadwal" value={`${formatAvg(avgUsed)} HM/hari`} hint={unit.avgOverride != null ? "Khusus unit" : "Rata-rata kategori"} />
        <Info icon={Layers3} iconClass="bg-[#eae8f7] text-[#6252a0]" label="HM/hari catatan" value={measured == null ? "-" : `${formatAvg(measured)} HM/hari`} hint={measured == null ? "Catatan belum cukup" : "Dari riwayat unit"} />
      </BentoGrid>
      {last?.hm != null ? (
        <section className="min-w-0 rounded-2xl border border-line bg-card p-3.5 shadow-sm sm:p-5" aria-labelledby="hm-now">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="hm-now" className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base"><Clock3 className="h-4 w-4 text-steel" aria-hidden="true" />
              HM unit hari ini
            </h2>
            {check?.suspect ? <Badge tone="warning">Rata-rata HM/hari unit ini perlu dicek</Badge> : null}
          </div>
          <p className="mt-2 text-2xl font-bold text-ink">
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
          <ChartContainer config={{ hm: { label: "HM", color: "var(--color-steel)" } }} className="h-64 sm:h-72">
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

      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base"><Wrench className="h-4 w-4 text-steel" aria-hidden="true" /> Part terpasang</h2>
          <span className="text-xs text-muted">{aktif.length.toLocaleString("id-ID")} part</span>
        </div>
        {aktif.length === 0 ? (
          <p className="rounded-xl border border-line bg-card px-4 py-6 text-sm text-muted">Belum ada riwayat ganti part untuk unit ini.</p>
        ) : (
          <div className={`grid min-w-0 items-stretch gap-2.5 sm:gap-3 ${aktif.length > 1 ? "grid-cols-2" : "grid-cols-1"} xl:grid-cols-2`}>
            {aktif.map((part) => <PartCard key={part.id} part={part} today={data.today} showUnit={false} compact denseMobile />)}
          </div>
        )}
      </section>
      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink sm:text-base"><Clock3 className="h-4 w-4 text-steel" aria-hidden="true" /> Riwayat unit</h2>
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
  const what = (event: EventRec) => event.jenis === "UPDATE HM" ? "Update HM" : event.komponen || "Ganti Part";

  if (!events.length) return <p className="rounded-2xl border border-line bg-card px-4 py-6 text-sm text-muted">Belum ada catatan.</p>;
  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
        <div className="divide-y divide-line xl:hidden" aria-label="Riwayat unit mobile">
          {visible.map((event) => (
            <div key={event.id} className="flex min-w-0 items-center justify-between gap-3 px-3 py-3 even:bg-soft/30">
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold text-ink">{what(event)}</p>
                <p className="mt-1 text-xs text-muted">{formatDate(event.tanggal)} · HM {formatHm(event.hm)}</p>
                <p className="mt-0.5 truncate text-[11px] text-muted">{event.problem || (event.jenis === "UPDATE HM" ? "Pembacaan hour meter" : "Tanpa keterangan")}</p>
              </div>
              <button type="button" onClick={() => setSelected(event)} aria-label={`Lihat detail riwayat ${formatDate(event.tanggal)}`}
                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-line bg-card px-2 text-xs font-semibold text-steel hover:bg-soft">
                <Eye className="h-4 w-4" aria-hidden="true" /> Lihat
              </button>
            </div>
          ))}
        </div>
        <div className="hidden min-w-0 overflow-x-auto xl:block" role="region" aria-label="Tabel riwayat unit" tabIndex={0}>
          <Table className="w-full table-auto text-left text-xs">
            <TableHeader>
              <TableRow className="bg-soft/70">
                {["No", "Tanggal", "Jenis catatan", "Part", "Kerusakan", "Mekanik", "HM", "Aksi"].map((label) => (
                  <TableHead key={label} className="border-b border-line px-3 py-3 text-left text-[11px] font-semibold text-ink">{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((event, index) => (
                <TableRow key={event.id} className="even:bg-soft/30 hover:bg-soft/70">
                  <TableCell className="border-b border-line px-3 py-3 tabular-nums text-muted">{start + index}</TableCell>
                  <TableCell className="border-b border-line px-3 py-3 whitespace-nowrap">{formatDate(event.tanggal)}</TableCell>
                  <TableCell className="border-b border-line px-3 py-3">{event.jenis === "UPDATE HM" ? "Update HM" : "Ganti Part"}</TableCell>
                  <TableCell className="border-b border-line px-3 py-3">{event.komponen || "-"}</TableCell>
                  <TableCell className="border-b border-line px-3 py-3">{event.problem || "-"}</TableCell>
                  <TableCell className="border-b border-line px-3 py-3">{event.jenis === "GANTI KOMPONEN" ? event.mechanicName || "Belum dicatat" : "-"}</TableCell>
                  <TableCell className="border-b border-line px-3 py-3 font-semibold tabular-nums">{formatHm(event.hm)}</TableCell>
                  <TableCell className="border-b border-line px-3 py-3">
                    <button type="button" onClick={() => setSelected(event)} aria-label={`Lihat detail ${what(event)}`}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-card px-2 text-xs font-semibold text-steel hover:bg-soft">
                      <Eye className="h-4 w-4" aria-hidden="true" /> Lihat
                    </button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-3 sm:px-4">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {events.length.toLocaleString("id-ID")} catatan</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <span className="hidden sm:inline">Baris</span>
              <select aria-label="Baris per halaman" value={perPage} onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}
                className="h-9 rounded-lg border border-line bg-card px-2 text-xs text-ink">
                <option value={8}>8</option><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option>
              </select>
            </label>
            <button type="button" aria-label="Halaman sebelumnya" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-steel disabled:opacity-40">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-ink">{currentPage} / {pageCount}</span>
            <button type="button" aria-label="Halaman berikutnya" disabled={currentPage === pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-steel disabled:opacity-40">
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <Modal open={selected !== null} size="lg" title={selected ? `Detail catatan · ${formatDate(selected.tanggal)}` : "Detail catatan"}
        description={selected ? what(selected) : undefined} onClose={() => setSelected(null)}>
        {selected ? (
          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            {([
              ["Jenis catatan", selected.jenis === "UPDATE HM" ? "Update HM" : "Ganti Part"],
              ["Tanggal", formatDate(selected.tanggal)],
              ["HM unit", formatHm(selected.hm)],
              ["Part", selected.komponen || "-"],
              ["Kerusakan", selected.problem || "-"],
              ["Mekanik", selected.mechanicName || "-"],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-xl border border-line bg-soft/40 p-3">
                <dt className="text-muted">{label}</dt>
                <dd className="mt-1 break-words font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Modal>
    </>
  );
}

function Info({ label, value, hint, icon: Icon, iconClass }: { label: string; value: string; hint: string; icon: typeof Gauge; iconClass: string }) {
  return (
    <div className="flex min-h-[6.5rem] min-w-0 items-center gap-2.5 overflow-hidden rounded-2xl border border-line bg-card p-3 shadow-sm sm:min-h-[7.25rem] sm:gap-3 sm:p-4">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold leading-tight text-muted sm:text-xs">{label}</p>
        <p className="mt-1 break-words text-lg font-bold leading-tight tabular-nums text-ink sm:text-xl">{value}</p>
        <p className="mt-1 truncate text-[10px] text-muted sm:text-xs" title={hint}>{hint}</p>
      </div>
    </div>
  );
}
