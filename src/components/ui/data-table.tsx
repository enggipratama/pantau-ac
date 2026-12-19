import * as React from "react";
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { cn } from "@/lib/cn";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** TanStack Table v8 adapter matching the dependency installed in MEKTEK.
 * Search and pagination can remain server-/page-controlled to avoid double pagination.
 * Column definitions may provide custom row actions and formatting.
 * Optional column `meta: { align: "right" | "center" }` right/centre-aligns a column
 * (numeric columns: right + tabular figures); default stays left.
 * Optional `meta: { sticky: "right" }` pins the action column to the right edge
 * with a card background while the table scrolls horizontally. */
export function DataTable<TData>({
  data,
  columns,
  getRowId,
  emptyMessage = "Tidak ada data.",
  footer,
  className,
}: {
  data: TData[];
  columns: ColumnDef<TData>[];
  getRowId?: (row: TData, index: number) => string;
  emptyMessage?: string;
  /** Bar bawah tabel (mis. PaginationBar): selalu dalam aliran dokumen di
   *  bawah baris terakhir dengan ruangnya sendiri, tidak melayang/menimpa. */
  footer?: React.ReactNode;
  className?: string;
}) {
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel(), getRowId });
  return (
    <div className="min-w-0">
    <Table data-slot="data-table" className={cn("w-full table-auto text-left", className)}>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="bg-soft hover:bg-soft">
            {group.headers.map((header) => {
              const meta = header.column.columnDef.meta as { align?: "left" | "center" | "right"; sticky?: "right" } | undefined;
              const align = meta?.align;
              return (
              <TableHead key={header.id} colSpan={header.colSpan} className={cn("border-b border-line", align === "right" && "text-right", align === "center" && "text-center", meta?.sticky === "right" && "sticky right-0 z-40 shadow-[-12px_0_12px_-12px_rgb(0_0_0/0.25)] border-l border-line bg-soft")}>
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
              const meta = cell.column.columnDef.meta as { align?: "left" | "center" | "right"; sticky?: "right" } | undefined;
              const align = meta?.align;
              return (
              <TableCell key={cell.id} className={cn("border-b border-line", align === "right" && "text-right tabular-nums", align === "center" && "text-center", meta?.sticky === "right" && "sticky right-0 z-10 shadow-[-12px_0_12px_-12px_rgb(0_0_0/0.25)] max-w-none border-l border-line bg-card")}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </TableCell>
              );
            })}
          </TableRow>
        )) : (
          <TableRow className="hover:bg-transparent"><TableCell colSpan={columns.length} className="px-3 py-6 text-center text-[13px] text-muted">{emptyMessage}</TableCell></TableRow>
        )}
      </TableBody>
    </Table>
    {footer}
    </div>
  );
}
