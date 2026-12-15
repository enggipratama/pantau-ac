import * as React from "react";
import { cn } from "@/lib/cn";

/** Responsive layout primitives. No forced heights: contents determine each card height.
 * 2 columns on phones (odd last card stays half width, never full), 4 on wide desktop. Span only when it
 * improves information hierarchy; avoid empty phantom grid cells. */
export function BentoGrid({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="bento-grid" className={cn("grid min-w-0 grid-cols-2 items-stretch gap-2.5 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-4", className)} {...props} />;
}

export function BentoItem({ className, ...props }: React.ComponentProps<"section">) {
  return <section data-slot="bento-item" className={cn("h-full min-w-0 overflow-hidden rounded-2xl border border-line bg-card", className)} {...props} />;
}
