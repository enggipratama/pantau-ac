import * as React from "react";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { fieldTriggerClass } from "@/lib/button-style";
import { cn } from "@/lib/cn";
import { FloatingBarsCtx, useFloatingBars } from "@/lib/use-floating-bars";

/** Base UI Select.Root that keeps its popup clear of the sticky app bars (lib/use-floating-bars). */
export function Select<Value, Multiple extends boolean | undefined = false>({ open: openProp, onOpenChange, ...props }: BaseSelect.Root.Props<Value, Multiple>) {
  const [openState, setOpenState] = React.useState(false);
  const open = openProp ?? openState;
  const bars = useFloatingBars(open, () => setOpenState(false));
  return <FloatingBarsCtx.Provider value={bars}>
    <BaseSelect.Root<Value, Multiple> {...props} open={open} onOpenChange={(next, details) => { setOpenState(next); onOpenChange?.(next, details); }}/>
  </FloatingBarsCtx.Provider>;
}
export const SelectValue = BaseSelect.Value;
export const SelectGroup = BaseSelect.Group;

export function SelectTrigger({ className, children, ...props }: React.ComponentProps<typeof BaseSelect.Trigger>) {
  const bars = React.useContext(FloatingBarsCtx);
  return <BaseSelect.Trigger ref={bars?.triggerRef as React.Ref<HTMLButtonElement> | undefined} data-slot="select-trigger" className={cn(fieldTriggerClass, "min-h-[44px] text-base lg:min-h-[40px] lg:text-sm [&>span]:min-w-0 [&>span]:truncate", className)} {...props}>
    {children}
    <BaseSelect.Icon><ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/></BaseSelect.Icon>
  </BaseSelect.Trigger>;
}
export function SelectContent({ className, children, position: _position, align = "start", ...props }:
  React.ComponentProps<typeof BaseSelect.Popup> & {position?: "popper" | "item-aligned";align?: "start"|"center"|"end"}) {
  const bars = React.useContext(FloatingBarsCtx);
  return <BaseSelect.Portal>
    <BaseSelect.Positioner sideOffset={4} align={align} alignItemWithTrigger={false} collisionPadding={bars?.collisionPadding ?? 8} className="z-[80]">
      <BaseSelect.Popup data-slot="select-content" className={cn("max-h-[min(20rem,70dvh)] w-[min(var(--anchor-width),calc(100vw-1rem))] min-w-0 max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-line bg-card text-ink shadow-lg", className)} {...props}>
        <BaseSelect.List className="max-h-[min(20rem,70dvh)] overflow-y-auto overscroll-contain p-2">{children}</BaseSelect.List>
      </BaseSelect.Popup>
    </BaseSelect.Positioner>
  </BaseSelect.Portal>;
}
export function SelectItem({ className, children, ...props }: React.ComponentProps<typeof BaseSelect.Item>) {
  return <BaseSelect.Item data-slot="select-item" className={cn("relative flex min-h-[44px] min-w-0 cursor-pointer items-center rounded-lg py-2 pl-3 pr-10 text-sm outline-none select-none data-[highlighted]:bg-soft data-[selected]:font-semibold data-[disabled]:pointer-events-none data-[disabled]:opacity-50 lg:min-h-[40px]", className)} {...props}>
    <BaseSelect.ItemText className="min-w-0 flex-1" title={typeof children === "string" ? children : undefined}>{typeof children === "string" ? <span className="block truncate">{children}</span> : children}</BaseSelect.ItemText>
    <BaseSelect.ItemIndicator className="absolute right-2 inline-flex items-center"><Check className="h-4 w-4 text-steel" aria-hidden="true"/></BaseSelect.ItemIndicator>
  </BaseSelect.Item>;
}
