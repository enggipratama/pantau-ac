import { Toast } from "@base-ui/react/toast";
import { CheckCircle2, CircleAlert, Info, X, LoaderCircle } from "lucide-react";

import { toastManager, siteToastManager } from "@/lib/toast-manager";

/** shadcn/Base UI toast renderer; one notification system for app and site switching. */
function ToastStack({ placement }: {placement: "bottom" | "top"}) {
  const { toasts } = Toast.useToastManager();
  return <Toast.Portal>
    <Toast.Viewport aria-label="Pemberitahuan"
      className={placement === "top"
        ? "pointer-events-none fixed inset-x-3 top-[calc(7.75rem+env(safe-area-inset-top))] z-[100] mx-auto flex max-w-sm flex-col gap-2 md:inset-x-auto md:right-4 md:top-[4rem]"
        : "pointer-events-none fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[100] mx-auto flex max-w-sm flex-col-reverse gap-2 md:inset-x-auto md:bottom-4 md:right-4"}>
      {toasts.map((toast) => (
        <Toast.Root key={toast.id} toast={toast} swipeDirection={["right", "down"]}
          className="pointer-events-auto relative flex min-w-0 items-start gap-2 rounded-xl border border-line border-l-4 border-l-steel bg-card px-2.5 py-1.5 text-ink shadow-[0_14px_44px_rgba(18,50,63,0.16)] data-[type=success]:border-l-ok data-[type=error]:border-l-danger">
          <Toast.Content className="flex min-w-0 flex-1 items-start gap-2">
            {toast.type === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok"/> :
             toast.type === "error" ? <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger"/> :
             toast.type === "loading" ? <LoaderCircle className="mt-0.5 h-4 w-4 shrink-0 animate-spin"/> :
             <Info className="mt-0.5 h-4 w-4 shrink-0 text-steel"/>}
            <div className="min-w-0 flex-1">
              <Toast.Title className="line-clamp-2 text-[13px] font-semibold leading-snug text-ink"/>
              <Toast.Description className="mt-0.5 line-clamp-3 text-xs leading-relaxed text-muted"/>
            </div>
          </Toast.Content>
          <Toast.Close aria-label="Tutup notifikasi" className="-my-1.5 -mr-1.5 inline-flex h-9 w-9 md:h-8 md:w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"><X className="h-4 w-4"/></Toast.Close>
        </Toast.Root>
      ))}
    </Toast.Viewport>
  </Toast.Portal>;
}
export function Toaster() {
  return <>
    <Toast.Provider toastManager={toastManager} timeout={4000}><ToastStack placement="bottom"/></Toast.Provider>
    <Toast.Provider toastManager={siteToastManager} timeout={2700}><ToastStack placement="top"/></Toast.Provider>
  </>;
}
