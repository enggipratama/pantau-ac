import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { StatusCounts } from "@/lib/insights";
import type { StatusName } from "@/lib/engine";
import { StatusTile } from "@/components/ui";
import { STATUS_FILL_CLASS } from "@/lib/status-style";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const SEGMENTS: { key: StatusName; className: string; label: string }[] = [
  { key: "OVERDUE", className: STATUS_FILL_CLASS.OVERDUE, label: "Lewat target HM" },
  { key: "CEK HM", className: STATUS_FILL_CLASS["CEK HM"], label: "Perbarui HM" },
  { key: "URGENT PREPARE", className: STATUS_FILL_CLASS["URGENT PREPARE"], label: "Segera siapkan part" },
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
    <Card className="flex h-full min-w-0 flex-col rounded-2xl p-2.5 sm:p-3">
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
      <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted" aria-label="Keterangan status">
        {SEGMENTS.map((segment) => (
          <li key={segment.key} className="inline-flex items-center gap-1.5">
            <StatusTile status={segment.key} size="sm" />
            {segment.label} <span className="font-semibold tabular-nums text-ink">{counts[segment.key].toLocaleString("id-ID")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StatusKey() {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
      {SEGMENTS.map((segment) => (
        <li key={segment.key} className="inline-flex items-center gap-1.5">
          <StatusTile status={segment.key} size="sm" />
          {segment.label}
        </li>
      ))}
    </ul>
  );
}

const GUIDE = [
  { key: "OVERDUE", title: "Lewat target HM", text: "Umur pakai sudah mencapai target HM." },
  { key: "CEK HM", title: "Perbarui HM", text: "HM lama belum diperbarui dan perkiraan jadwal sudah lewat. Perbarui HM unit." },
  { key: "URGENT PREPARE", title: "Segera siapkan part", text: "Segera: jadwal sudah dekat, siapkan part-nya." },
  { key: "PREPARE PART", title: "Siapkan part", text: "Siapkan part-nya, jadwal ganti sudah mendekat." },
  { key: "AMAN", title: "Aman", text: "Jadwal ganti masih jauh, belum perlu disiapkan." },
] as const;

export function StatusGuide() {
  return (
    <ul className="grid grid-cols-2 items-stretch gap-2 sm:grid-cols-3 xl:grid-cols-5">
      {GUIDE.map((item) => {
        return (
          <li key={item.key} className="flex h-full min-w-0 flex-col rounded-xl border border-line bg-card p-2.5 sm:p-3">
            <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] font-semibold text-ink">
              <StatusTile status={item.key} size="sm" />
              {item.title}
            </p>
            <p className="mt-1 flex-1 text-xs text-pretty text-muted">{item.text}</p>
          </li>
        );
      })}
    </ul>
  );
}



/** Panel sebaris sama tinggi/lebar; ruang sisa diisi ringkasan mt-auto oleh pemakai. */
export function CardGrid({ children, cols = "lg:grid-cols-2", gap = "gap-2.5", className = "" }: { children: ReactNode; cols?: string; gap?: string; className?: string }) {
  return <div className={`grid min-w-0 items-stretch [&>*]:h-full [&>*]:min-w-0 ${gap} ${cols} ${className}`}>{children}</div>;
}
