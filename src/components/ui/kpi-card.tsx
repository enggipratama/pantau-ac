import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/** Icon tile tones: only design tokens (DESIGN.md, Palet). */
export type KpiTone = "steel" | "ok" | "prepare" | "danger" | "neutral";
const TONE: Record<KpiTone, string> = {
  steel: "bg-steel/10 text-steel",
  ok: "bg-ok-bg text-ok",
  prepare: "bg-amber-bg text-amber",
  danger: "bg-danger-bg text-danger",
  neutral: "bg-soft text-steel",
};

/** Shell shared by every KPI card (div, button, or link). One height, padding, radius and pressed state. */
export function kpiCardClass({ interactive = false, pressed = false, className }: { interactive?: boolean; pressed?: boolean; className?: string } = {}) {
  return cn(
    "flex min-h-[6.5rem] min-w-0 items-center gap-3 overflow-hidden rounded-2xl border bg-card p-3 text-left shadow-sm transition-colors sm:min-h-[7.25rem] sm:p-4",
    pressed ? "border-steel ring-1 ring-steel/40" : "border-line",
    interactive && !pressed ? "hover:border-steel/50" : "",
    interactive ? "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" : "",
    className,
  );
}

export type KpiContentProps = {
  label: React.ReactNode;
  value: React.ReactNode;
  unit?: React.ReactNode;
  hint?: React.ReactNode;
  icon: LucideIcon;
  tone?: KpiTone;
  /** Smaller value for long text values such as "16 Okt 2026" or "46,9 HM/hari". */
  compact?: boolean;
};

/** Icon tile + label + value (+unit) + hint. */
export function KpiCardContent({ label, value, unit, hint, icon: Icon, tone = "steel", compact = false }: KpiContentProps) {
  return (
    <>
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", TONE[tone])}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold leading-tight text-muted">{label}</span>
        <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <strong className={cn("font-bold leading-none tabular-nums text-ink", compact ? "break-words text-lg sm:text-xl" : "text-xl sm:text-2xl")}>{value}</strong>
          {unit != null && value !== "-" ? <span className="text-xs font-medium leading-tight text-muted">{unit}</span> : null}
        </span>
        {hint != null ? <span className="mt-1 block truncate text-xs leading-tight text-muted" title={typeof hint === "string" ? hint : undefined}>{hint}</span> : null}
      </span>
    </>
  );
}

/** Static KPI card, or a filter toggle when `onClick` is given (aria-pressed). */
export function KpiCard({ pressed, onClick, className, ...content }: KpiContentProps & { pressed?: boolean; onClick?: () => void; className?: string }) {
  if (onClick) {
    return (
      <button type="button" aria-pressed={pressed ?? false} onClick={onClick} className={kpiCardClass({ interactive: true, pressed, className })}>
        <KpiCardContent {...content} />
      </button>
    );
  }
  return (
    <div className={kpiCardClass({ className })}>
      <KpiCardContent {...content} />
    </div>
  );
}
