import * as React from "react";
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { cn } from "@/lib/cn";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** TanStack Table v8 adapter matching the dependency installed in MEKTEK.
 * Search and pagination can remain server-/page-controlled to avoid double pagination.
 * Column definitions may provide custom row actions and formatting. */
export function DataTable<TData>({
  data,
  columns,
  getRowId,
  emptyMessage = "Tidak ada data.",
  className,
}: {
  data: TData[];
  columns: ColumnDef<TData>[];
  getRowId?: (row: TData, index: number) => string;
  emptyMessage?: string;
  className?: string;
}) {
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel(), getRowId });
  return (
    <Table data-slot="data-table" className={cn("w-full table-auto text-left text-xs", className)}>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="bg-soft/70">
            {group.headers.map((header) => (
              <TableHead key={header.id} colSpan={header.colSpan} className="border-b border-line px-3 py-2.5 text-left text-[11px] font-semibold text-ink">
                {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.length ? table.getRowModel().rows.map((row) => (
          <TableRow key={row.id} className="even:bg-soft/30 hover:bg-soft/70">
            {row.getVisibleCells().map((cell) => (
              <TableCell key={cell.id} className="border-b border-line px-3 py-2">
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </TableCell>
            ))}
          </TableRow>
        )) : (
          <TableRow><TableCell colSpan={columns.length} className="py-8 text-center text-muted">{emptyMessage}</TableCell></TableRow>
        )}
      </TableBody>
    </Table>
  );
}
