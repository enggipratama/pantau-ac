import * as React from "react";
import { cn } from "@/lib/cn";

/** Skeleton netral (P3.18): baris abu lembut, bukan gelembung chat palsu. */
export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" aria-hidden="true" className={cn("animate-pulse rounded-lg bg-line/70 motion-reduce:animate-none", className)} {...props} />;
}

/** Daftar skeleton baris netral untuk daftar/chat yang sedang memuat. */
export function SkeletonRows({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div data-slot="skeleton-rows" role="status" aria-label="Memuat" className={cn("min-w-0 space-y-2", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-w-0 items-center gap-3 rounded-xl border border-line bg-card px-3 py-2.5">
          <Skeleton className="h-[36px] w-[36px] shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-[14px] w-2/5 max-w-full" />
            <Skeleton className="h-[12px] w-3/5 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
