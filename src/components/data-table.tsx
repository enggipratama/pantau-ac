import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/**
 * Shared table/list chrome: rows expand with the page by default (no nested vertical
 * scrollbar), with pagination through "Tampilkan lagi". Legacy wide tables can
 * still scroll horizontally if necessary.
 */
export function TableFrame({
  label,
  total,
  shown,
  noun,
  onMore,
  step,
  children,
  maxHeight = "",
  loading = false,
}: {
  label: string;
  total: number;
  shown: number;
  noun: string;
  onMore?: () => void;
  step?: number;
  children: ReactNode;
  maxHeight?: string;
  /** While loading the footer says so instead of a false "0 <noun>". */
  loading?: boolean;
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
      {/* `relative isolate`: the sticky header/first-column z-indexes stay inside this box, so they never paint
          over the page's sticky toolbar when the table scrolls under it (iOS Safari showed one header cell on top). */}
      <div className={`relative isolate ${maxHeight} overflow-auto overscroll-x-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-steel`} role="region" aria-label={label} tabIndex={0}>
        {children}
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-card px-2.5 py-1.5 sm:px-3">
        <p className="min-w-0 text-xs tabular-nums text-muted" aria-live="polite" aria-busy={loading || undefined}>
          {loading
            ? `Memuat ${noun}…`
            : shown < total
              ? `${shown.toLocaleString("id-ID")} dari ${total.toLocaleString("id-ID")} ${noun}`
              : `${total.toLocaleString("id-ID")} ${noun}`}
        </p>
        {!loading && onMore && shown < total ? (
          <Button type="button" variant="secondary" onClick={onMore} size="sm" className="w-auto min-w-[6rem] justify-center">
            Lagi {Math.min(step ?? total - shown, total - shown).toLocaleString("id-ID")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
