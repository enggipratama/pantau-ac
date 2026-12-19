import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { kpiCardClass } from "@/lib/kpi-card-style";

/** Icon tile tones: only design tokens (DESIGN.md, Palet). */
export type KpiTone = "steel" | "ok" | "prepare" | "danger" | "neutral";
const TONE: Record<KpiTone, string> = {
  steel: "bg-steel/10 text-steel",
  ok: "bg-ok-bg text-ok",
  prepare: "bg-amber-bg text-amber",
  danger: "bg-danger-bg text-danger",
  neutral: "bg-soft text-steel",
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

/** Layout mengisi card (audit 19 Des): icon tile besar di kiri, label di atas
 *  angka besar, hint mengisi sisi kanan bawah card (rata kanan) supaya tidak
 *  ada separuh card kosong. Teks utuh: tanpa line-clamp/truncate.
 *  Wide: grup label kiri, grup angka+hint kanan. */
export function KpiCardContent({ label, value, unit, hint, icon: Icon, tone = "steel", compact = false, wide = false }: KpiContentProps) {
  if (wide) {
    return (
      <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg", TONE[tone])}>
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="min-w-0 break-words text-xs font-semibold leading-tight text-muted">{label}</span>
        </span>
        <span className="min-w-0 shrink text-right">
          <span className="flex items-baseline justify-end gap-x-1.5">
            <strong className={cn("break-words font-bold leading-tight tabular-nums text-ink", compact ? "text-base sm:text-lg" : "text-xl sm:text-[22px]")}>{value}</strong>
            {unit != null && value !== "-" ? <span className="break-words text-xs font-medium leading-tight text-muted">{unit}</span> : null}
          </span>
          {hint != null ? <span className="mt-0.5 block break-words text-[11px] leading-tight text-muted sm:text-xs">{hint}</span> : null}
        </span>
      </span>
    );
  }
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-stretch gap-x-2.5 gap-y-1">
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center self-center rounded-xl", TONE[tone])}>
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <span className="flex min-w-28 flex-1 flex-col justify-center">
        <span className="min-w-0 break-words text-xs font-semibold leading-tight text-muted">{label}</span>
        <span className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <strong className={cn("font-bold tabular-nums text-ink", compact ? "break-words text-base leading-tight sm:text-lg" : "whitespace-nowrap text-[22px] leading-tight sm:text-2xl")}>{value}</strong>
          {unit != null && value !== "-" ? <span className="break-words text-xs font-medium leading-tight text-muted">{unit}</span> : null}
        </span>
      </span>
      {hint != null ? (
        <span className="ml-auto flex min-w-0 max-w-[45%] shrink items-end justify-end pb-0.5 text-right">
          <span className="break-words text-[11px] leading-tight text-muted sm:text-xs">{hint}</span>
        </span>
      ) : null}
    </span>
  );
}

/** Static KPI card, or a filter toggle when `onClick` is given (aria-pressed). */
export function KpiCard({ pressed, onClick, className, ...content }: KpiContentProps & { pressed?: boolean; onClick?: () => void; className?: string }) {
  if (onClick) {
    return (
      <button type="button" aria-pressed={pressed ?? false} onClick={onClick} className={kpiCardClass({ interactive: true, pressed, className: cn("min-h-0 px-2.5 py-2 sm:min-h-0 sm:px-3", className) })}>
        <KpiCardContent {...content} />
      </button>
    );
  }
  return (
    <div className={kpiCardClass({ className: cn("min-h-0 px-2.5 py-2 sm:min-h-0 sm:px-3", className) })}>
      <KpiCardContent {...content} />
    </div>
  );
}
