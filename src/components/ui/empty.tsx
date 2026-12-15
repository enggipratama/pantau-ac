import * as React from "react";
import { cn } from "@/lib/cn";

export function Empty({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="empty" className={cn("flex min-w-0 flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-line bg-card px-3 py-6 text-center sm:px-4 sm:py-8", className)} {...props} />;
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
  return <div data-slot="empty-content" className={cn("grid w-full max-w-sm grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] items-stretch gap-2 [&>*]:min-w-0 [&_a]:w-full [&_a]:justify-center [&_button]:w-full [&_button]:justify-center sm:flex sm:w-auto sm:flex-wrap sm:justify-center sm:[&_a]:w-auto sm:[&_button]:w-auto", className)} {...props} />;
}
