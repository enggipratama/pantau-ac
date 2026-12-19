import * as React from "react";
import { cn } from "@/lib/cn";

export function Table({ className, ...props }: React.ComponentProps<"table">) {
  return <table data-slot="table" className={cn("w-full min-w-0 caption-bottom text-sm leading-snug tabular-nums [&_[data-slot=badge]]:max-w-full [&_td:last-child]:w-px [&_td:last-child]:whitespace-nowrap [&_th:last-child]:w-px [&_td:last-child_a]:w-full [&_td:last-child_button]:w-full lg:[&_td:last-child_a]:w-28 lg:[&_td:last-child_button]:w-28 [&_td:last-child_button]:justify-center", className)} {...props} />;
}
export function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={cn("[&_tr]:border-b [&_tr]:border-line [&_tr]:bg-soft [&_tr]:hover:bg-soft [&_th]:sticky [&_th]:top-0 [&_th]:z-30 [&_th]:bg-soft", className)} {...props} />;
}
export function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}
export function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return <tfoot data-slot="table-footer" className={cn("border-t border-line bg-soft font-medium [&_tr]:hover:bg-soft", className)} {...props} />;
}
export function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return <tr data-slot="table-row" className={cn("border-b border-line transition-colors even:bg-soft/40 hover:bg-soft/70", className)} {...props} />;
}
export function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return <th data-slot="table-head" className={cn("h-[36px] max-w-56 whitespace-nowrap px-2.5 text-left align-middle text-xs font-semibold leading-tight text-ink", className)} {...props} />;
}
export function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return <td data-slot="table-cell" className={cn("h-[44px] max-w-72 px-2.5 py-1.5 align-middle lg:h-[40px]", className)} {...props} />;
}
export function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return <caption data-slot="table-caption" className={cn("mt-2 break-words text-left text-xs text-muted", className)} {...props} />;
}
