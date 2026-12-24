import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { StatusCounts } from "@/lib/insights";
import type { StatusName } from "@/lib/engine";
import { StatusTile } from "@/components/ui";
import { STATUS_FILL_CLASS } from "@/lib/status-style";
import { STATUS_LABEL, STATUS_ORDER } from "@/lib/status-label";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Satu urutan dan label status di mana pun (status-label.ts): legenda memakai
 * label penuh berband jadwal ("Aman · >2 bulan", "Siapkan part · 1–2 bulan",
 * "Segera siapkan · ≤1 bulan", Perbarui HM, Lewat target HM); badge memakai
 * label singkatnya. Band adalah ambang jadwal bawaan (siapkan 1–2, segera ≤1).
 */
const SEGMENTS: { key: StatusName; className: string; label: string }[] = STATUS_ORDER.map((key) => ({
  key,
  className: STATUS_FILL_CLASS[key],
  label: STATUS_LABEL[key],
}));

/**
 * Pure bar-scale helpers, shared by every hand-drawn bar so lengths stay
 * proportional to values. A bar's length is always value ÷ scale maximum,
 * clamped to the plot; there is no full-height/full-width pale track behind
 * a short bar (that track is what made unequal Riwayat months look equal).
 * Verified by qa-bar-scale.mjs next to the repo.
 */
export function barFraction(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(1, Math.max(0, value / max));
}

/** Share of one stacked segment inside its own bar (0 when the bar is empty). */
export function segmentFraction(count: number, total: number): number {
  return barFraction(count, total);
}

/**
 * Zoomed axis maximum for skewed values (SPO ages: most under 500 HM, a few
 * targets at 12.000 HM). Returns a round ceiling at or above the 90th
 * percentile, so typical bars stay readable; anything larger is capped at
 * the plot edge and must be marked as cut off with its real value in text.
 */
export function zoomScaleMax(values: number[]): number {
  const sorted = values.filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return 1000;
  const p90 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.9) - 1)];
  const magnitude = 10 ** Math.floor(Math.log10(p90));
  const steps = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const step = steps.find((candidate) => candidate * magnitude >= p90) ?? 10;
  return step * magnitude;
}

