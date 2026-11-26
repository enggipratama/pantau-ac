import * as React from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pagination, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { Label } from "@/components/ui/label";

/** Shared pagination controls for lists and tables. Keeps search/filter state in the caller. */
export function PageControls({
  page, pageCount, perPage, onPage, onPerPage,
  sizes = [8, 10, 20, 50], noun = "Baris", showPageCount = true,
}: {
  page: number;
  pageCount: number;
  perPage: number;
  onPage: (next: number) => void;
  onPerPage: (size: number) => void;
  sizes?: number[];
  noun?: string;
  showPageCount?: boolean;
}) {
  const id = React.useId();
  return (
    <div data-slot="page-controls" className="flex min-w-0 flex-wrap items-center gap-2">
      <div className="flex items-center gap-2">
        <Label htmlFor={id} className="whitespace-nowrap text-xs font-normal text-muted">{noun}</Label>
        <Select value={String(perPage)} onValueChange={(value) => onPerPage(Number(value))}>
          <SelectTrigger id={id} aria-label={`${noun} per halaman`} className="!h-11 !min-h-11 !w-[4.5rem] !min-w-0 !rounded-lg !px-2 !py-1 !text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {sizes.map((size) => <SelectItem key={size} value={String(size)}>{size}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <Pagination aria-label="Halaman data" className="w-auto gap-1">
        <PaginationPrevious disabled={page <= 1} onClick={() => onPage(Math.max(1, page - 1))} className="!h-11 !min-h-11 !w-11 !p-0 disabled:opacity-40"><span className="sr-only">Sebelumnya</span></PaginationPrevious>
        {showPageCount ? <span className="min-w-12 text-center text-xs font-medium tabular-nums text-ink" aria-live="polite">{page} / {pageCount}</span> : null}
        <PaginationNext disabled={page >= pageCount} onClick={() => onPage(Math.min(pageCount, page + 1))} className="!h-11 !min-h-11 !w-11 !p-0 disabled:opacity-40"><span className="sr-only">Berikutnya</span></PaginationNext>
      </Pagination>
    </div>
  );
}
