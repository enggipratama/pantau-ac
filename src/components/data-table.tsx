import type { ReactNode } from "react";
import { btnSecondary } from "@/lib/button-style";

/**
 * Shared table chrome: a bounded scroll box (so the header row can stick
 * inside it), sticky first column, zebra + hover rows, a row count, and
 * "Tampilkan lagi" for long lists. Classes live in `@/lib/table-style`.
 */
export function TableFrame({
  label,
  total,
  shown,
  noun,
  onMore,
  step,
  children,
  maxHeight = "max-h-[min(70dvh,44rem)]",
}: {
  label: string;
  total: number;
  shown: number;
  noun: string;
  onMore?: () => void;
  step?: number;
  children: ReactNode;
  maxHeight?: string;
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-line bg-card">
      <div className={`${maxHeight} overflow-auto overscroll-x-contain`} role="region" aria-label={label} tabIndex={0}>
        {children}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2">
        <p className="text-xs text-muted" aria-live="polite">
          {shown < total
            ? `${shown.toLocaleString("id-ID")} dari ${total.toLocaleString("id-ID")} ${noun}`
            : `${total.toLocaleString("id-ID")} ${noun}`}
        </p>
        {onMore && shown < total ? (
          <button type="button" className={btnSecondary} onClick={onMore}>
            Tampilkan {Math.min(step ?? total - shown, total - shown).toLocaleString("id-ID")} lagi
          </button>
        ) : null}
      </div>
    </div>
  );
}
