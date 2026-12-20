import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";

export function Pagination({ className, ...props }: React.ComponentProps<"nav">) {
  return <nav data-slot="pagination" role="navigation" aria-label="Halaman" className={cn("flex min-w-0 flex-wrap items-center justify-end gap-1.5", className)} {...props} />;
}
export function PaginationContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="pagination-content" className={cn("flex min-w-0 flex-wrap items-center gap-1.5", className)} {...props} />;
}
export function PaginationPrevious({ className, children, ...props }: React.ComponentProps<typeof Button>) {
  return <Button data-slot="pagination-previous" variant="secondary" size="sm" className={cn("gap-1", className)} {...props}><ChevronLeft className="h-4 w-4" aria-hidden="true" />{children ?? "Kembali"}</Button>;
}
export function PaginationNext({ className, children, ...props }: React.ComponentProps<typeof Button>) {
  return <Button data-slot="pagination-next" variant="secondary" size="sm" className={cn("gap-1", className)} {...props}>{children ?? "Lanjut"}<ChevronRight className="h-4 w-4" aria-hidden="true" /></Button>;
}
