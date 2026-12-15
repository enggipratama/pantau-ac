import * as React from "react";
import { cn } from "@/lib/cn";

/** Card: rounded-2xl, flat line border, white fill, padding 12px phone / 16px from sm (DESIGN.md). */
export function Card({ className, ...props }: React.ComponentProps<"section">) {
  return <section data-slot="card" className={cn("min-w-0 rounded-2xl border border-line bg-card p-3 text-ink sm:p-4", className)} {...props} />;
}

export function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-header" className={cn("mb-2.5 flex min-w-0 flex-wrap items-start justify-between gap-2", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 data-slot="card-title" className={cn("break-words text-[15px] font-semibold leading-snug tracking-tight sm:text-base", className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="card-description" className={cn("mt-1 text-xs text-pretty text-muted", className)} {...props} />;
}

export function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-action" className={cn("shrink-0", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("min-w-0", className)} {...props} />;
}
