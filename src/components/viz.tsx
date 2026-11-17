import type { ReactNode } from "react";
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
  return <span className={`inline-block shrink-0 rounded-sm ${className} ${STATUS_FILL_CLASS[status]}`} aria-hidden="true" />;
}

/** Chart/list card: shadcn Card with title, optional note and action. */
export function Panel({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          {note ? <CardDescription>{note}</CardDescription> : null}
        </div>
        {action ? <CardAction>{action}</CardAction> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function StackMeter({ counts }: { counts: StatusCounts }) {
  const total = SEGMENTS.reduce((sum, segment) => sum + counts[segment.key], 0);
  if (!total) return <div className="h-2 rounded-full bg-soft" />;
  return (
    <div
      className="flex h-2.5 gap-px overflow-hidden rounded-full bg-soft"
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
  { key: "URGENT PREPARE", title: "Segera siapkan", text: "Jatuh tempo dalam 1 bulan." },
  { key: "PREPARE PART", title: "Siapkan part", text: "Jatuh tempo dalam 1 sampai 2 bulan." },
  { key: "AMAN", title: "Aman", text: "Masih lebih dari 2 bulan." },
] as const;

export function StatusGuide() {
  return (
    <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {GUIDE.map((item) => {
        return (
          <li key={item.key} className="rounded-xl border border-line bg-card px-3 py-3">
            <p className="flex items-center gap-2 text-sm font-medium">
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

type TipRow = { name?: string; value?: number | string; dataKey?: string | number };

export function ChartTip({ active, payload, label }: { active?: boolean; payload?: TipRow[]; label?: string | number }) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((row) => row.value !== 0 && row.value !== "0");
  if (!rows.length) return null;
  return (
    <div className="rounded-md border border-line bg-card px-3 py-2 text-xs">
      {label != null && label !== "" ? <p className="mb-1 font-medium">{label}</p> : null}
      <ul className="space-y-0.5">
        {rows.map((row) => (
          <li key={String(row.dataKey ?? row.name)} className="flex items-center justify-between gap-4">
            <span className="text-muted">{row.name}</span>
            <span className="font-mono tabular-nums">{row.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Shared grid for side-by-side cards. Always `items-start`: every card keeps the height of its own
 * content, so a short card never stretches to match a taller neighbour.
 */
export function CardGrid({ children, cols = "lg:grid-cols-2", gap = "gap-4", className = "" }: { children: ReactNode; cols?: string; gap?: string; className?: string }) {
  return <div className={`grid min-w-0 items-start ${gap} ${cols} ${className}`}>{children}</div>;
}
