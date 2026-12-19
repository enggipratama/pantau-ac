import * as React from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

export const Dialog = BaseDialog.Root;
export const DialogTrigger = BaseDialog.Trigger;
export const DialogClose = BaseDialog.Close;
export function DialogOverlay({ className, ...props }: React.ComponentProps<typeof BaseDialog.Backdrop>) {
  return <BaseDialog.Backdrop data-slot="dialog-overlay" className={cn("fixed inset-0 z-50 bg-ink/50", className)} {...props}/>;
}
export function DialogContent({ className, children, ...props }: React.ComponentProps<typeof BaseDialog.Popup>) {
  return <BaseDialog.Portal>
    <DialogOverlay/>
    <BaseDialog.Popup data-slot="dialog-content" className={cn("fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-1rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-lg sm:max-w-[40rem]", className)} {...props}>
      {children}
    </BaseDialog.Popup>
  </BaseDialog.Portal>;
}
export function DialogHeader({ className, children, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-header" className={cn("flex shrink-0 items-center justify-between gap-3 border-b border-line px-3 py-2.5 sm:px-3.5", className)} {...props}>
    <div className="min-w-0">{children}</div>
    <BaseDialog.Close aria-label="Tutup" title="Tutup" className="-mr-1 flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel lg:h-[40px] lg:w-[40px]"><X className="h-4 w-4" aria-hidden="true" /></BaseDialog.Close>
  </div>;
}
export function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-body" className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-3.5", className)} {...props}/>;
}
export function DialogTitle({ className, ...props }: React.ComponentProps<typeof BaseDialog.Title>) {
  return <BaseDialog.Title data-slot="dialog-title" className={cn("break-words text-base font-semibold leading-snug text-pretty", className)} {...props}/>;
}
export function DialogDescription({ className, ...props }: React.ComponentProps<typeof BaseDialog.Description>) {
  return <BaseDialog.Description data-slot="dialog-description" className={cn("mt-0.5 break-words text-left text-xs leading-relaxed text-muted", className)} {...props}/>;
}

/** One shared footer: Batal left, primary right; HP/tablet equal cells filling
 *  the popup width (single full), lg capped 8rem group right, single centred. */
export function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-footer" className={cn("sticky bottom-0 z-10 -mx-3 mt-3 grid shrink-0 grid-cols-2 items-center gap-2 border-t border-line bg-card px-3 pb-3 pt-3 [&>*]:min-w-0 [&_a]:w-full [&_a]:justify-center [&_button]:min-h-[44px] [&_button]:w-full [&_button]:justify-center lg:[&_button]:min-h-[40px] [&_a]:min-h-[44px] lg:[&_a]:min-h-[40px] max-lg:[&>*[class*='text-danger']:nth-last-child(3)]:col-span-2 max-lg:[&>*[class*='text-danger']:nth-last-child(3)]:order-first max-lg:[&>*[class*='text-danger']:nth-child(3):last-child]:col-span-2 [&>*:only-child]:col-span-2 lg:flex lg:items-stretch lg:justify-end lg:[&_button]:w-auto lg:[&_button]:min-w-32 lg:[&_button]:whitespace-nowrap lg:[&_a]:w-auto lg:[&_a]:min-w-32 lg:[&_a]:whitespace-nowrap lg:[&>*]:flex-none sm:-mx-3.5 sm:px-3.5 sm:pb-3.5", className)} {...props}/>;
}
