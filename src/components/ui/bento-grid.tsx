import * as React from "react";
import { cn } from "@/lib/cn";

type BentoLayout = "metrics" | "status" | "split" | "collection" | "workspace";

/** Bento groups share a compact gap and responsive columns; variable-content cards
 * follow their own height. Only comparable metrics align within a row. */
export function BentoGrid({ layout = "metrics", className, ...props }: React.ComponentProps<"div"> & { layout?: BentoLayout }) {
  return <div data-slot="bento-grid" data-layout={layout} className={cn("grid min-w-0 gap-2", className)} {...props} />;
}

export function BentoItem({ className, ...props }: React.ComponentProps<"section">) {
  return <section data-slot="bento-item" className={cn("flex min-w-0 flex-col rounded-2xl border border-line bg-card", className)} {...props} />;
}
