import * as React from "react";
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { cn } from "@/lib/cn";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** TanStack Table v8 adapter matching the dependency installed in MEKTEK.
 * Search and pagination can remain server-/page-controlled to avoid double pagination.
 * Column definitions may provide custom row actions and formatting.
 * Optional column `meta: { align: "right" | "center" }` right/centre-aligns a column
 * (numeric columns: right + tabular figures); default stays left. */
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
    <Table data-slot="data-table" className={cn("w-full table-auto text-left", className)}>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="bg-soft hover:bg-soft">
            {group.headers.map((header) => {
              const align = (header.column.columnDef.meta as { align?: "left" | "center" | "right" } | undefined)?.align;
              return (
              <TableHead key={header.id} colSpan={header.colSpan} className={cn("border-b border-line", align === "right" && "text-right", align === "center" && "text-center")}>
                {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
              );
            })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.length ? table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getVisibleCells().map((cell) => {
              const align = (cell.column.columnDef.meta as { align?: "left" | "center" | "right" } | undefined)?.align;
              return (
              <TableCell key={cell.id} className={cn("border-b border-line", align === "right" && "text-right tabular-nums", align === "center" && "text-center")}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </TableCell>
              );
            })}
          </TableRow>
        )) : (
          <TableRow className="hover:bg-transparent"><TableCell colSpan={columns.length} className="px-3 py-8 text-center text-sm text-muted">{emptyMessage}</TableCell></TableRow>
        )}
      </TableBody>
    </Table>
  );
}
