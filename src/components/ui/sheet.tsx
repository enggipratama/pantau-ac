import * as React from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

export const Sheet = BaseDialog.Root;
export const SheetTrigger = BaseDialog.Trigger;
export const SheetClose = BaseDialog.Close;
export function SheetTitle({ className, ...props }: React.ComponentProps<typeof BaseDialog.Title>) {
  return <BaseDialog.Title data-slot="sheet-title" className={cn("line-clamp-2 text-[15px] font-semibold leading-snug text-pretty", className)} {...props}/>;
}
export function SheetDescription({ className, ...props }: React.ComponentProps<typeof BaseDialog.Description>) {
  return <BaseDialog.Description data-slot="sheet-description" className={cn("mt-0.5 line-clamp-3 text-xs leading-relaxed text-muted", className)} {...props}/>;
}
const SIDE = {
  bottom: "inset-x-0 bottom-0 max-h-[90dvh] rounded-t-2xl border-t",
  right: "inset-y-0 right-0 h-full w-[min(24rem,100%)] rounded-l-2xl border-l",
} as const;
export function SheetContent({ className, side = "bottom", children, ...props }: React.ComponentProps<typeof BaseDialog.Popup> & {side?: keyof typeof SIDE}) {
  return <BaseDialog.Portal>
    <BaseDialog.Backdrop className="fixed inset-0 z-50 bg-ink/55"/>
    <BaseDialog.Popup data-slot="sheet-content" className={cn("fixed z-50 flex flex-col overflow-hidden border-line bg-card text-ink shadow-lg", SIDE[side], className)} {...props}>
      {children}
    </BaseDialog.Popup>
  </BaseDialog.Portal>;
}

export function SheetHeader({ className, children, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="sheet-header" className={cn("flex shrink-0 items-center justify-between gap-2 border-b border-line px-2.5 py-1.5 sm:px-3", className)} {...props}>
    <div className="min-w-0">{children}</div>
    <BaseDialog.Close aria-label="Tutup" title="Tutup" className="-mr-1 flex h-10 w-10 md:h-9 md:w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"><X className="h-5 w-5" aria-hidden="true" /></BaseDialog.Close>
  </div>;
}
export function SheetBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="sheet-body" className={cn("min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2.5 py-2 sm:px-3", className)} {...props}/>;
}
/** Footer popup sama dengan DialogFooter: sejajar, sama lebar/tinggi. */
export function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="sheet-footer" className={cn("grid shrink-0 auto-cols-fr grid-flow-col items-stretch gap-1.5 border-t border-line bg-card pt-2 [&>*]:min-w-0 [&_a]:h-full [&_a]:min-h-[2rem] [&_a]:w-full [&_a]:justify-center [&_a]:px-2 [&_a]:text-center [&_button]:h-full [&_button]:min-h-[2rem] [&_button]:w-full [&_button]:justify-center [&_button]:px-2 [&_button]:text-center max-md:[&_a]:min-h-[2.25rem] max-md:[&_button]:min-h-[2.25rem] [&_span]:whitespace-normal px-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:px-3", className)} {...props}/>;
}
