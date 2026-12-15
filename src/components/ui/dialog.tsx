import * as React from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { buttonClass } from "@/lib/button-style";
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
  return <div data-slot="dialog-header" className={cn("flex shrink-0 items-center justify-between gap-3 border-b border-line px-3 py-2.5 sm:px-4", className)} {...props}>
    <div className="min-w-0">{children}</div>
    <BaseDialog.Close className={buttonClass("ghost", {size:"sm",className:"-mr-2 shrink-0 sm:-mr-3"})}>Tutup</BaseDialog.Close>
  </div>;
}
export function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-body" className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-4", className)} {...props}/>;
}
export function DialogTitle({ className, ...props }: React.ComponentProps<typeof BaseDialog.Title>) {
  return <BaseDialog.Title data-slot="dialog-title" className={cn("line-clamp-2 text-[15px] font-semibold leading-snug text-pretty", className)} {...props}/>;
}
export function DialogDescription({ className, ...props }: React.ComponentProps<typeof BaseDialog.Description>) {
  return <BaseDialog.Description data-slot="dialog-description" className={cn("mt-0.5 line-clamp-3 text-xs leading-relaxed text-muted", className)} {...props}/>;
}

/** One shared footer: Batal left, primary right; sticky at the dialog bottom, equal-width on phones. */
export function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-footer" className={cn("sticky bottom-0 z-10 -mx-3 mt-3 grid shrink-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] items-center gap-2 border-t border-line bg-card px-3 pb-3 pt-3 [&>*]:min-w-0 [&_a]:w-full [&_a]:justify-center [&_button]:min-h-10 [&_button]:w-full sm:[&_button]:min-h-9 [&_button]:justify-center sm:-mx-4 sm:px-4 sm:pb-4", className)} {...props}/>;
}
