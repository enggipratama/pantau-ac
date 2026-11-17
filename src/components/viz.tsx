import type { ReactNode } from "react";
import type { StatusCounts } from "@/lib/insights";
import type { StatusName } from "@/lib/engine";

const SEGMENTS: { key: StatusName; className: string; label: string }[] = [
  { key: "OVERDUE", className: "bg-danger", label: "Lewat jadwal" },
  { key: "URGENT PREPARE", className: "bg-amber", label: "Segera siapkan" },
  { key: "PREPARE PART", className: "bg-prepare", label: "Siapkan part" },
  { key: "AMAN", className: "bg-ok", label: "Aman" },
];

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
    <section className="min-w-0 rounded-xl border border-line bg-card p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          {note ? <p className="mt-1 text-xs text-pretty text-muted">{note}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function StackMeter({ counts }: { counts: StatusCounts }) {
  const total = SEGMENTS.reduce((sum, segment) => sum + counts[segment.key], 0);
  if (!total) return <div className="h-2 rounded-full bg-soft" />;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-soft" aria-hidden="true">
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
          <span className={`h-2 w-2 rounded-sm ${segment.className}`} />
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
        const tone = SEGMENTS.find((segment) => segment.key === item.key);
        return (
          <li key={item.key} className="rounded-xl border border-line bg-card px-3 py-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              <span className={`h-2.5 w-2.5 rounded-sm ${tone?.className ?? "bg-steel"}`} />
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
