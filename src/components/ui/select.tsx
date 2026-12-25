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
  return <BaseSelect.Trigger ref={bars?.triggerRef as React.Ref<HTMLButtonElement> | undefined} data-slot="select-trigger" className={cn(fieldTriggerClass, "[&>span]:min-w-0 [&>span]:truncate", className)} {...props}>
    {children}
    <BaseSelect.Icon><ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/></BaseSelect.Icon>
  </BaseSelect.Trigger>;
}
export function SelectContent({ className, children, position: _position, align = "start", ...props }:
  React.ComponentProps<typeof BaseSelect.Popup> & {position?: "popper" | "item-aligned";align?: "start"|"center"|"end"}) {
  const bars = React.useContext(FloatingBarsCtx);
  return <BaseSelect.Portal>
    <BaseSelect.Positioner sideOffset={4} align={align} alignItemWithTrigger={false} collisionPadding={bars?.collisionPadding ?? 8} className="z-[80]">
      <BaseSelect.Popup data-slot="select-content" className={cn("max-h-[min(20rem,var(--available-height,70dvh))] w-max min-w-[min(var(--anchor-width),calc(100vw-1rem),var(--available-width,100vw))] max-w-[min(max(var(--anchor-width),24rem),calc(100vw-1rem),var(--available-width,100vw))] overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-lg", className)} {...props}>
        <BaseSelect.List className="max-h-[min(20rem,var(--available-height,70dvh))] overflow-y-auto overscroll-contain p-1">{children}</BaseSelect.List>
      </BaseSelect.Popup>
    </BaseSelect.Positioner>
  </BaseSelect.Portal>;
}
export function SelectItem({ className, children, ...props }: React.ComponentProps<typeof BaseSelect.Item>) {
  return <BaseSelect.Item data-slot="select-item" className={cn("relative flex min-h-9 min-w-0 cursor-pointer md:min-h-8 items-center rounded-xl py-1.5 pl-2.5 pr-9 text-[13px] font-medium outline-none select-none ui-option data-[highlighted]:bg-soft data-[selected]:font-semibold data-[disabled]:pointer-events-none data-[disabled]:opacity-50", className)} {...props}>
    <BaseSelect.ItemText className="min-w-0 flex-1" title={typeof children === "string" ? children : undefined}>{typeof children === "string" ? <span className="block whitespace-normal [overflow-wrap:anywhere] leading-snug">{children}</span> : children}</BaseSelect.ItemText>
    <BaseSelect.ItemIndicator className="absolute right-2 inline-flex items-center"><Check className="h-4 w-4 text-steel" aria-hidden="true"/></BaseSelect.ItemIndicator>
  </BaseSelect.Item>;
}
