import { useState } from "react";
import { Modal } from "@/components/ui";
import { DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Link } from "@tanstack/react-router";
import { EmptyState } from "@/components/empty-state";
import { Check, ChevronDown, ClipboardCheck, History, TriangleAlert } from "lucide-react";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import { FitBox } from "@/components/fit-chart";
import { Panel, barFraction } from "@/components/viz";
import { btnPrimary } from "@/lib/button-style";
import { formatAvg, formatDate, formatHm } from "@/lib/format";
import type { LifetimeRow, Ranked } from "@/lib/analytics";
import type { EventRec } from "@/lib/engine";
import { targetPercent, wrapAxis, wrapLabel } from "@/lib/wrap-label";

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
      <button type="button" onClick={() => setOpen(true)} className="mt-1.5 flex min-h-9 w-full items-center gap-1.5 border-t border-line pt-1.5 text-left text-[13px] font-semibold text-steel">
        <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
        Rincian grafik
      </button>
      <Modal
        open={open}
        title="Rincian grafik"
        description="Pilih periode/kategori untuk rinciannya."
        onClose={() => setOpen(false)}
        size="lg"
        scrollList
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
        <ul className="grid min-h-0 flex-1 content-start gap-1.5 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.key} className="min-w-0">
              <button type="button" aria-haspopup="dialog" onClick={() => { setOpen(false); item.onPick(); }} className="min-h-9 w-full min-w-0 break-words rounded-xl border border-line bg-card px-2.5 py-1.5 text-left text-[13px] text-ink hover:bg-soft">
                {item.label}
              </button>
            </li>
          ))}
        </ul>
        <p className="shrink-0 break-words text-xs tabular-nums text-muted">{items.length.toLocaleString("id-ID")} periode/kategori</p>
        <DialogFooter><button type="button" className={`${btnPrimary} w-full justify-center`} onClick={() => setOpen(false)}>Tutup</button></DialogFooter>
        </div>
      </Modal>
    </>
  );
}

/** Horizontal bars for a ranked list (Excel DASHBOARD "Top 10" charts), summarised:
 * the card shows the top `limit` rows compactly, the full list stays one tap away in
 * the "Rincian grafik" popup. Chart height follows the number of actual rows. */
