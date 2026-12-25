import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { kpiCardClass } from "@/lib/kpi-card-style";

/** Icon tile tones: only design tokens (DESIGN.md, Palet). */
export type KpiTone = "steel" | "ok" | "prepare" | "danger" | "neutral" | "hm" | "urgent";
const TONE: Record<KpiTone, string> = {
  steel: "bg-steel/10 text-steel",
  ok: "bg-ok-bg text-ok",
  prepare: "bg-amber-bg text-amber",
  danger: "bg-danger-bg text-danger",
  neutral: "bg-soft text-steel",
  hm: "bg-hm-bg text-hm-ink",
  urgent: "bg-s-urgent/10 text-s-urgent",
};

export type KpiContentProps = {
  label: React.ReactNode;
  value: React.ReactNode;
  unit?: React.ReactNode;
  hint?: React.ReactNode;
  icon: LucideIcon;
  tone?: KpiTone;
  /** Smaller value for long text values such as "16 Okt 2026" or "46,9 HM/hari". */
  compact?: boolean;
  /** Horizontal layout for a full-width (odd, spanned) KPI on phones. */
  wide?: boolean;
};

/** Layout padat (audit 16 Des): icon tile + label on top, value directly
 *  under it with unit and hint right beside the number (never stranded at
 *  the far right with an empty middle). Wide: label group left, value+hint
 *  group right, hint under the number. */
export function KpiCardContent({ label, value, unit, hint, icon: Icon, tone = "steel", compact = false, wide = false }: KpiContentProps) {
  const longNumber = (typeof value==="string"||typeof value==="number") && /^[+−-]?[\d.,]+$/.test(String(value)) && String(value).length >= 9;
  const hasValue = value != null && value !== "-" && value !== "—" && value !== "…";
  if (wide) {
    return (
      <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg", TONE[tone])}>
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span data-slot="kpi-label" title={typeof label==="string"?label:undefined} className="min-w-0 break-words text-xs font-semibold leading-tight text-muted">{label}</span>
        </span>
        <span className="min-w-0 shrink text-right">
          <span className="flex items-baseline justify-end gap-x-1.5">
            <strong data-slot="kpi-value" data-long-number={longNumber||undefined} title={typeof value==="string"||typeof value==="number"?String(value):undefined} className={cn("break-words font-bold leading-tight tabular-nums text-ink", compact ? "text-base sm:text-lg" : "text-lg sm:text-xl")}>{value}</strong>
            {unit != null && hasValue ? <span data-slot="kpi-unit" className="break-words text-xs font-medium leading-tight text-muted">{unit}</span> : null}
          </span>
          {hint != null ? <span data-slot="kpi-hint" title={typeof hint==="string"?hint:undefined} className="mt-0.5 block break-words text-[11px] leading-tight text-muted sm:text-xs">{hint}</span> : null}
        </span>
      </span>
    );
  }
  return (
    <span className="flex min-w-0 flex-1 flex-col justify-center">
      <span className="flex min-w-0 items-center gap-1.5">
        <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg", TONE[tone])}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span data-slot="kpi-label" title={typeof label==="string"?label:undefined} className="min-w-0 break-words text-xs font-semibold leading-tight text-muted">{label}</span>
      </span>
      <span className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <strong data-slot="kpi-value" data-long-number={longNumber||undefined} title={typeof value==="string"||typeof value==="number"?String(value):undefined} className={cn("font-bold leading-none tabular-nums text-ink", compact ? "break-words text-base leading-tight sm:text-lg" : "break-words text-lg leading-tight sm:text-xl")}>{value}</strong>
        {unit != null && hasValue ? <span data-slot="kpi-unit" className="whitespace-nowrap text-xs font-medium leading-tight text-muted">{unit}</span> : null}
        {hint != null ? <span data-slot="kpi-hint" title={typeof hint==="string"?hint:undefined} className="min-w-0 break-words text-[11px] leading-tight text-muted sm:text-xs">{hint}</span> : null}
      </span>
    </span>
  );
}

/** Static KPI card, or a filter toggle when `onClick` is given (aria-pressed). */
export function KpiCard({ pressed, onClick, className, ...content }: KpiContentProps & { pressed?: boolean; onClick?: () => void; className?: string }) {
  if (onClick) {
    return (
      <button type="button" aria-pressed={pressed ?? false} onClick={onClick} className={kpiCardClass({ interactive: true, pressed, className: cn("min-h-0 w-full self-stretch sm:min-h-0", className) })}>
        <KpiCardContent {...content} />
      </button>
    );
  }
  return (
    <div className={kpiCardClass({ className: cn("min-h-0 w-full self-stretch sm:min-h-0", className) })}>
      <KpiCardContent {...content} />
    </div>
  );
}
