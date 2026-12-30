import { overlayPanelClass } from "@/lib/button-style";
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
      <BasePopover.Popup data-slot="popover-content" className={cn(overlayPanelClass,"max-w-[calc(100vw-1rem)] max-h-[min(calc(100dvh-1rem),var(--available-height,90dvh))] overflow-x-hidden overflow-y-auto overscroll-contain p-2 outline-none", className)} {...props}/>
    </BasePopover.Positioner>
  </BasePopover.Portal>;
}

/** Compact action list: width follows the longest item, never an arbitrary panel width. */
export function ActionPopoverContent({ className, ...props }: React.ComponentProps<typeof PopoverContent>) {
  return <PopoverContent
    data-action-menu=""
    className={cn("grid w-max min-w-0 auto-rows-max content-start max-w-[min(18rem,calc(100vw-1rem),var(--available-width,100vw))] max-h-[min(24rem,var(--available-height,70dvh))] gap-0.5 overflow-x-hidden overflow-y-auto overscroll-contain p-1", className)}
    {...props}
  />;
}

export const actionMenuRowClass = "ui-interactive flex min-h-[2.25rem] w-full min-w-0 items-center gap-2 rounded-lg border border-transparent px-2.5 py-1 text-left text-[13px] font-medium leading-snug outline-none focus-visible:bg-soft focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-steel disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[2rem]";

export function ActionPopoverItem({ icon, end, tone = "default", className, children, ...props }:
  React.ComponentProps<"button"> & { icon: React.ReactNode; end?: React.ReactNode; tone?: "default" | "danger" }) {
  return <button type="button" data-slot="action-menu-item" className={cn(actionMenuRowClass, tone === "danger" ? "text-danger hover:bg-danger-bg" : "text-ink", className)} {...props}>
    <span className={cn("flex size-4 shrink-0 items-center justify-center [&_svg]:size-4", tone === "danger" ? "text-danger" : "text-steel")} aria-hidden="true">{icon}</span>
    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</span>
    {end == null ? null : <span className="shrink-0 tabular-nums">{end}</span>}
  </button>;
}