export function RankBars({ rows, name, empty, mono = false, limit = 5, onPick }: { rows: Ranked[]; name: string; empty: string; mono?: boolean; limit?: number; onPick: (row: Ranked) => void }) {
  if (rows.length === 0) return <EmptyState compact message={empty} />;
  const shown = rows.slice(0, limit);
  const total = rows.reduce((sum, row) => sum + row.n, 0);
  const scaleMax = Math.max(1, ...shown.map((row) => row.n));
  const unit = name === "Catatan ganti" ? "catatan" : name === "Part terpasang" ? "part" : name.toLocaleLowerCase("id-ID");
  const top = rows[0];
  return (
    <div className="flex min-h-0 flex-col">
    <FitBox placeholderHeight={Math.max(80, shown.length * 30 + 24)}>
      {(width) => {
        const { axis, maxChars, lines: lineCount } = wrapAxis(width, shown.map((row) => row.name), mono);
        const height = Math.max(80, shown.length * 24 + lineCount * 6 + 24);
        return (
          <ChartContainer touchTooltip={false} config={{ n: { label: name, color: "var(--color-steel)" } }} style={{ height }} className="touch-pan-y">
              <BarChart layout="vertical" data={shown} margin={{ top: 2, right: 36, left: 4, bottom: 0 }}>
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
                <Bar dataKey="n" maxBarSize={14} className="cursor-pointer" onClick={(_,index)=>{const row=shown[index];if(row)onPick(row);}} name={name} fill="var(--color-n)" radius={[0, 3, 3, 0]} isAnimationActive={false}>
                  <LabelList dataKey="n" position="right" offset={4} fontSize={11} fill="var(--color-muted)" formatter={(value: number)=>value.toLocaleString("id-ID")} />
                </Bar>
              </BarChart>
          </ChartContainer>
        );
      }}
    </FitBox>
    <p className="flex flex-wrap justify-between gap-x-3 gap-y-1 pt-2 text-[11px] text-muted">
      <span className="min-w-0 break-words">Tertinggi <span className="font-semibold text-ink">{top.name}</span> · {top.n.toLocaleString("id-ID")} {unit}</span>
      <span className="shrink-0 font-semibold tabular-nums text-ink">Total {total.toLocaleString("id-ID")} {unit}</span>
      <span className="w-full">Skala 0–{scaleMax.toLocaleString("id-ID")} {unit}.</span>
      {rows.length > shown.length ? <span className="w-full">+{rows.length - shown.length} di Rincian grafik.</span> : null}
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
  { key: "riwayat", label: "Umur hingga diganti", fill: "bg-steel/45" },
  { key: "aktual", label: "Umur terpasang", fill: "bg-steel" },
] as const;

const formatTargetPercent = (percent: number) => percent.toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "%";

/** Each track represents 100% of that part's own HM target, not a shared HM scale.
 * Values above target retain the real percentage and HM in text; the bar stops at 100%.
 */
export function LifetimeBars({ rows, onPick }: { rows: LifetimeRow[]; onPick: (row: LifetimeRow, series: "riwayat" | "aktual") => void }) {
  const [openAll, setOpenAll] = useState(false);
  if (rows.length === 0) return <p className="text-[13px] text-muted">Belum ada komponen master.</p>;
  const hasTarget = (row: LifetimeRow) => Number.isFinite(row.spo) && row.spo > 0;
  const hasAge = (row: LifetimeRow) => LIFE_SERIES.some(({key}) => targetPercent(row[key], row.spo) != null);
  const pctOf = (row: LifetimeRow) => Math.max(targetPercent(row.riwayat, row.spo) ?? 0, targetPercent(row.aktual, row.spo) ?? 0);
  const withData = rows.filter((row) => hasTarget(row) && hasAge(row))
    .sort((a, b) => pctOf(b) - pctOf(a) || a.komponen.localeCompare(b.komponen));
  const noTarget = rows.filter((row) => !hasTarget(row));
  const noData = rows.filter((row) => hasTarget(row) && !hasAge(row));
  const shown = withData.slice(0, 8);
  const renderRow = (row: LifetimeRow) => (
    <li key={row.komponen} className="min-w-0 border-b border-line py-1.5">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
        <span title={row.komponen} className="min-w-0 flex-1 line-clamp-2 break-words text-[13px] font-medium">{row.komponen}</span>
        <span className="shrink-0 text-xs text-muted tabular-nums">Target {formatHm(row.spo)} HM</span>
      </div>
      {LIFE_SERIES.map((series) => {
        const value = row[series.key];
        const pct = targetPercent(value, row.spo);
        return (
          <button type="button" key={series.key} disabled={pct==null} onClick={()=>{setOpenAll(false);onPick(row,series.key);}} className="mt-0.5 block min-h-8 w-full min-w-0 rounded-lg px-1 py-0.5 text-left enabled:cursor-pointer enabled:hover:bg-soft/50 disabled:cursor-default">
            <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs">
              <span className="text-muted">{series.label}</span>
              <span className="min-w-0 break-words text-right tabular-nums text-ink">
                {pct == null || value == null ? "Belum ada data" : <><span className="font-semibold">{formatTargetPercent(pct)}</span> · {formatAvg(value)} HM</>}
              </span>
            </div>
            {value != null && pct != null ? <div
              className="mt-0.5 h-2 overflow-hidden rounded-md bg-soft ring-1 ring-line ring-inset"
              role="img"
              aria-label={`${series.label}: ${formatAvg(value)} HM, ${formatTargetPercent(pct)} dari target ${formatHm(row.spo)} HM${pct > 100 ? "; melebihi target, bar penuh" : ""}.`}
            >
              <div className={`h-full rounded-md ${series.fill}`} style={{ width: `${barFraction(pct, 100) * 100}%` }} />
            </div> : null}
          </button>
        );
      })}
    </li>
  );
  const groupChips = (label: string, group: LifetimeRow[]) => group.length === 0 ? null : (
    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
      <span className="font-semibold text-ink">{label} ({group.length} jenis):</span>
      {group.map((row) => (
        <span key={row.komponen} title={row.komponen} className="inline-flex h-[20px] min-w-0 max-w-full items-center whitespace-nowrap rounded-md border border-line bg-soft/50 px-1.5 text-[11px] font-semibold leading-none text-ink"><span className="truncate">{row.komponen}</span></span>
      ))}
    </p>
  );
  return (
    <div className="flex min-w-0 flex-col">
      <p className="text-xs text-muted"><span className="font-semibold tabular-nums text-ink">{withData.length}</span> jenis part dengan data · persentase tertinggi dulu</p>
      {shown.length ? (
        <ul className="mt-0.5 grid min-w-0 gap-x-8 lg:grid-cols-2">{shown.map(renderRow)}</ul>
      ) : (
        <p className="mt-1.5 text-[13px] text-muted">Belum ada umur dan target HM valid.</p>
      )}
      {withData.length > shown.length ? (
        <button type="button" onClick={() => setOpenAll(true)} aria-haspopup="dialog" className="mt-1.5 flex min-h-9 w-full items-center gap-1.5 border-t border-line pt-1.5 text-left text-[13px] font-semibold text-steel">
          <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          Lihat semua {withData.length} jenis part
        </button>
      ) : null}
      {groupChips("Target HM belum diisi", noTarget)}
      {groupChips("Belum ada umur pakai", noData)}
      <Modal
        open={openAll}
        title="Rata-rata umur part vs target"
        description="100% = target HM tiap part."
        onClose={() => setOpenAll(false)}
        size="lg"
        scrollList
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
          <ul className="grid min-h-0 min-w-0 flex-1 content-start gap-x-8 overflow-y-auto overscroll-contain pr-1 lg:grid-cols-2">
            {withData.map(renderRow)}
          </ul>
          <p className="shrink-0 break-words text-xs tabular-nums text-muted">{withData.length.toLocaleString("id-ID")} jenis part dengan data</p>
          <DialogFooter><button type="button" className={`${btnPrimary} w-full justify-center`} onClick={() => setOpenAll(false)}>Tutup</button></DialogFooter>
        </div>
      </Modal>
    </div>
  );
}

/** Excel HOME "5 INPUT TERAKHIR": the newest rows by entry order. */
export function RecentInputs({ events, checks }: { events: EventRec[]; checks: Map<number, string> }) {
  const rows = [...events].sort((a, b) => b.id - a.id).slice(0, 5);
  return (
    <Panel compact naturalHeight icon={History} title="5 input terakhir" note="Urutan input, bukan tanggal pekerjaan.">
      {rows.length === 0 ? (
        <p className="text-[13px] text-muted">Belum ada catatan.</p>
      ) : (
        <ul className="-mx-1 flex min-h-0 min-w-0 flex-col divide-y divide-line">
          {rows.map((row) => {
            const cek = checks.get(row.id) ?? "OK";
            return (
              <li key={row.id} className="flex min-w-0">
                <Link to="/unit/$cn" params={{ cn: row.cn }} className="flex min-h-11 w-full min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-1 py-1.5 hover:bg-soft lg:grid lg:grid-cols-[minmax(8rem,1.1fr)_minmax(7rem,0.9fr)_minmax(8rem,1.2fr)_minmax(6rem,0.7fr)_minmax(10rem,1.7fr)_auto] lg:gap-3">
                  <span className="min-w-0 flex-1 lg:flex-none">
                    <span className="block truncate font-mono text-[13px] font-semibold text-ink">{row.cn}</span>
                    <span className="mt-0.5 block text-[11px] text-muted lg:hidden">
                      {formatDate(row.tanggal)} · {row.jenis === "UPDATE HM" ? "Catatan HM" : row.komponen}
                      {row.hm != null ? ` · ${formatHm(row.hm)} HM` : ""}
                      {row.jenis === "GANTI KOMPONEN" ? ` · Mekanik: ${row.mechanicName || "Belum dicatat"}` : ""}
                    </span>
                  </span>
                  <span className="hidden whitespace-nowrap text-xs text-muted lg:block">{formatDate(row.tanggal)}</span>
                  <span className="hidden min-w-0 break-words text-xs text-ink lg:block">{row.jenis === "UPDATE HM" ? "Catatan HM" : row.komponen}</span>
                  <span className="hidden whitespace-nowrap text-xs tabular-nums text-muted lg:block">{row.hm == null ? "HM -" : `${formatHm(row.hm)} HM`}</span>
                  <span className="hidden min-w-0 break-words text-xs text-muted lg:block">{row.jenis === "GANTI KOMPONEN" ? row.mechanicName || "Mekanik belum dicatat" : "—"}</span>
                  <Badge tone={cek === "OK" ? "ok" : "danger"} className="justify-self-end" title={cek === "OK" ? "HM, part dan data inti valid; mekanik diperiksa terpisah" : cek}>
                    {cek === "OK" ? <Check aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
                    {cek === "OK" ? "Data inti OK" : "Cek data inti"}
                  </Badge>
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
  const flagged = events.filter((e) => (checks.get(e.id) ?? "OK") !== "OK");
  const rows = flagged.slice(0, 20);
  if (rows.length === 0) return null;
  return (
    <section aria-label="Catatan HM dan ganti part yang perlu dicek" className="flex h-auto min-w-0 flex-col rounded-2xl border border-line bg-card p-2.5 sm:p-3">
      <div className="mb-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <ClipboardCheck className="h-4 w-4 shrink-0 text-amber" aria-hidden="true" />
        <h3 className="text-[15px] font-semibold text-ink">{flagged.length} catatan data inti perlu dicek</h3>
        <span className="text-xs text-muted">{flagged.length>rows.length ? `Menampilkan ${rows.length} catatan pertama.` : "Pilih unit untuk memperbaikinya."}</span>
      </div>
      <ul className="-mx-1 flex min-h-0 min-w-0 flex-col">
        {rows.map((row) => (
          <li key={row.id} className="flex min-w-0 border-b border-line last:border-b-0">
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
              <Badge tone="danger" className="mt-0.5"><TriangleAlert aria-hidden="true" />Cek</Badge>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
