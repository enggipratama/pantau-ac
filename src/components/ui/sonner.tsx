import { Toaster as Sonner } from "sonner";

/**
 * Sonner toaster on the app tokens. Phones: bottom centre, above the bottom nav (4.5rem) and the safe area.
 * Wider screens: bottom right.
 */
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      closeButton
      duration={4000}
      offset={{ bottom: "1.5rem", right: "1.5rem" }}
      mobileOffset={{ bottom: "calc(5rem + env(safe-area-inset-bottom))", left: "0.75rem", right: "0.75rem" }}
      containerAriaLabel="Pemberitahuan"
      toastOptions={{
        classNames: {
          toast: "!rounded-lg !border-0 !border-l-4 !border-ok !bg-ink !text-white !text-sm !shadow-lg",
          icon: "!text-[#8fd6b0]",
          closeButton: "!bg-ink !text-white !border-white/30",
          error: "!border-danger",
        },
      }}
    />
  );
}
