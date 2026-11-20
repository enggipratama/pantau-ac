import * as React from "react";
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area";
import { cn } from "@/lib/cn";

export function ScrollArea({ className, children, ...props }: React.ComponentProps<typeof ScrollAreaPrimitive.Root>) {
  return <ScrollAreaPrimitive.Root data-slot="scroll-area" className={cn("relative min-h-0 min-w-0 overflow-hidden", className)} {...props}>
    <ScrollAreaPrimitive.Viewport data-slot="scroll-area-viewport" className="h-full w-full rounded-[inherit]">{children}</ScrollAreaPrimitive.Viewport>
    <ScrollBar />
    <ScrollAreaPrimitive.Corner />
  </ScrollAreaPrimitive.Root>;
}
export function ScrollBar({ className, orientation = "vertical", ...props }: React.ComponentProps<typeof ScrollAreaPrimitive.Scrollbar>) {
  return <ScrollAreaPrimitive.Scrollbar data-slot="scroll-bar" orientation={orientation} className={cn("flex touch-none select-none p-0.5 transition-colors", orientation === "vertical" ? "h-full w-2.5 border-l border-transparent" : "h-2.5 flex-col border-t border-transparent", className)} {...props}>
    <ScrollAreaPrimitive.Thumb className="relative flex-1 rounded-full bg-field/45" />
  </ScrollAreaPrimitive.Scrollbar>;
}
