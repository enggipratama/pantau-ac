import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";

export function Pagination({ className, ...props }: React.ComponentProps<"nav">) {
  return <nav data-slot="pagination" role="navigation" aria-label="Halaman" className={cn("flex min-w-0 items-center justify-end gap-2", className)} {...props} />;
}
export function PaginationContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="pagination-content" className={cn("flex min-w-0 items-center gap-2", className)} {...props} />;
}
export function PaginationPrevious({ className, children, ...props }: React.ComponentProps<typeof Button>) {
  return <Button data-slot="pagination-previous" variant="secondary" size="sm" className={cn("min-h-9 gap-1 px-3 text-sm", className)} {...props}><ChevronLeft className="h-4 w-4" aria-hidden="true" />{children ?? "Sebelumnya"}</Button>;
}
export function PaginationNext({ className, children, ...props }: React.ComponentProps<typeof Button>) {
  return <Button data-slot="pagination-next" variant="secondary" size="sm" className={cn("min-h-9 gap-1 px-3 text-sm", className)} {...props}>{children ?? "Berikutnya"}<ChevronRight className="h-4 w-4" aria-hidden="true" /></Button>;
}
