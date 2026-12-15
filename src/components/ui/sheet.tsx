import * as React from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { cn } from "@/lib/cn";

export const Sheet = BaseDialog.Root;
export const SheetTrigger = BaseDialog.Trigger;
export const SheetClose = BaseDialog.Close;
export function SheetTitle({ className, ...props }: React.ComponentProps<typeof BaseDialog.Title>) {
  return <BaseDialog.Title data-slot="sheet-title" className={cn("text-base font-semibold text-pretty", className)} {...props}/>;
}
export function SheetDescription({ className, ...props }: React.ComponentProps<typeof BaseDialog.Description>) {
  return <BaseDialog.Description data-slot="sheet-description" className={cn("mt-0.5 text-xs leading-relaxed text-muted", className)} {...props}/>;
}
const SIDE = {
  bottom: "inset-x-0 bottom-0 max-h-[90dvh] rounded-t-2xl border-t",
  right: "inset-y-0 right-0 h-full w-[min(24rem,100%)] rounded-l-2xl border-l",
} as const;
export function SheetContent({ className, side = "bottom", children, ...props }: React.ComponentProps<typeof BaseDialog.Popup> & {side?: keyof typeof SIDE}) {
  return <BaseDialog.Portal>
    <BaseDialog.Backdrop className="fixed inset-0 z-50 bg-ink/50"/>
    <BaseDialog.Popup data-slot="sheet-content" className={cn("fixed z-50 flex flex-col overflow-hidden border-line bg-card text-ink shadow-lg", SIDE[side], className)} {...props}>
      {children}
    </BaseDialog.Popup>
  </BaseDialog.Portal>;
}
