import * as React from "react";
import { cn } from "@/lib/cn";

export function Empty({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="empty" className={cn("flex min-w-0 flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-line bg-card p-3 text-center sm:p-4", className)} {...props} />;
}
export function EmptyHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="empty-header" className={cn("flex max-w-md flex-col items-center gap-1", className)} {...props} />;
}
export function EmptyTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return <h3 data-slot="empty-title" className={cn("text-[15px] font-semibold text-ink", className)} {...props} />;
}
export function EmptyDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="empty-description" className={cn("line-clamp-3 text-[13px] leading-relaxed text-muted", className)} {...props} />;
}
export function EmptyContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="empty-content" className={cn("grid w-full max-w-sm grid-cols-2 items-stretch gap-2 [&>*]:min-w-0 [&_a]:w-full [&_a]:justify-center [&_button]:w-full [&_button]:justify-center sm:flex sm:w-auto sm:flex-wrap sm:justify-center sm:[&_a]:w-auto sm:[&_a]:min-w-28 sm:[&_a]:max-w-44 sm:[&_button]:w-auto sm:[&_button]:min-w-28 sm:[&_button]:max-w-44", className)} {...props} />;
}
