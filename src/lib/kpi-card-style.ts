import { cn } from "@/lib/cn";

/** Shell shared by every KPI card (div, button, or link). One height, padding, radius and pressed state. */
export function kpiCardClass({ interactive = false, pressed = false, className }: { interactive?: boolean; pressed?: boolean; className?: string } = {}) {
  return cn(
    "flex h-full min-h-[4.5rem] min-w-0 items-center gap-2 overflow-hidden rounded-xl border bg-card p-2.5 text-left shadow-sm transition-colors sm:min-h-[4.75rem] sm:gap-2.5 sm:rounded-xl sm:p-3",
    pressed ? "border-steel ring-1 ring-steel/40" : "border-line",
    interactive && !pressed ? "hover:border-steel/50" : "",
    interactive ? "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" : "",
    className,
  );
}

