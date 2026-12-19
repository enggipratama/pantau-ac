import * as React from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

export const Sheet = BaseDialog.Root;
export const SheetTrigger = BaseDialog.Trigger;
export const SheetClose = BaseDialog.Close;
export function SheetTitle({ className, ...props }: React.ComponentProps<typeof BaseDialog.Title>) {
  return <BaseDialog.Title data-slot="sheet-title" className={cn("break-words text-base font-semibold leading-snug text-pretty", className)} {...props}/>;
}
export function SheetDescription({ className, ...props }: React.ComponentProps<typeof BaseDialog.Description>) {
  return <BaseDialog.Description data-slot="sheet-description" className={cn("mt-0.5 break-words text-left text-xs leading-relaxed text-muted", className)} {...props}/>;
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

export function SheetHeader({ className, children, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="sheet-header" className={cn("flex shrink-0 items-center justify-between gap-3 border-b border-line px-3 py-2.5 sm:px-3.5", className)} {...props}>
    <div className="min-w-0">{children}</div>
    <BaseDialog.Close aria-label="Tutup" title="Tutup" className="-mr-1 flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel lg:h-[40px] lg:w-[40px]"><X className="h-4 w-4" aria-hidden="true" /></BaseDialog.Close>
  </div>;
}
export function SheetBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="sheet-body" className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-3.5", className)} {...props}/>;
}
export function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="sheet-footer" className={cn("sticky bottom-0 z-10 grid shrink-0 grid-cols-2 items-center gap-2 border-t border-line bg-card px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:px-3.5 [&>*]:min-w-0 [&_a]:w-full [&_a]:justify-center [&_button]:min-h-[44px] [&_button]:w-full [&_button]:justify-center lg:[&_button]:min-h-[40px] [&_a]:min-h-[44px] lg:[&_a]:min-h-[40px] max-lg:[&>*[class*='text-danger']:nth-last-child(3)]:col-span-2 max-lg:[&>*[class*='text-danger']:nth-last-child(3)]:order-first max-lg:[&>*[class*='text-danger']:nth-child(3):last-child]:col-span-2 [&>*:only-child]:col-span-2 lg:flex lg:justify-end lg:[&_button]:w-32 lg:[&_button]:max-w-32 lg:[&_a]:w-32 lg:[&_a]:max-w-32 lg:[&>*]:flex-none", className)} {...props}/>;
}
