import * as React from "react";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { cn } from "@/lib/cn";
import { FloatingBarsCtx, useFloatingBars } from "@/lib/use-floating-bars";

/** Base UI Popover.Root that keeps its popup clear of the sticky app bars (lib/use-floating-bars). */
export function Popover<Payload = unknown>({ open: openProp, onOpenChange, ...props }: BasePopover.Root.Props<Payload>) {
  const [openState, setOpenState] = React.useState(false);
  const open = openProp ?? openState;
  const bars = useFloatingBars(open, () => { setOpenState(false); onOpenChange?.(false, undefined as never); });
  return <FloatingBarsCtx.Provider value={bars}>
    <BasePopover.Root<Payload> {...props} open={open} onOpenChange={(next, details) => { setOpenState(next); onOpenChange?.(next, details); }}/>
  </FloatingBarsCtx.Provider>;
}
export function PopoverTrigger({ asChild, children, ...props }: React.ComponentProps<typeof BasePopover.Trigger> & {asChild?: boolean}) {
  const bars = React.useContext(FloatingBarsCtx);
  return <BasePopover.Trigger ref={bars?.triggerRef as React.Ref<HTMLButtonElement> | undefined} {...props} render={asChild && React.isValidElement(children) ? children : undefined}>
    {asChild ? undefined : children}
  </BasePopover.Trigger>;
}
export function PopoverContent({ className, align = "start", sideOffset = 4, side = "bottom", collisionPadding, anchor, ...props }:
  React.ComponentProps<typeof BasePopover.Popup> &
  Pick<React.ComponentProps<typeof BasePopover.Positioner>, "align"|"sideOffset"|"side"|"collisionPadding"|"anchor">) {
  const bars = React.useContext(FloatingBarsCtx);
  return <BasePopover.Portal>
    <BasePopover.Positioner anchor={anchor} align={align} side={side} sideOffset={sideOffset} collisionPadding={collisionPadding ?? bars?.collisionPadding ?? 8} className="z-[80]">
      <BasePopover.Popup data-slot="popover-content" className={cn("max-h-[min(80dvh,32rem)] max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-xl border border-line bg-card text-sm text-ink shadow-lg outline-none", className)} {...props}/>
    </BasePopover.Positioner>
  </BasePopover.Portal>;
}
