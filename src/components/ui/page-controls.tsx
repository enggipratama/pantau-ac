import * as React from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pagination, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { Label } from "@/components/ui/label";

/** Shared pagination controls for lists and tables. Keeps search/filter state in the caller. */
export function PageControls({
  page, pageCount, perPage, onPage, onPerPage,
  sizes = [10, 20, 50], noun = "Baris", showPageCount = true, compact = false,
}: {
  page: number;
  pageCount: number;
  perPage: number;
  onPage: (next: number) => void;
  onPerPage: (size: number) => void;
  sizes?: number[];
  noun?: string;
  showPageCount?: boolean;
  compact?: boolean;
}) {
  const id = React.useId();
  const options = [...new Set([...sizes, perPage])].sort((a, b) => a - b);
  return (
    <div data-slot="page-controls" data-compact={compact? "true":undefined} className="flex w-full min-w-0 shrink-0 flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-start">
      <div className="flex shrink-0 items-center gap-1.5">
        <Label htmlFor={id} className={compact?"sr-only":"whitespace-nowrap text-[13px] font-normal text-muted"}>{noun}</Label>
        <Select value={String(perPage)} onValueChange={(value) => onPerPage(Number(value))}>
          <SelectTrigger id={id} aria-label={`${noun} per halaman`} className="h-9 min-h-9 w-20 min-w-20 shrink-0 rounded-lg px-2.5 py-1 text-[13px] tabular-nums md:h-8 md:min-h-8 [&>span]:overflow-visible [&>span]:text-clip">
            <SelectValue>{compact ? `${perPage}/hlm` : undefined}</SelectValue>
          </SelectTrigger>
          <SelectContent align="end">
            {options.map((size) => <SelectItem key={size} value={String(size)}>{compact ? `${size} per halaman` : size}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <Pagination aria-label="Halaman data" className="ml-auto w-auto gap-1 sm:ml-0">
        <PaginationPrevious disabled={page <= 1} onClick={() => onPage(Math.max(1, page - 1))} className="!h-[2.25rem] !min-h-[2.25rem] !w-[2.25rem] !p-0 disabled:opacity-40 md:!h-[2rem] md:!min-h-[2rem] md:!w-[2rem]"><span className="sr-only">Sebelumnya</span></PaginationPrevious>
        {showPageCount ? <span className="min-w-10 text-center text-[13px] font-medium tabular-nums text-ink" aria-live="polite">{page} / {pageCount}</span> : null}
        <PaginationNext disabled={page >= pageCount} onClick={() => onPage(Math.min(pageCount, page + 1))} className="!h-[2.25rem] !min-h-[2.25rem] !w-[2.25rem] !p-0 disabled:opacity-40 md:!h-[2rem] md:!min-h-[2rem] md:!w-[2rem]"><span className="sr-only">Berikutnya</span></PaginationNext>
      </Pagination>
    </div>
  );
}