const pctOf = (part: number, total: number) =>
  total > 0 ? `${((part / total) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : "0%";

/** Call as a function inside a recharts chart (recharts drops unknown child components, but keeps a raw <defs>). */
export function StatusPatternDefs({ prefix }: { prefix: string }) {
  return (
    <defs>
      <pattern id={`${prefix}-urgent`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" fill="var(--color-s-urgent)" />
        <rect width="2" height="6" fill="rgb(255 255 255 / 0.38)" />
      </pattern>
    </defs>
  );
}

/** Swatch that matches the bar fill (incl. stripes), for legends. */
export function StatusSwatch({ status, className = "h-3 w-3" }: { status: StatusName; className?: string }) {
  return <span className={`inline-block shrink-0 rounded-[4px] ${className} ${STATUS_FILL_CLASS[status]}`} aria-hidden="true" />;
}

/** Chart/list card: shadcn Card with title, optional note and action. */
export function Panel({
  title,
  note,
  action,
  icon: Icon,
  compact = false,
  naturalHeight = false,
  children,
}: {
  title: string;
  note?: string;
  action?: ReactNode;
  icon?: LucideIcon;
  compact?: boolean;
  naturalHeight?: boolean;
  children: ReactNode;
}) {
  return (
    <Card className={`flex ${naturalHeight?"h-auto":"h-full"} min-w-0 flex-col rounded-2xl p-2.5 sm:p-3`}>
      <CardHeader className={compact ? "mb-1" : "mb-1.5"}>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start gap-2">
            {Icon ? <Icon className="mt-0.5 h-4 w-4 shrink-0 text-steel" aria-hidden="true" /> : null}
            <CardTitle title={typeof title === "string" ? title : undefined}>{title}</CardTitle>
          </div>
          {note ? <CardDescription className="leading-snug">{note}</CardDescription> : null}
        </div>
        {action ? <CardAction>{action}</CardAction> : null}
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">{children}</CardContent>
    </Card>
  );
}

/**
 * Stacked status bar. With `max` (the largest total among the sibling rows) the bar
 * length is absolute: a row with half the parts is half as long, on a 0–max scale.
 * Without `max` it can only show proportion, so the legend says so in words and every
 * segment carries its count and % of this row's total — never a bare same-length bar.
 * The legend always sits below the bar.
 */
export function StackMeter({
  counts,
  legend = false,
  max,
  unit = "part",
}: {
  counts: StatusCounts;
  legend?: boolean;
  max?: number;
  unit?: string;
}) {
  const total = SEGMENTS.reduce((sum, segment) => sum + counts[segment.key], 0);
  // Absolute whenever the caller supplies the sibling maximum — including the
  // largest row itself (total === max is a full bar on the 0–max scale, not a
  // proportion-only bar).
  const absolute = max != null && max > 0 && max >= total;
  const scale = absolute ? (max as number) : total;
  const bar = !total ? (
    <div className="h-2.5 rounded-md bg-soft" role="img" aria-label={`Tidak ada ${unit}`} />
  ) : (
    <div className="h-2.5 overflow-hidden rounded-md bg-soft/50 ring-1 ring-line ring-inset">
      <div
        className="flex h-full gap-px"
        role="img"
        aria-label={
          `Total ${total.toLocaleString("id-ID")} ${unit}: ` +
          SEGMENTS.filter((segment) => counts[segment.key] > 0)
            .map((segment) => `${segment.label} ${counts[segment.key].toLocaleString("id-ID")} ${unit} (${pctOf(counts[segment.key], total)} dari total)`)
            .join(", ") +
          (absolute
            ? `. Panjang batang sebanding jumlah, skala 0–${scale.toLocaleString("id-ID")} ${unit}.`
            : `. Lebar segmen adalah proporsi dari total baris ini, bukan skala jumlah antarbaris.`)
        }
        style={{ width: `${barFraction(total, scale) * 100}%` }}
      >
        {SEGMENTS.map((segment) =>
          counts[segment.key] > 0 ? (
            // minWidth keeps a 1-part segment visible as a marker; its count is in the legend/aria label.
            <div key={segment.key} className={segment.className} style={{ width: `${segmentFraction(counts[segment.key], total) * 100}%`, minWidth: 3 }} />
          ) : null,
        )}
      </div>
    </div>
  );
  if (!legend) return bar;
  return (
    <div className="min-w-0">
      {bar}
      <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted" aria-label="Keterangan status">
        {SEGMENTS.map((segment) => (
          <li key={segment.key} className="inline-flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <StatusTile status={segment.key} size="sm" />
            <span className="break-words">{segment.label}</span>
            <span className="font-semibold tabular-nums text-ink">
              {counts[segment.key].toLocaleString("id-ID")} {unit} · {pctOf(counts[segment.key], total)}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[11px] leading-snug text-muted">
        {absolute
          ? `Persen dari total ${total.toLocaleString("id-ID")} ${unit} di baris ini.`
          : `Persen dari total ${total.toLocaleString("id-ID")} ${unit} di baris ini.`}
      </p>
    </div>
  );
}

export function StatusKey({ labels = STATUS_LABEL }: { labels?: Record<StatusName,string> }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted" aria-label="Keterangan warna status">
      {SEGMENTS.map((segment) => (
        <li key={segment.key} className="inline-flex min-w-0 items-center gap-1.5">
          <StatusTile status={segment.key} size="sm" />
          <span className="break-words">{labels[segment.key]}</span>
        </li>
      ))}
    </ul>
  );
}

const GUIDE: { key: StatusName; text: string }[] = [
  { key: "AMAN", text: "Perkiraan ganti masih di luar batas persiapan site. Bukan hasil inspeksi AC." },
  { key: "PREPARE PART", text: "Perkiraan ganti masuk batas persiapan site." },
  { key: "URGENT PREPARE", text: "Perkiraan ganti masuk batas segera site." },
  { key: "CEK HM", text: "HM lama, jadwal terlewat. Perbarui HM unit dulu." },
  { key: "OVERDUE", text: "Umur pakai mencapai/melewati target HM. Ganti sekarang." },
];

export function StatusGuide() {
  return (
    <ul className="grid grid-cols-2 items-stretch gap-2 sm:grid-cols-6 xl:grid-cols-5 max-sm:[&>*:last-child]:col-span-2 sm:[&>*]:col-span-2 sm:[&>*:nth-child(n+4)]:col-span-3 xl:[&>*]:col-span-1">
      {GUIDE.map((item) => {
        return (
          <li key={item.key} className="flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card p-2.5 sm:p-3">
            <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] font-semibold text-ink">
              <StatusTile status={item.key} size="sm" />
              {STATUS_LABEL[item.key]}
            </p>
            <p className="mt-1 flex-1 text-xs text-pretty text-muted">{item.text}</p>
          </li>
        );
      })}
    </ul>
  );
}



/** Panel sebaris sama tinggi/lebar; ruang sisa diisi ringkasan mt-auto oleh pemakai. */
export function CardGrid({ children, cols = "lg:grid-cols-2", gap = "gap-2", className = "" }: { children: ReactNode; cols?: string; gap?: string; className?: string }) {
  return <div className={`grid min-w-0 items-stretch [&>*]:h-full [&>*]:min-w-0 ${gap} ${cols} ${className}`}>{children}</div>;
}
