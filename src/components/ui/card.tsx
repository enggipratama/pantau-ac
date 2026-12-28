import * as React from "react";
import { cn } from "@/lib/cn";

/** Content cards have intrinsic height. Only viewport-bound workspaces opt into filling available height. */
export function Card({ className, ...props }: React.ComponentProps<"section">) {
  return <section data-slot="card" className={cn("flex h-auto min-w-0 max-w-full flex-col rounded-2xl border border-line bg-card p-2.5 text-ink sm:p-3", className)} {...props} />;
}

export function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-header" className={cn("mb-1.5 flex min-w-0 flex-wrap items-center justify-between gap-2", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 data-slot="card-title" className={cn("min-w-0 max-w-full line-clamp-2 break-words text-[15px] font-semibold leading-snug tracking-[-0.01em] text-balance", className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="card-description" title={typeof props.children==="string"?props.children:undefined} className={cn("mt-0.5 break-words text-xs leading-relaxed text-pretty text-muted", className)} {...props} />;
}

export function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-action" className={cn("min-w-0 max-w-full shrink-0", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("flex min-w-0 flex-col", className)} {...props} />;
}

/** Card footer: tombol compact selebar label, grup rata kanan, tinggi sama. */
export function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-footer" className={cn("mt-1.5 flex flex-wrap items-center justify-start gap-1.5 border-t border-line pt-1.5 [&>*]:min-w-0 [&>*]:shrink-0 [&_a]:min-h-9 [&_a]:w-auto [&_a]:justify-center [&_button]:min-h-9 [&_button]:w-auto [&_button]:justify-center md:[&_a]:min-h-8 md:[&_button]:min-h-8", className)} {...props} />;
}
