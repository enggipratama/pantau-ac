import { cn } from "@/lib/cn";

/** Shell shared by every KPI card (div, button, or link). One height, padding, radius and pressed state. */
export function kpiCardClass({ interactive = false, pressed = false, className }: { interactive?: boolean; pressed?: boolean; className?: string } = {}) {
  return cn(
    "flex h-auto min-h-0 min-w-0 flex-col self-start overflow-hidden rounded-2xl border bg-card p-2.5 text-left transition-colors sm:min-h-[6.5rem]",
    pressed ? "border-steel ring-1 ring-steel/40" : "border-line",
    interactive && !pressed ? "hover:border-steel/50" : "",
    interactive ? "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" : "",
    className,
  );
}

