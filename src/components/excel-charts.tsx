import { useState } from "react";
import { Modal } from "@/components/ui";
import { Link } from "@tanstack/react-router";
import { EmptyState } from "@/components/empty-state";
import { Check, ChevronDown, ClipboardCheck, History, TriangleAlert } from "lucide-react";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import { FitBox } from "@/components/fit-chart";
import { Panel } from "@/components/viz";
import { formatDate, formatHm } from "@/lib/format";
import type { LifetimeRow, Ranked } from "@/lib/analytics";
import type { EventRec } from "@/lib/engine";
import { percentOfTarget, wrapLabel } from "@/lib/wrap-label";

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

/**
 * Lebar sumbu label kategori: label panjang (nama komponen) dapat jatah lebih
 * lebar di card lebar supaya tidak membungkus 3 baris dan menekan bar jadi
 * serpihan; di card sempit tetap dibatasi agar bar masih terbaca.
 */
export function chartAxis(width: number, names: string[], mono = false): { axis: number; maxChars: number; lines: number } {
  const longest = names.reduce((max, name) => Math.max(max, name.length), 0);
  const wanted = Math.ceil(longest * (mono ? 6.8 : 6.1)) + 12;
  const cap = width < 520 ? 124 : Math.min(248, Math.floor(width * 0.42));
  const axis = Math.max(84, Math.min(wanted, cap));
  const maxChars = Math.max(8, Math.floor((axis - 10) / (mono ? 6.8 : 6.1)));
  const lines = names.reduce((sum, name) => sum + Math.max(1, wrapLabel(name, maxChars).length), 0);
  return { axis, maxChars, lines };
}

export type ChartDetailItem = { key: string; label: string; onPick: () => void; count?: number; shortLabel?: string };

/**
 * Keyboard path for charts whose segments only respond to pointer clicks:
 * the same popup, opened from plain buttons that name the period/category and its count.
 */
