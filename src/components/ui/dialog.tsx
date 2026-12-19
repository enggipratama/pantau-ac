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
    <BaseDialog.Popup data-slot="dialog-content" className={cn("fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-1rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-lg sm:max-w-md", className)} {...props}>
      {children}
    </BaseDialog.Popup>
  </BaseDialog.Portal>;
}
export function DialogHeader({ className, children, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-header" className={cn("flex shrink-0 items-center justify-between gap-3 border-b border-line px-2.5 py-2 sm:px-3", className)} {...props}>
    <div className="min-w-0">{children}</div>
    <BaseDialog.Close aria-label="Tutup" title="Tutup" className="-mr-1 flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"><X className="h-4 w-4" aria-hidden="true" /></BaseDialog.Close>
  </div>;
}
export function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-body" className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:px-3", className)} {...props}/>;
}
export function DialogTitle({ className, ...props }: React.ComponentProps<typeof BaseDialog.Title>) {
  return <BaseDialog.Title data-slot="dialog-title" className={cn("line-clamp-2 text-[15px] font-semibold leading-snug text-pretty", className)} {...props}/>;
}
export function DialogDescription({ className, ...props }: React.ComponentProps<typeof BaseDialog.Description>) {
  return <BaseDialog.Description data-slot="dialog-description" className={cn("mt-0.5 line-clamp-3 text-xs leading-relaxed text-muted", className)} {...props}/>;
}

/** One shared footer: Batal left, primary right; HP/tablet equal cells filling
 *  the popup width (single full), lg capped 8rem group right, single centred. */
export function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-footer" className={cn("mt-3 flex shrink-0 flex-wrap items-stretch gap-1.5 border-t border-line bg-card pt-2.5 [&>*]:min-w-0 [&>*]:flex-1 [&>*]:basis-28 [&_a]:w-full [&_a]:justify-center [&_a]:whitespace-nowrap [&_button]:min-h-[40px] [&_button]:w-full [&_button]:justify-center [&_button]:whitespace-nowrap md:[&_button]:min-h-[32px]", className)} {...props}/>;
}
