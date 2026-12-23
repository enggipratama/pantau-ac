import { useState } from "react";
import { Modal } from "@/components/ui";
import { Link } from "@tanstack/react-router";
import { EmptyState } from "@/components/empty-state";
import { Check, ChevronDown, ClipboardCheck, History, TriangleAlert } from "lucide-react";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import { FitBox } from "@/components/fit-chart";
import { Panel, barFraction, zoomScaleMax } from "@/components/viz";
import { btnPrimary } from "@/lib/button-style";
import { formatDate, formatHm } from "@/lib/format";
import type { LifetimeRow, Ranked } from "@/lib/analytics";
import type { EventRec } from "@/lib/engine";
import { percentOfTarget, wrapAxis, wrapLabel } from "@/lib/wrap-label";

type TickProps = { x?: number; y?: number; payload?: { value: string | number } };

/** Category tick that wraps long names over several lines (no ellipsis) and shows the full name on hover. */
export function WrapTick({ x = 0, y = 0, payload, maxChars, mono }: TickProps & { maxChars: number; mono: boolean }) {
  const text = String(payload?.value ?? "");
  const lines = wrapLabel(text, maxChars);
  return (
    <text x={x} y={y} textAnchor="end" fontSize={11} fill="var(--color-ink)" fontFamily={mono ? "var(--font-mono)" : undefined}>
      <title>{text}</title>
      {lines.map((line, index) => (
        <tspan key={index} x={x} dy={index === 0 ? `${0.35 - (lines.length - 1) * 0.6}em` : "1.2em"}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

export type ChartDetailItem = { key: string; label: string; onPick: () => void };

/**
 * Keyboard path for charts whose segments only respond to pointer clicks:
 * the same popup, opened from plain buttons that name the period/category and its count.
 */
export function ChartDetailList({ items }: { items: ChartDetailItem[] }) {
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-2 flex min-h-9 w-full items-center gap-1.5 border-t border-line pt-2 text-left text-[13px] font-semibold text-steel">
        <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
        Rincian grafik
      </button>
      <Modal
        open={open}
        title="Rincian grafik"
        description="Pilih periode/kategori untuk melihat total, rincian tiap segmen/status (angka + persen dari total), dan daftar part/unit-nya."
        onClose={() => setOpen(false)}
        size="lg"
        scrollList
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        <ul className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.key} className="min-w-0">
              <button type="button" aria-haspopup="dialog" onClick={() => { setOpen(false); item.onPick(); }} className="min-h-9 w-full min-w-0 break-words rounded-lg border border-line bg-card px-2.5 py-1.5 text-left text-[13px] text-ink hover:bg-soft">
                {item.label}
              </button>
            </li>
          ))}
        </ul>
        <div className="grid shrink-0 grid-cols-2 items-stretch gap-2 border-t border-line pt-2 [&>*]:min-w-0">
          <p className="flex min-w-0 items-center break-words rounded-lg border border-line bg-soft/50 px-2.5 py-1.5 text-xs tabular-nums text-muted">
            {items.length.toLocaleString("id-ID")} periode/kategori pada grafik ini
          </p>
          <button type="button" className={`${btnPrimary} w-full justify-center`} onClick={() => setOpen(false)}>
            Tutup
          </button>
        </div>
        </div>
      </Modal>
    </>
  );
}

/** Horizontal bars for a ranked list (Excel DASHBOARD "Top 10" charts), summarised:
 * the card shows the top `limit` rows compactly, the full list stays one tap away in
 * the "Rincian grafik" popup, and a summary line fills the card bottom so side-by-side
 * cards stay equal height and filled. `slots` reserves one shared plot height. */
