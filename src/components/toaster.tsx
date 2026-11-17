import { CircleCheck, X } from "lucide-react";
import { hideToast, useToast } from "@/lib/toast";

/** Sits above the phone bottom bar (and the safe area); bottom right on wider screens. */
export function Toaster() {
  const toast = useToast();
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] flex justify-center md:inset-x-auto md:right-6 md:bottom-6"
    >
      {toast ? (
        <div key={toast.id} className="toast-in pointer-events-auto flex w-full max-w-sm items-center gap-2.5 rounded-lg border-l-4 border-ok bg-ink py-2 pr-1 pl-3 text-sm text-white shadow-lg">
          <CircleCheck className="h-4 w-4 shrink-0 text-[#8fd6b0]" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-pretty">{toast.text}</span>
          <button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-white/10" aria-label="Tutup pemberitahuan" onClick={hideToast}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
