import * as React from "react";
import { cn } from "@/lib/cn";

/** Grid indikator: 2 kolom HP, 4 kolom lg. Kartu ganjil terakhir span penuh di <md (isi horizontal via KPI wide), kembali 1 sel mulai md. */
export function BentoGrid({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="bento-grid" className={cn("grid min-w-0 grid-cols-2 items-stretch gap-2.5 sm:gap-3 lg:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:col-span-2", className)} {...props} />;
}

export function BentoItem({ className, ...props }: React.ComponentProps<"section">) {
  return <section data-slot="bento-item" className={cn("h-full min-w-0 overflow-hidden rounded-2xl border border-line bg-card", className)} {...props} />;
}
