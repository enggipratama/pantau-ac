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
    "flex h-full min-h-[4.75rem] min-w-0 items-center gap-2.5 overflow-hidden rounded-xl border bg-card p-2.5 text-left shadow-sm transition-colors sm:min-h-[5.5rem] sm:gap-3 sm:rounded-2xl sm:p-3.5",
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
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9", TONE[tone])}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-semibold leading-tight text-muted sm:text-xs" title={typeof label === "string" ? label : undefined}>{label}</span>
        <span className="mt-1 flex min-w-0 items-baseline gap-x-1">
          <strong className={cn("font-bold leading-none tabular-nums text-ink", compact ? "min-w-0 truncate text-base sm:text-lg" : "text-lg sm:text-xl")}>{value}</strong>
          {unit != null && value !== "-" ? <span className="min-w-0 truncate text-[11px] font-medium leading-tight text-muted sm:text-xs">{unit}</span> : null}
        </span>
        {hint != null ? <span className="mt-1 block truncate text-[11px] leading-tight text-muted sm:text-xs" title={typeof hint === "string" ? hint : undefined}>{hint}</span> : null}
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
