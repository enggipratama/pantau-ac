import * as React from "react";
import { cn } from "@/lib/cn";

/** Responsive layout primitives. No forced heights: contents determine each card height.
 * 1 column on phones, 2 on tablet, 4 on wide desktop. Span only when it
 * improves information hierarchy; avoid empty phantom grid cells. */
export function BentoGrid({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="bento-grid" className={cn("grid min-w-0 grid-cols-1 items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4", className)} {...props} />;
}

export function BentoItem({ className, ...props }: React.ComponentProps<"section">) {
  return <section data-slot="bento-item" className={cn("h-full min-w-0 overflow-hidden rounded-2xl border border-line bg-card", className)} {...props} />;
}
