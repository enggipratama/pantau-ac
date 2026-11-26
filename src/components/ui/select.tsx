import * as React from "react";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { fieldTriggerClass } from "@/lib/button-style";
import { cn } from "@/lib/cn";

export const Select = BaseSelect.Root;
export const SelectValue = BaseSelect.Value;
export const SelectGroup = BaseSelect.Group;

export function SelectTrigger({ className, children, ...props }: React.ComponentProps<typeof BaseSelect.Trigger>) {
  return <BaseSelect.Trigger data-slot="select-trigger" className={cn(fieldTriggerClass, "[&>span]:min-w-0 [&>span]:truncate", className)} {...props}>
    {children}
    <BaseSelect.Icon><ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/></BaseSelect.Icon>
  </BaseSelect.Trigger>;
}
export function SelectContent({ className, children, position: _position, align = "start", ...props }:
  React.ComponentProps<typeof BaseSelect.Popup> & {position?: "popper" | "item-aligned";align?: "start"|"center"|"end"}) {
  return <BaseSelect.Portal>
    <BaseSelect.Positioner sideOffset={4} align={align} alignItemWithTrigger={false} className="app-popup-layer">
      <BaseSelect.Popup data-slot="select-content" className={cn("max-h-[min(20rem,70dvh)] min-w-[var(--anchor-width)] overflow-hidden rounded-xl border border-line bg-card text-ink shadow-lg", className)} {...props}>
        <BaseSelect.List className="max-h-[min(20rem,70dvh)] overflow-y-auto overscroll-contain p-1">{children}</BaseSelect.List>
      </BaseSelect.Popup>
    </BaseSelect.Positioner>
  </BaseSelect.Portal>;
}
export function SelectItem({ className, children, ...props }: React.ComponentProps<typeof BaseSelect.Item>) {
  return <BaseSelect.Item data-slot="select-item" className={cn("relative flex min-h-10 cursor-pointer items-center rounded-lg py-2 pl-2 pr-8 text-base outline-none select-none data-[highlighted]:bg-soft data-[selected]:font-semibold md:text-sm", className)} {...props}>
    <BaseSelect.ItemText>{children}</BaseSelect.ItemText>
    <BaseSelect.ItemIndicator className="absolute right-2 inline-flex items-center"><Check className="h-4 w-4 text-steel" aria-hidden="true"/></BaseSelect.ItemIndicator>
  </BaseSelect.Item>;
}