export function RankBars({ rows, name, empty, mono = false, slots, limit = 5, onPick }: { rows: Ranked[]; name: string; empty: string; mono?: boolean; slots?: number; limit?: number; onPick: (row: Ranked) => void }) {
  if (rows.length === 0) return <EmptyState compact message={empty} />;
  const shown = rows.slice(0, limit);
  const total = rows.reduce((sum, row) => sum + row.n, 0);
  const scaleMax = Math.max(1, ...shown.map((row) => row.n));
  const unit = name.toLocaleLowerCase("id-ID");
  const top = rows[0];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
    <FitBox>
      {(width) => {
        const { axis, maxChars, lines: lineCount } = wrapAxis(width, shown.map((row) => row.name), mono);
        const height = Math.max(132, Math.max(shown.length, slots ?? 0) * 24 + lineCount * 6 + 24);
        return (
          <ChartContainer touchTooltip={false} config={{ n: { label: name, color: "var(--color-steel)" } }} style={{ height }} className="touch-pan-y">
              <BarChart layout="vertical" data={shown} margin={{ top: 2, right: 28, left: 4, bottom: 0 }}>
                <XAxis
                  type="number"
                  domain={[0, scaleMax]}
                  tickCount={5}
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "var(--color-muted)" }}
                  tickFormatter={(value: number) => value.toLocaleString("id-ID")}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={axis}
                  tick={<WrapTick maxChars={maxChars} mono={mono} />}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                />
                <Bar dataKey="n" maxBarSize={14} className="cursor-pointer" onClick={(_,index)=>{const row=shown[index];if(row)onPick(row);}} name={name} fill="var(--color-n)" radius={[0, 3, 3, 0]} minPointSize={2} isAnimationActive={false}>
                  <LabelList dataKey="n" position="right" offset={4} fontSize={11} fill="var(--color-muted)" />
                </Bar>
              </BarChart>
          </ChartContainer>
        );
      }}
    </FitBox>
    <p className="mt-auto flex flex-wrap justify-between gap-x-3 gap-y-1 pt-2 text-[11px] text-muted">
      <span className="min-w-0 break-words">Tertinggi <span className="font-semibold text-ink">{top.name}</span> · {top.n.toLocaleString("id-ID")} {unit}</span>
      <span className="shrink-0 font-semibold tabular-nums text-ink">Total {total.toLocaleString("id-ID")} {unit}</span>
      <span className="w-full">Skala batang 0–{scaleMax.toLocaleString("id-ID")} {unit}.</span>
      {rows.length > shown.length ? <span className="w-full">+{rows.length - shown.length} lainnya di Rincian grafik.</span> : null}
    </p>
    <ChartDetailList
      items={rows.map((row) => ({
        key: row.name,
        label: `${row.name} — ${row.n.toLocaleString("id-ID")} ${unit} (${total > 0 ? ((row.n / total) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 }) : "0"}% dari total ${total.toLocaleString("id-ID")} ${unit})`,
        onPick: () => onPick(row),
      }))}
    />
    </div>
  );
}

const LIFE_SERIES = [
  { key: "riwayat", label: "Umur riwayat", hint: "rata-rata part yang sudah diganti lagi", fill: "bg-steel/45" },
  { key: "aktual", label: "Umur terpasang", hint: "rata-rata part yang masih terpasang", fill: "bg-steel" },
] as const;

/**
 * Excel DASHBOARD "Lifetime vs SPO per Komponen (HM)". Bar length is age in HM on one
 * shared ZOOMED 0–scaleMax HM scale (90th percentile of ages, see zoomScaleMax): on a
 * full 0–12.000 HM scale the typical <500 HM bars were unreadable slivers. Equal lengths
 * still mean equal HM inside the scale; an age or SPO target beyond the scale is capped
 * at the right edge with a "›" cut marker and its real HM value stays printed in text,
 * so the zoom never hides a number. The % at the right is age ÷ that component's SPO.
 * Summarised: top 8 by % of target on the card, the rest in a popup; SPO 0 and no-data
 * components are grouped into named chips.
 */
