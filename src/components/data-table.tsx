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
    <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
      {/* `relative isolate`: the sticky header/first-column z-indexes stay inside this box, so they never paint
          over the page's sticky toolbar when the table scrolls under it (iOS Safari showed one header cell on top). */}
      <div className={`relative isolate ${maxHeight} overflow-auto overscroll-x-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-steel`} role="region" aria-label={label} tabIndex={0}>
        {children}
      </div>
      <div className="flex min-w-0 flex-col items-stretch gap-2 border-t border-line px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4">
        <p className="text-xs tabular-nums text-muted" aria-live="polite">
          {shown < total
            ? `${shown.toLocaleString("id-ID")} dari ${total.toLocaleString("id-ID")} ${noun}`
            : `${total.toLocaleString("id-ID")} ${noun}`}
        </p>
        {onMore && shown < total ? (
          <Button type="button" variant="secondary" onClick={onMore} className="min-w-0 w-full justify-center sm:w-auto">
            Tampilkan {Math.min(step ?? total - shown, total - shown).toLocaleString("id-ID")} lagi
          </Button>
        ) : null}
      </div>
    </div>
  );
}
