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
    <BaseAlertDialog.Backdrop forceRender className="fixed inset-0 z-[80] bg-ink/80"/>
    <BaseAlertDialog.Popup data-slot="alert-dialog-content" className={cn("fixed left-1/2 top-1/2 z-[80] max-h-[90dvh] w-[calc(100%-1rem)] max-w-[28rem] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-card p-3 text-ink shadow-lg sm:p-3.5", className)} {...props}/>
  </BaseAlertDialog.Portal>;
}
export function AlertDialogHeader({ className, children, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-dialog-header" className={cn("-mx-3 -mt-3 flex items-start justify-between gap-3 border-b border-line px-3 py-2.5 sm:-mx-3.5 sm:-mt-3.5 sm:px-3.5", className)} {...props}>
    <div className="min-w-0">{children}</div>
    <BaseAlertDialog.Close aria-label="Tutup" title="Tutup" className="-mr-1 flex h-[44px] w-[44px] shrink-0 lg:h-[40px] lg:w-[40px] items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"><X className="h-4 w-4" aria-hidden="true" /></BaseAlertDialog.Close>
  </div>;
}
export function AlertDialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-dialog-body" className={cn("min-w-0 py-3", className)} {...props}/>;
}
export function AlertDialogTitle({ className, ...props }: React.ComponentProps<typeof BaseAlertDialog.Title>) {
  return <BaseAlertDialog.Title className={cn("break-words text-base font-semibold leading-snug text-balance", className)} {...props}/>;
}
export function AlertDialogDescription({ className, ...props }: React.ComponentProps<typeof BaseAlertDialog.Description>) {
  return <BaseAlertDialog.Description className={cn("mt-0.5 break-words text-left text-xs leading-relaxed text-pretty text-muted", className)} {...props}/>;
}
