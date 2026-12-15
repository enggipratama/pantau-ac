import * as React from "react";
import { cn } from "@/lib/cn";

/** Card: rounded-2xl, flat line border, white fill, padding 12px phone / 16px from sm (DESIGN.md). */
export function Card({ className, ...props }: React.ComponentProps<"section">) {
  return <section data-slot="card" className={cn("flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card p-3 text-ink sm:p-3.5", className)} {...props} />;
}

export function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-header" className={cn("mb-1.5 flex min-w-0 flex-wrap items-start justify-between gap-2", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 data-slot="card-title" className={cn("line-clamp-2 break-words text-[15px] font-semibold leading-snug tracking-tight", className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="card-description" className={cn("mt-0.5 line-clamp-2 text-xs leading-relaxed text-pretty text-muted", className)} {...props} />;
}

export function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-action" className={cn("min-w-0 max-w-full shrink-0", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("min-w-0", className)} {...props} />;
}

/** Card footer: HP grid 2 sama lebar (tunggal penuh); sm+ rata kanan lebar alami min 7rem max 11rem. */
export function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-footer" className={cn("mt-auto grid grid-cols-2 items-stretch gap-2 border-t border-line pt-2.5 [&>*]:min-w-0 [&>*:only-child]:col-span-2 [&_a]:w-full [&_a]:justify-center [&_a]:min-h-8 [&_button]:min-h-8 [&_button]:w-full [&_button]:justify-center sm:flex sm:flex-wrap sm:justify-end sm:[&_a]:w-auto sm:[&_a]:min-w-28 sm:[&_a]:max-w-44 sm:[&_button]:w-auto sm:[&_button]:min-w-28 sm:[&_button]:max-w-44", className)} {...props} />;
}
