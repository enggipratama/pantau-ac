import * as React from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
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
  /** Card bisa diklik (filter): tampilkan chevron kanan. */
  chevron?: boolean;
};

/** Pola card statistik pendek (desain gabungan P1.2): ikon kiri, label di
 *  atas angka, angka + satuan, satu keterangan pendek rata kiri di bawah
 *  angka. Target tinggi 84-96px; teks utuh tanpa line-clamp/truncate.
 *  Wide (span penuh di HP) memakai susunan yang sama, hanya lebih lebar. */
export function KpiCardContent({ label, value, unit, hint, icon: Icon, tone = "steel", compact = false, chevron = false }: KpiContentProps) {
  return (
    <span className="flex min-w-0 flex-1 items-start gap-2.5">
      <span className={cn("flex h-7 w-7 shrink-0 sm:h-[32px] sm:w-[32px] items-center justify-center rounded-xl", TONE[tone])}>
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center text-left">
        <span className="min-w-0 break-words text-xs font-semibold leading-tight text-muted">{label}</span>
        <span className="mt-0.5 flex min-w-0 flex-nowrap items-baseline gap-x-1.5">
          <strong className={cn("font-bold tabular-nums text-ink", compact ? "break-words text-base leading-tight sm:text-lg" : "whitespace-nowrap text-[22px] leading-none sm:text-[24px]")}>{value}</strong>
          {unit != null && value !== "-" ? <span className="whitespace-nowrap text-[11px] font-medium leading-tight text-muted">{unit}</span> : null}
        </span>
        {hint != null ? <span className="mt-1 block break-words text-left text-[11px] leading-snug text-muted">{hint}</span> : null}
      </span>
      {chevron ? <ChevronRight className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden="true" /> : null}
    </span>
  );
}

/** Static KPI card, or a filter toggle when `onClick` is given (aria-pressed). */
export function KpiCard({ pressed, onClick, className, ...content }: KpiContentProps & { pressed?: boolean; onClick?: () => void; className?: string }) {
  if (onClick) {
    return (
      <button type="button" data-slot="kpi-card" aria-pressed={pressed ?? false} onClick={onClick} className={kpiCardClass({ interactive: true, pressed, className: cn("h-full min-h-[68px] px-2.5 py-2", pressed && "ring-2 ring-steel/50", className) })}>
        <KpiCardContent {...content} chevron />
      </button>
    );
  }
  return (
    <div data-slot="kpi-card" className={kpiCardClass({ className: cn("h-full min-h-[68px] px-2.5 py-2", className) })}>
      <KpiCardContent {...content} />
    </div>
  );
}
