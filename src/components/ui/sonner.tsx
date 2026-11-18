import { Toaster as Sonner } from "sonner";

/**
 * Sonner toaster on the app tokens. Success/error messages sit above mobile navigation. Contextual site-switch toast opts into top-center.
 */
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      closeButton
      duration={4000}
      offset={{ top: "1.5rem", bottom: "1.5rem", right: "1.5rem" }}
      mobileOffset={{ top: "calc(0.75rem + env(safe-area-inset-top))", bottom: "calc(6.75rem + env(safe-area-inset-bottom))", left: "0.75rem", right: "0.75rem" }}
      containerAriaLabel="Pemberitahuan"
      toastOptions={{
        classNames: {
          toast: "!rounded-2xl !border !border-line !border-l-4 !border-l-ok !bg-card !text-ink !text-sm !shadow-[0_14px_44px_rgba(18,50,63,0.16)] !px-4 !py-3",
          title: "!font-semibold !text-ink",
          description: "!text-muted !text-xs",
          icon: "!text-ok",
          closeButton: "!bg-card !text-ink !border-line",
          error: "!border-l-danger",
        },
      }}
    />
  );
}
