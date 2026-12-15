import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { StatusCounts } from "@/lib/insights";
import type { StatusName } from "@/lib/engine";
import { StatusIcon } from "@/components/ui";
import { STATUS_FILL_CLASS } from "@/lib/status-style";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const SEGMENTS: { key: StatusName; className: string; label: string }[] = [
  { key: "OVERDUE", className: STATUS_FILL_CLASS.OVERDUE, label: "Lewat jadwal" },
  { key: "URGENT PREPARE", className: STATUS_FILL_CLASS["URGENT PREPARE"], label: "Segera siapkan" },
  { key: "PREPARE PART", className: STATUS_FILL_CLASS["PREPARE PART"], label: "Siapkan part" },
  { key: "AMAN", className: STATUS_FILL_CLASS.AMAN, label: "Aman" },
];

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
  children,
}: {
  title: string;
  note?: string;
  action?: ReactNode;
  icon?: LucideIcon;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <Card className="h-full min-w-0 rounded-2xl p-3 sm:p-4">
      <CardHeader className={compact ? "mb-2" : undefined}>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start gap-2">
            {Icon ? <Icon className="mt-0.5 h-4 w-4 shrink-0 text-steel" aria-hidden="true" /> : null}
            <CardTitle className="min-w-0 break-words text-[15px] font-semibold leading-snug tracking-tight sm:text-base">{title}</CardTitle>
          </div>
          {note ? <CardDescription className="leading-snug">{note}</CardDescription> : null}
        </div>
        {action ? <CardAction>{action}</CardAction> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function StackMeter({ counts, legend = false }: { counts: StatusCounts; legend?: boolean }) {
  const total = SEGMENTS.reduce((sum, segment) => sum + counts[segment.key], 0);
  const bar = !total ? <div className="h-2.5 rounded-md bg-soft" /> : (
    <div
      className="flex h-2.5 gap-px overflow-hidden rounded-md bg-soft"
      role="img"
      aria-label={SEGMENTS.filter((segment) => counts[segment.key] > 0)
        .map((segment) => `${segment.label} ${counts[segment.key]}`)
        .join(", ")}
    >
      {SEGMENTS.map((segment) =>
        counts[segment.key] > 0 ? (
          <div key={segment.key} className={segment.className} style={{ width: `${(counts[segment.key] / total) * 100}%` }} />
        ) : null,
      )}
    </div>
  );
  if (!legend) return bar;
  return (
    <div className="min-w-0">
      {bar}
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted" aria-label="Keterangan status">
        {SEGMENTS.map((segment) => (
          <li key={segment.key} className="inline-flex items-center gap-1.5">
            <StatusSwatch status={segment.key} />
            <StatusIcon status={segment.key} className="h-3.5 w-3.5 text-ink/70" />
            {segment.label} <span className="font-semibold tabular-nums text-ink">{counts[segment.key].toLocaleString("id-ID")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StatusKey() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {SEGMENTS.map((segment) => (
        <li key={segment.key} className="inline-flex items-center gap-1.5">
          <StatusSwatch status={segment.key} />
          <StatusIcon status={segment.key} className="h-3.5 w-3.5 text-ink/70" />
          {segment.label}
        </li>
      ))}
    </ul>
  );
}

const GUIDE = [
  { key: "OVERDUE", title: "Lewat jadwal", text: "Tanggal ganti sudah lewat." },
  { key: "URGENT PREPARE", title: "Segera siapkan", text: "Segera: jadwal sudah dekat, siapkan part-nya." },
  { key: "PREPARE PART", title: "Siapkan part", text: "Siapkan part-nya, jadwal ganti sudah mendekat." },
  { key: "AMAN", title: "Aman", text: "Jadwal ganti masih jauh, belum perlu disiapkan." },
] as const;

export function StatusGuide() {
  return (
    <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {GUIDE.map((item) => {
        return (
          <li key={item.key} className="min-w-0 rounded-2xl border border-line bg-card p-3 sm:p-4">
            <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-ink">
              <StatusSwatch status={item.key} />
              <StatusIcon status={item.key} className="h-4 w-4 text-ink/70" />
              {item.title}
            </p>
            <p className="mt-1 text-xs text-pretty text-muted">{item.text}</p>
          </li>
        );
      })}
    </ul>
  );
}



/**
 * Side-by-side dashboard panels share the same row height; children may opt out with self-start.
 */
export function CardGrid({ children, cols = "lg:grid-cols-2", gap = "gap-3 sm:gap-4", className = "" }: { children: ReactNode; cols?: string; gap?: string; className?: string }) {
  return <div className={`grid min-w-0 items-stretch ${gap} ${cols} ${className}`}>{children}</div>;
}
