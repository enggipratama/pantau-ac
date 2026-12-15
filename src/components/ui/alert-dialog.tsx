import * as React from "react";
import { AlertDialog as BaseAlertDialog } from "@base-ui/react/alert-dialog";
import { cn } from "@/lib/cn";

export const AlertDialog = BaseAlertDialog.Root;
export const AlertDialogCancel = BaseAlertDialog.Close;
export const AlertDialogAction = BaseAlertDialog.Close;
export function AlertDialogContent({ className, ...props }: React.ComponentProps<typeof BaseAlertDialog.Popup>) {
  return <BaseAlertDialog.Portal>
    <BaseAlertDialog.Backdrop className="fixed inset-0 z-[70] bg-ink/70"/>
    <BaseAlertDialog.Popup data-slot="alert-dialog-content" className={cn("fixed left-1/2 top-1/2 z-[70] max-h-[90dvh] w-[calc(100%-1rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-card p-3 text-ink shadow-lg sm:p-4", className)} {...props}/>
  </BaseAlertDialog.Portal>;
}
export function AlertDialogTitle({ className, ...props }: React.ComponentProps<typeof BaseAlertDialog.Title>) {
  return <BaseAlertDialog.Title className={cn("line-clamp-2 text-[15px] font-semibold leading-snug text-balance", className)} {...props}/>;
}
export function AlertDialogDescription({ className, ...props }: React.ComponentProps<typeof BaseAlertDialog.Description>) {
  return <BaseAlertDialog.Description className={cn("mt-1.5 line-clamp-4 text-[13px] leading-relaxed text-pretty text-muted", className)} {...props}/>;
}
