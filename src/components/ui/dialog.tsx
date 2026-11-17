import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { buttonClass } from "@/lib/button-style";

export function DialogRoot({ open, onOpenChange, children }: { open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {children}
    </Dialog.Root>
  );
}

export function DialogPanel({
  title,
  description,
  size = "md",
  children,
}: {
  title: string;
  description?: string;
  size?: "md" | "lg";
  children: ReactNode;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50" />
      <Dialog.Content
        className={cn(
          "fixed z-50 flex max-h-[90dvh] w-full flex-col overflow-hidden border border-line bg-card",
          "inset-x-0 bottom-0 rounded-t-2xl",
          "sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl",
          size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md",
        )}
        {...(description ? {} : { "aria-describedby": undefined })}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div className="min-w-0">
            <Dialog.Title className="text-base font-semibold text-pretty">{title}</Dialog.Title>
            {description ? <Dialog.Description className="text-xs text-muted">{description}</Dialog.Description> : null}
          </div>
          <Dialog.Close className={`${buttonClass("ghost")} -mr-3 shrink-0`}>Tutup</Dialog.Close>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">{children}</div>
      </Dialog.Content>
    </Dialog.Portal>
  );
}