export function LifetimeBars({ rows, onPick }: { rows: LifetimeRow[]; onPick: (row: LifetimeRow, series: "riwayat" | "aktual") => void }) {
  const [openAll, setOpenAll] = useState(false);
  if (rows.length === 0) return <p className="text-[13px] text-muted">Belum ada komponen di data master.</p>;
  const pctOf = (row: LifetimeRow) => Math.max(percentOfTarget(row.riwayat, row.spo) ?? 0, percentOfTarget(row.aktual, row.spo) ?? 0);
  const withData = rows
    .filter((row) => row.spo > 0 && (row.riwayat != null || row.aktual != null))
    .sort((a, b) => pctOf(b) - pctOf(a) || a.komponen.localeCompare(b.komponen));
  const noTarget = rows.filter((row) => row.spo <= 0);
  const noData = rows.filter((row) => row.spo > 0 && row.riwayat == null && row.aktual == null);
  const shown = withData.slice(0, 8);
  // Zoomed HM scale from the ages themselves (not the largest SPO target, which
  // flattened every typical bar). Values past the scale are capped + marked "›".
  const ages = withData.flatMap((row) => [row.riwayat, row.aktual]).filter((value): value is number => value != null && value > 0);
  const scaleMax = zoomScaleMax(ages);
  const capped = withData.some((row) => row.spo > scaleMax || (row.riwayat ?? 0) > scaleMax || (row.aktual ?? 0) > scaleMax);
  const atHm = (hm: number) => `${barFraction(hm, scaleMax) * 100}%`;
  const renderRow = (row: LifetimeRow) => (
    <li key={row.komponen} className="min-w-0 border-b border-line py-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span title={row.komponen} className="min-w-0 break-words text-[13px] font-medium">{row.komponen}</span>
        <span className="shrink-0 text-xs text-muted tabular-nums">SPO {formatHm(row.spo)} HM</span>
      </div>
      {LIFE_SERIES.map((series) => {
        const value = row[series.key];
        const pct = percentOfTarget(value, row.spo);
        return (
          <button type="button" key={series.key} disabled={value==null} onClick={()=>{setOpenAll(false);onPick(row,series.key);}} className="mt-0.5 block min-h-8 w-full rounded-lg px-1 py-0.5 text-left enabled:cursor-pointer enabled:hover:bg-soft/50 disabled:cursor-default">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="text-muted">{series.label}</span>
              <span className={`tabular-nums ${pct != null && pct > 100 ? "font-semibold text-danger" : "text-ink"}`}>
                {pct == null || value == null ? "belum ada data" : `${pct}% · ${formatHm(value)} / ${formatHm(row.spo)} HM`}
              </span>
            </div>
            <div
              className="relative mt-0.5 h-2 rounded-md bg-soft ring-1 ring-line ring-inset"
              role="img"
              aria-label={
                value == null || pct == null
                  ? `${series.label}: belum ada data. Target SPO ${formatHm(row.spo)} HM.`
                  : `${series.label}: ${formatHm(value)} HM, ${pct}% dari target SPO ${formatHm(row.spo)} HM. Skala zoom batang 0–${formatHm(scaleMax)} HM, sama untuk semua komponen${value > scaleMax ? "; batang dipotong di tepi skala, nilai aslinya tertulis" : ""}${row.spo > scaleMax ? "; target SPO di luar skala, ditandai di tepi kanan" : ""}.`
              }
            >
              {value != null && value > 0 ? (
                <div className={`relative h-full rounded-md ${series.fill}`} style={{ width: atHm(value), minWidth: 3 }}>
                  {value > scaleMax ? (
                    <span className="absolute inset-y-0 right-0 w-2.5 rounded-r-md" style={{ backgroundImage: "repeating-linear-gradient(45deg, rgb(255 255 255 / 0.55) 0 2px, transparent 2px 5px)" }} aria-hidden="true" />
                  ) : null}
                </div>
              ) : null}
              {value != null && value > scaleMax ? (
                <span className="absolute right-0.5 top-1/2 -translate-y-1/2 text-[11px] font-bold leading-none text-ink" aria-hidden="true">›</span>
              ) : null}
              <span
                className={`absolute -top-0.5 -bottom-0.5 w-0.5 bg-danger ${row.spo > scaleMax ? "-translate-x-full border-r border-dashed border-danger" : "-translate-x-1/2"}`}
                style={{ left: atHm(row.spo) }}
                aria-hidden="true"
              />
              {row.spo > scaleMax ? (
                <span className="absolute -top-2 right-0 text-[11px] font-bold leading-none text-danger" aria-hidden="true">›</span>
              ) : null}
            </div>
          </button>
        );
      })}
    </li>
  );
  const groupChips = (label: string, group: LifetimeRow[]) => group.length === 0 ? null : (
    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
      <span className="font-semibold text-ink">{label} ({group.length}):</span>
      {group.map((row) => (
        <span key={row.komponen} title={row.komponen} className="min-w-0 break-words rounded-md border border-line bg-soft/50 px-1.5 py-0.5 text-[11px] text-ink">{row.komponen}</span>
      ))}
    </p>
  );
  return (
    <div className="flex flex-col">
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        <span><span className="font-semibold tabular-nums text-ink">{withData.length}</span> komponen berdata, % target tertinggi dulu.</span>
        {noTarget.length ? <span><span className="font-semibold tabular-nums text-ink">{noTarget.length}</span> tanpa target SPO.</span> : null}
        {noData.length ? <span><span className="font-semibold tabular-nums text-ink">{noData.length}</span> belum ada data umur.</span> : null}
      </p>
      {shown.length ? (
        <>
          <p className="mt-1.5 flex justify-between gap-2 text-[11px] tabular-nums text-muted" aria-hidden="true">
            <span>0 HM</span>
            <span>{formatHm(scaleMax / 2)} HM</span>
            <span>{formatHm(scaleMax)} HM{capped ? " ›" : ""}</span>
          </p>
          <ul className="mt-0.5 grid gap-x-8 lg:grid-cols-2">{shown.map(renderRow)}</ul>
        </>
      ) : (
        <p className="mt-2 text-[13px] text-muted">Belum ada komponen dengan target SPO dan data umur.</p>
      )}
      {withData.length > shown.length ? (
        <button type="button" onClick={() => setOpenAll(true)} aria-haspopup="dialog" className="mt-2 flex min-h-9 w-full items-center gap-1.5 border-t border-line pt-2 text-left text-[13px] font-semibold text-steel">
          <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          Lihat semua {withData.length} komponen berdata
        </button>
      ) : null}
      {groupChips("Tanpa target SPO", noTarget)}
      {groupChips("Belum ada data umur", noData)}
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Keterangan grafik umur pakai">
        {LIFE_SERIES.map((series) => (
          <li key={series.key} className="flex min-w-0 items-center gap-1.5">
            <span className={`inline-block h-3 w-3 shrink-0 rounded-[4px] border border-ink/40 ${series.fill}`} aria-hidden="true" />
            <span className="break-words">
              {series.label} <span className="text-muted">({series.hint})</span>
            </span>
          </li>
        ))}
        <li className="flex min-w-0 items-center gap-1.5">
          <span className="inline-block h-3 w-0.5 shrink-0 bg-danger" aria-hidden="true" />
          <span className="break-words">Garis merah = target SPO komponen itu{capped ? "; › di tepi kanan = target di luar skala zoom" : ""}</span>
        </li>
      </ul>
      <p className="mt-1 text-[11px] leading-snug text-muted">
        Batang = umur HM pada skala zoom 0–{formatHm(scaleMax)} HM{capped ? "; tanda › = nilai melewati skala, angka aslinya tetap tertulis" : ""}. Persen = umur ÷ target SPO komponen itu.
      </p>
      <Modal
        open={openAll}
        title="Umur pakai part vs target ganti — semua komponen berdata"
        description={`Batang = umur HM, skala zoom 0–${formatHm(scaleMax)} HM${capped ? " (› = di luar skala, nilai asli tertulis)" : ""}. Persen = umur ÷ SPO komponen itu.`}
        onClose={() => setOpenAll(false)}
        size="lg"
        scrollList
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
          <ul className="grid min-h-0 flex-1 content-start gap-x-8 overflow-y-auto overscroll-contain pr-1 lg:grid-cols-2">
            {withData.map(renderRow)}
          </ul>
          <div className="grid shrink-0 grid-cols-2 items-stretch gap-2 border-t border-line pt-2 [&>*]:min-w-0">
            <p className="flex min-w-0 items-center break-words rounded-lg border border-line bg-soft/50 px-2.5 py-1.5 text-xs tabular-nums text-muted">
              {withData.length.toLocaleString("id-ID")} komponen berdata · skala 0–{formatHm(scaleMax)} HM
            </p>
            <button type="button" className={`${btnPrimary} w-full justify-center`} onClick={() => setOpenAll(false)}>
              Tutup
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/** Excel HOME "5 INPUT TERAKHIR": the newest rows by entry order. */
export function RecentInputs({ events, checks }: { events: EventRec[]; checks: Map<number, string> }) {
  const rows = [...events].sort((a, b) => b.id - a.id).slice(0, 5);
  return (
    <Panel compact icon={History} title="5 catatan terakhir" note="Catatan HM dan ganti part, urut dari yang paling baru dicatat.">
      {rows.length === 0 ? (
        <p className="text-[13px] text-muted">Belum ada catatan.</p>
      ) : (
        <ul className="-mx-1 flex min-h-0 min-w-0 flex-1 flex-col divide-y divide-line">
          {rows.map((row) => {
            const cek = checks.get(row.id) ?? "OK";
            return (
              <li key={row.id} className="flex min-w-0 flex-1">
                <Link to="/unit/$cn" params={{ cn: row.cn }} className="flex min-h-11 w-full min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-1 py-1.5 hover:bg-soft 2xl:grid 2xl:grid-cols-[minmax(8rem,1.1fr)_minmax(7rem,0.9fr)_minmax(8rem,1.2fr)_minmax(6rem,0.7fr)_minmax(10rem,1.7fr)_auto] 2xl:gap-3">
                  <span className="min-w-0 flex-1 lg:flex-none">
                    <span className="block truncate font-mono text-[13px] font-semibold text-ink">{row.cn}</span>
                    <span className="mt-0.5 block text-[11px] text-muted 2xl:hidden">
                      {formatDate(row.tanggal)} · {row.jenis === "UPDATE HM" ? "Catatan HM" : row.komponen}
                      {row.hm != null ? ` · HM ${formatHm(row.hm)}` : ""}
                      {row.jenis === "GANTI KOMPONEN" ? ` · Mekanik: ${row.mechanicName || "Belum dicatat"}` : ""}
                    </span>
                  </span>
                  <span className="hidden whitespace-nowrap text-xs text-muted 2xl:block">{formatDate(row.tanggal)}</span>
                  <span className="hidden min-w-0 break-words text-xs text-ink 2xl:block">{row.jenis === "UPDATE HM" ? "Catatan HM" : row.komponen}</span>
                  <span className="hidden whitespace-nowrap text-xs tabular-nums text-muted 2xl:block">{row.hm == null ? "HM -" : `HM ${formatHm(row.hm)}`}</span>
                  <span className="hidden min-w-0 break-words text-xs text-muted 2xl:block">{row.jenis === "GANTI KOMPONEN" ? row.mechanicName || "Mekanik belum dicatat" : "—"}</span>
                  <span className={`inline-flex shrink-0 items-center gap-1 justify-self-end rounded-md px-2 py-1 text-xs font-medium ${cek === "OK" ? "bg-ok-bg text-ok" : "bg-danger-bg text-danger"}`} title={cek === "OK" ? undefined : cek}>
                    {cek === "OK" ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />}
                    {cek === "OK" ? "OK" : "Cek"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/** Rows whose CEK is not OK (Excel DASHBOARD "BARIS PERLU DICEK"). */
export function CheckList({ events, checks }: { events: EventRec[]; checks: Map<number, string> }) {
  const rows = events.filter((e) => (checks.get(e.id) ?? "OK") !== "OK").slice(0, 20);
  if (rows.length === 0) return null;
  return (
    <section aria-label="Catatan HM dan ganti part yang perlu dicek" className="flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card p-2.5 sm:p-3">
      <div className="mb-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <ClipboardCheck className="h-4 w-4 shrink-0 text-amber" aria-hidden="true" />
        <h3 className="text-[15px] font-semibold text-ink">{rows.length} catatan HM/ganti part perlu dicek</h3>
        <span className="text-xs text-muted">Isi catatan ini tidak lolos pemeriksaan. Pilih unit untuk melihat dan memperbaikinya.</span>
      </div>
      <ul className="-mx-1 flex min-h-0 min-w-0 flex-1 flex-col">
        {rows.map((row) => (
          <li key={row.id} className="flex min-w-0 flex-1 border-b border-line last:border-b-0">
            <Link
              to="/unit/$cn"
              params={{ cn: row.cn }}
              className="flex min-h-11 w-full min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-1 py-1.5 transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-[13px] font-medium text-ink">{row.cn} · {formatDate(row.tanggal)}</span>
                <span className="mt-0.5 block break-words text-xs leading-snug text-danger">{checks.get(row.id)}</span>
                {row.jenis === "GANTI KOMPONEN" ? <span className="mt-0.5 block break-words text-[11px] leading-snug text-muted">Mekanik: {row.mechanicName || "Belum dicatat"}</span> : null}
              </span>
              <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md bg-danger-bg px-2 py-1 text-xs font-semibold text-danger"><TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />Cek</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
