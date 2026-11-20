import * as React from "react";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { cn } from "@/lib/cn";

export const Popover = BasePopover.Root;
export const PopoverAnchor = BasePopover.Anchor;
export function PopoverTrigger({ asChild, children, ...props }: React.ComponentProps<typeof BasePopover.Trigger> & {asChild?: boolean}) {
  return <BasePopover.Trigger {...props} render={asChild && React.isValidElement(children) ? children : undefined}>
    {asChild ? undefined : children}
  </BasePopover.Trigger>;
}
export function PopoverContent({ className, align = "start", sideOffset = 4, side = "bottom", collisionPadding = 8, ...props }:
  React.ComponentProps<typeof BasePopover.Popup> &
  Pick<React.ComponentProps<typeof BasePopover.Positioner>, "align"|"sideOffset"|"side"|"collisionPadding">) {
  return <BasePopover.Portal>
    <BasePopover.Positioner align={align} side={side} sideOffset={sideOffset} collisionPadding={collisionPadding} className="z-[80]">
      <BasePopover.Popup data-slot="popover-content" className={cn("z-[80] overflow-hidden rounded-xl border border-line bg-card text-ink shadow-lg outline-none", className)} {...props}/>
    </BasePopover.Positioner>
  </BasePopover.Portal>;
}
