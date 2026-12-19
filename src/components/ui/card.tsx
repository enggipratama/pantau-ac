import * as React from "react";
import { cn } from "@/lib/cn";

/** Card: rounded-2xl, flat line border, white fill, padding 12px phone / 16px from sm (DESIGN.md). */
export function Card({ className, ...props }: React.ComponentProps<"section">) {
  return <section data-slot="card" className={cn("flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card px-3 py-2.5 text-ink sm:px-3.5 sm:py-3", className)} {...props} />;
}

export function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-header" className={cn("mb-1 flex min-w-0 flex-wrap items-start justify-between gap-2", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 data-slot="card-title" className={cn("break-words text-base font-semibold leading-snug tracking-tight", className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="card-description" className={cn("mt-0.5 break-words text-left text-xs leading-relaxed text-pretty text-muted", className)} {...props} />;
}

export function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-action" className={cn("min-w-0 max-w-full shrink-0", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("min-w-0", className)} {...props} />;
}

/** Card footer (simetri 16 Des 2026): HP/tablet tombol sama besar mengisi card,
 *  tunggal penuh; lg tombol maks 8rem grup rata kanan, tunggal di tengah. */
export function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-footer" className={cn("mt-auto grid grid-cols-2 items-stretch gap-2 border-t border-line pt-2 [&>*]:min-w-0 [&>*:only-child]:col-span-2 lg:flex lg:justify-end lg:[&_button]:w-32 lg:[&_button]:max-w-32 lg:[&_a]:w-32 lg:[&_a]:max-w-32 lg:[&>*]:flex-none [&_a]:min-h-[44px] [&_a]:w-full [&_a]:justify-center [&_button]:min-h-[44px] [&_button]:w-full [&_button]:justify-center lg:[&_a]:min-h-[40px] lg:[&_button]:min-h-[40px]", className)} {...props} />;
}
