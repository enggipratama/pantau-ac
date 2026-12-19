import * as React from "react";
import { cn } from "@/lib/cn";

export function Empty({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="empty" className={cn("flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line bg-card px-3 py-3 text-center", className)} {...props} />;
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
  return <div data-slot="empty-content" className={cn("flex w-auto max-w-full flex-wrap items-stretch justify-center gap-2 [&>*]:min-w-0 [&>*]:shrink-0 [&_a]:w-auto [&_a]:justify-center [&_button]:min-h-[44px] [&_button]:w-auto [&_button]:justify-center md:[&_button]:min-h-[36px]", className)} {...props} />;
}