export function ChartDetailList({ items }: { items: ChartDetailItem[] }) {
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  // Periode kosong berurutan (count 0) diringkas jadi satu baris keterangan
  // supaya daftar tidak diawali sembilan bulan nol; datanya tetap ditampilkan
  // (rentang + jumlah periode), bukan disembunyikan.
  const entries: ({ kind: "item"; item: ChartDetailItem } | { kind: "zero"; key: string; label: string })[] = [];
  for (let i = 0; i < items.length;) {
    if (items[i].count === 0) {
      let j = i;
      while (j < items.length && items[j].count === 0) j++;
      const run = items.slice(i, j);
      if (run.length > 1) {
        const first = run[0].shortLabel ?? run[0].label;
        const last = run[run.length - 1].shortLabel ?? run[run.length - 1].label;
        entries.push({ kind: "zero", key: `zero-${run[0].key}`, label: `${first}–${last} — 0 part (${run.length} periode kosong)` });
        i = j;
        continue;
      }
    }
    entries.push({ kind: "item", item: items[i] });
    i++;
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-3 flex min-h-9 w-full items-center gap-1.5 border-t border-line pt-2 text-left text-[13px] font-semibold text-steel">
        <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
        Rincian grafik
      </button>
      <Modal open={open} title="Rincian grafik" onClose={() => setOpen(false)} size="lg" scrollList>
        <ul className="grid gap-2 sm:grid-cols-2">
          {entries.map((entry) => entry.kind === "zero" ? (
            <li key={entry.key} className="min-w-0 sm:col-span-2">
              <p className="flex min-h-9 w-full min-w-0 items-center break-words rounded-lg border border-dashed border-line bg-soft/50 px-2.5 py-1.5 text-[13px] text-muted">{entry.label}</p>
            </li>
          ) : (
            <li key={entry.item.key} className="min-w-0">
              <button type="button" aria-haspopup="dialog" onClick={() => { setOpen(false); entry.item.onPick(); }} className="min-h-9 w-full min-w-0 break-words rounded-lg border border-line bg-card px-2.5 py-1.5 text-left text-[13px] text-ink hover:bg-soft">
                {entry.item.label}
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}

/** Horizontal bars for a ranked list (Excel DASHBOARD "Top 10" charts). */
/** `slots`: reserve height for this many rows so side-by-side charts share one plot height and their axes line up. */
export function RankBars({ rows, name, empty, mono = false, slots, onPick }: { rows: Ranked[]; name: string; empty: string; mono?: boolean; slots?: number; onPick: (row: Ranked) => void }) {
  if (rows.length === 0) return <EmptyState compact message={empty} />;
  return (
    <>
    <FitBox>
      {(width) => {
        const { axis, maxChars, lines: lineCount } = chartAxis(width, rows.map((row) => row.name), mono);
        const height = slots ? Math.max(180, Math.max(rows.length, slots) * 28 + 24) : Math.max(180, rows.length * 20 + lineCount * 13 + 24);
        return (
          <ChartContainer touchTooltip={false} config={{ n: { label: name, color: "var(--color-steel)" } }} style={{ height }} className="touch-pan-y">
              <BarChart layout="vertical" data={rows} margin={{ top: 4, right: 28, left: 4, bottom: 0 }}>
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "var(--color-muted)" }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={axis}
                  tick={<WrapTick maxChars={maxChars} mono={mono} />}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                />
                <Bar dataKey="n" className="cursor-pointer" onClick={(_,index)=>{const row=rows[index];if(row)onPick(row);}} name={name} fill="var(--color-n)" radius={[0, 3, 3, 0]} minPointSize={2} isAnimationActive={false}>
                  <LabelList dataKey="n" position="right" offset={4} fontSize={11} fill="var(--color-muted)" />
                </Bar>
              </BarChart>
          </ChartContainer>
        );
      }}
    </FitBox>
    <ChartDetailList items={rows.map((row) => ({ key: row.name, label: `${row.name} — ${row.n.toLocaleString("id-ID")} ${name.toLocaleLowerCase("id-ID")}`, count: row.n, shortLabel: row.name, onPick: () => onPick(row) }))} />
    </>
  );
}

const LIFE_SERIES = [
  { key: "riwayat", label: "Umur riwayat", hint: "rata-rata part yang sudah diganti lagi", fill: "bg-steel/45" },
  { key: "aktual", label: "Umur terpasang", hint: "rata-rata part yang masih terpasang", fill: "bg-steel" },
] as const;

/**
 * Excel DASHBOARD "Lifetime vs SPO per Komponen (HM)", shown as % of each component's own SPO target
 * so a 12.000 HM target does not dwarf the real lifetimes. Same numbers as the Excel chart.
 */
export function LifetimeBars({ rows, onPick }: { rows: LifetimeRow[]; onPick: (row: LifetimeRow, series: "riwayat" | "aktual") => void }) {
  if (rows.length === 0) return <p className="text-[13px] text-muted">Belum ada komponen di data master.</p>;
  const shares = rows.flatMap((row) => [percentOfTarget(row.riwayat, row.spo) ?? 0, percentOfTarget(row.aktual, row.spo) ?? 0]);
  const scale = Math.min(200, Math.max(100, Math.ceil(Math.max(...shares) / 25) * 25));
  const at = (pct: number) => `${(Math.min(pct, scale) / scale) * 100}%`;
  return (
    <div className="flex flex-col">
      <ul className="order-2 mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Keterangan">
        {LIFE_SERIES.map((series) => (
          <li key={series.key} className="flex items-center gap-1.5">
            <span className={`inline-block h-3 w-3 rounded-[4px] border border-ink/40 ${series.fill}`} aria-hidden="true" />
            {series.label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-0.5 bg-danger" aria-hidden="true" />
          {scale > 100 ? `100% = target SPO (skala sampai ${scale}%)` : "100% = target SPO"}
        </li>
      </ul>
      <ul className="order-1 grid gap-x-8 lg:grid-cols-2">
        {rows.map((row) => (
          <li key={row.komponen} className="border-b border-line py-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span title={row.komponen} className="min-w-0 break-words text-pretty text-[13px] font-medium">{row.komponen}</span>
              <span className="shrink-0 text-xs text-muted tabular-nums">SPO {formatHm(row.spo)} HM</span>
            </div>
            {LIFE_SERIES.map((series) => {
              const value = row[series.key];
              const pct = percentOfTarget(value, row.spo);
              return (
                <button type="button" key={series.key} disabled={value==null} onClick={()=>onPick(row,series.key)} className="mt-1 block min-h-8 w-full rounded-lg px-1 py-1 text-left enabled:cursor-pointer enabled:hover:bg-soft/60 disabled:cursor-default">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-muted">{series.label}</span>
                    <span className={`tabular-nums ${pct != null && pct > 100 ? "font-semibold text-danger" : "text-ink"}`}>
                      {pct == null || value == null ? "belum ada data" : `${pct}% · ${formatHm(value)} / ${formatHm(row.spo)} HM`}
                    </span>
                  </div>
                  <div className="relative mt-1 h-2 rounded-md bg-soft ring-1 ring-line ring-inset" aria-hidden="true">
                    {pct != null && pct > 0 ? (
                      <div className={`h-full rounded-md ${series.fill}`} style={{ width: at(pct), minWidth: 3 }} />
                    ) : null}
                    <span className="absolute -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 bg-danger" style={{ left: at(100) }} />
                  </div>
                </button>
              );
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Excel HOME "5 INPUT TERAKHIR": the newest rows by entry order. */
export function RecentInputs({ events, checks }: { events: EventRec[]; checks: Map<number, string> }) {
  const rows = [...events].sort((a, b) => b.id - a.id).slice(0, 5);
  return (
    <Panel compact icon={History} title="5 catatan terakhir" note="Urut dari yang paling baru dicatat." className="@container">
      {rows.length === 0 ? (
        <p className="text-[13px] text-muted">Belum ada catatan.</p>
      ) : (
        <ul className="-mx-1 min-w-0 divide-y divide-line">
          {rows.map((row) => {
            const cek = checks.get(row.id) ?? "OK";
            return (
              <li key={row.id} className="min-w-0">
                <Link to="/unit/$cn" params={{ cn: row.cn }} className="flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-lg px-1 py-1.5 hover:bg-soft @[44rem]:grid @[44rem]:grid-cols-[minmax(8rem,1.1fr)_minmax(7rem,0.9fr)_minmax(8rem,1.2fr)_minmax(6rem,0.7fr)_minmax(10rem,1.7fr)_auto] @[44rem]:gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block break-all font-mono text-[13px] font-semibold text-ink">{row.cn}</span>
                    <span className="mt-0.5 block break-words text-pretty text-[11px] leading-relaxed text-muted @[44rem]:hidden">
                      {formatDate(row.tanggal)} · {row.jenis === "UPDATE HM" ? "Catatan HM" : row.komponen}
                      {row.hm != null ? ` · HM ${formatHm(row.hm)}` : ""}
                      {row.jenis === "GANTI KOMPONEN" ? ` · Mekanik: ${row.mechanicName || "Belum dicatat"}` : ""}
                    </span>
                  </span>
                  <span className="hidden whitespace-nowrap text-xs text-muted @[44rem]:block">{formatDate(row.tanggal)}</span>
                  <span className="hidden min-w-0 break-words text-xs text-ink @[44rem]:block">{row.jenis === "UPDATE HM" ? "Catatan HM" : row.komponen}</span>
                  <span className="hidden whitespace-nowrap text-xs tabular-nums text-muted @[44rem]:block">{row.hm == null ? "HM -" : `HM ${formatHm(row.hm)}`}</span>
                  <span className="hidden min-w-0 break-words text-xs text-muted @[44rem]:block">{row.jenis === "GANTI KOMPONEN" ? row.mechanicName || "Mekanik belum dicatat" : "—"}</span>
                  <span className={`inline-flex shrink-0 items-center gap-1 justify-self-end rounded-md px-2 py-1 text-xs font-medium ${cek === "OK" ? "bg-ok-bg text-ok" : "bg-danger-bg text-danger"}`} title={cek === "OK" ? undefined : cek}>
                    {cek === "OK" ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />}
                    {cek === "OK" ? "Catatan OK" : "Perlu dicek"}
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
    <section aria-label="Catatan yang perlu dicek" className="flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card p-3 sm:p-4">
      <div className="mb-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <ClipboardCheck className="h-4 w-4 shrink-0 text-amber" aria-hidden="true" />
        <h3 className="text-[15px] font-semibold text-ink">{rows.length} catatan perlu dicek</h3>
        <span className="text-xs text-muted">Pilih unit untuk melihat dan memperbaiki catatan.</span>
      </div>
      <ul className="-mx-1 min-w-0">
        {rows.map((row) => (
          <li key={row.id} className="min-w-0 border-b border-line last:border-b-0">
            <Link
              to="/unit/$cn"
              params={{ cn: row.cn }}
              className="flex min-h-11 min-w-0 items-start justify-between gap-2 rounded-lg px-1 py-1.5 transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block break-words font-mono text-[13px] font-medium text-ink">{row.cn} · {formatDate(row.tanggal)}</span>
                <span className="mt-0.5 block break-words text-xs leading-snug text-danger">{checks.get(row.id)}</span>
                {row.jenis === "GANTI KOMPONEN" ? <span className="mt-0.5 block break-words text-[11px] leading-snug text-muted">Mekanik: {row.mechanicName || "Belum dicatat"}</span> : null}
              </span>
              <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md bg-danger-bg px-2 py-1 text-xs font-semibold text-danger"><TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />Perlu dicek</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
