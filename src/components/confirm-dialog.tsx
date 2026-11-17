import { useState } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Button } from "@/components/button";
import { buttonClass } from "@/lib/button-style";

/** Delete confirmation: bottom sheet on phones, centered on wider screens. Focus starts on Batal. */
export function ConfirmDialog({
  open,
  title,
  description = "Data yang dihapus tidak bisa dikembalikan.",
  confirmLabel = "Hapus",
  busy = false,
  onConfirm,
  onOpenChange,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[70] bg-ink/50" />
        <AlertDialog.Content className="fixed inset-x-0 bottom-0 z-[70] max-h-[90dvh] overflow-y-auto rounded-t-2xl border border-line bg-card px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-full sm:max-w-sm sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:pb-5">
          <AlertDialog.Title className="text-base font-semibold text-pretty">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-1 text-sm text-pretty text-muted">{description}</AlertDialog.Description>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <AlertDialog.Cancel className={buttonClass("secondary")} disabled={busy}>
              Batal
            </AlertDialog.Cancel>
            <Button variant="danger" loading={busy} loadingText="Menghapus…" onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/** Red-text entry point to a delete; the real Hapus waits in the confirm dialog. */
export function DeleteButton({ label = "Hapus", title, description, onConfirm }: { label?: string; title: string; description?: string; onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="dangerText" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <ConfirmDialog
        open={open}
        title={title}
        description={description}
        onOpenChange={setOpen}
        onConfirm={() => {
          setOpen(false);
          onConfirm();
        }}
      />
    </>
  );
}
