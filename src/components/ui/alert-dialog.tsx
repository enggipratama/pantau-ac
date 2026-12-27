import * as React from "react";
import { AlertDialog as BaseAlertDialog } from "@base-ui/react/alert-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

export const AlertDialog = BaseAlertDialog.Root;
export const AlertDialogCancel = BaseAlertDialog.Close;
export const AlertDialogAction = BaseAlertDialog.Close;
/** Same structure as Modal/Dialog: bordered header, 12px description, equal-width footer (DialogFooter). */
export function AlertDialogContent({ className, ...props }: React.ComponentProps<typeof BaseAlertDialog.Popup>) {
  return <BaseAlertDialog.Portal>
    <BaseAlertDialog.Backdrop forceRender className="fixed inset-0 z-[80] bg-ink/70"/>
    <BaseAlertDialog.Popup data-slot="alert-dialog-content" className={cn("fixed left-1/2 top-1/2 z-[80] flex max-h-[90dvh] w-[calc(100%-1rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-lg", className)} {...props}/>
  </BaseAlertDialog.Portal>;
}
export function AlertDialogHeader({ className, children, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-dialog-header" className={cn("flex shrink-0 items-center justify-between gap-2 border-b border-line px-2.5 py-1.5 sm:px-3", className)} {...props}>
    <div className="min-w-0">{children}</div>
    <BaseAlertDialog.Close aria-label="Tutup" title="Tutup" className="-mr-1 flex h-10 w-10 md:h-9 md:w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"><X className="h-5 w-5" aria-hidden="true" /></BaseAlertDialog.Close>
  </div>;
}
export function AlertDialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-dialog-body" className={cn("min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2.5 py-2 sm:px-3", className)} {...props}/>;
}
export function AlertDialogTitle({ className, ...props }: React.ComponentProps<typeof BaseAlertDialog.Title>) {
  return <BaseAlertDialog.Title className={cn("line-clamp-2 text-[15px] font-semibold leading-snug text-pretty", className)} {...props}/>;
}
export function AlertDialogDescription({ className, ...props }: React.ComponentProps<typeof BaseAlertDialog.Description>) {
  return <BaseAlertDialog.Description className={cn("mt-0.5 break-words text-xs leading-relaxed text-pretty text-muted", className)} {...props}/>;
}
