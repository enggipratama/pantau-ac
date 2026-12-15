import * as React from "react";
import { ScrollArea as BaseScrollArea } from "@base-ui/react/scroll-area";
import { cn } from "@/lib/cn";

export function ScrollArea({ className, children, ...props }: React.ComponentProps<typeof BaseScrollArea.Root>) {
  return <BaseScrollArea.Root data-slot="scroll-area" className={cn("relative min-h-0 min-w-0 overflow-hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-steel", className)} {...props}>
    <BaseScrollArea.Viewport data-slot="scroll-area-viewport" className="h-full w-full rounded-[inherit]">
      <BaseScrollArea.Content>{children}</BaseScrollArea.Content>
    </BaseScrollArea.Viewport>
    <ScrollBar/>
    <BaseScrollArea.Corner/>
  </BaseScrollArea.Root>;
}
export function ScrollBar({ className, orientation = "vertical", ...props }: React.ComponentProps<typeof BaseScrollArea.Scrollbar>) {
  return <BaseScrollArea.Scrollbar data-slot="scroll-bar" orientation={orientation} className={cn("flex touch-none select-none p-0.5 transition-colors", orientation === "vertical" ? "h-full w-2.5 border-l border-transparent" : "h-2.5 flex-col border-t border-transparent", className)} {...props}>
    <BaseScrollArea.Thumb className="relative flex-1 rounded-full bg-field/45"/>
  </BaseScrollArea.Scrollbar>;
}
