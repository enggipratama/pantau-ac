import { cn } from "@/lib/cn";

/** Shell shared by every KPI card (div, button, or link). One height, padding, radius and pressed state. */
export function kpiCardClass({ interactive = false, pressed = false, className }: { interactive?: boolean; pressed?: boolean; className?: string } = {}) {
  return cn(
    "app-kpi-card flex h-auto min-h-0 min-w-0 max-w-full flex-col self-stretch overflow-hidden rounded-2xl border bg-card p-2.5 text-left sm:p-3 transition-colors",
    pressed ? "border-steel ui-selected" : "border-line",
    interactive ? "ui-interactive ui-kpi" : "",
    interactive ? "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" : "",
    className,
  );
}

