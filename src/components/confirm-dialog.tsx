import { useState } from "react";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/button";
import { buttonClass } from "@/lib/button-style";

/** Delete confirmation: always a centred AlertDialog with a darker overlay (never a second sheet). Focus starts on Batal. */
export function ConfirmDialog({
  open,
  title,
  description = "Data yang dihapus tidak bisa dikembalikan.",
  confirmLabel = "Hapus",
  busy = false,
  tone = "danger",
  loadingText = "Menghapus…",
  onConfirm,
  onOpenChange,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  busy?: boolean;
  tone?: "danger" | "primary";
  loadingText?: string;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <AlertDialogCancel className={`${buttonClass("secondary")} !h-auto min-h-10 w-full min-w-0 whitespace-normal break-words px-3 py-2 text-center leading-snug`} disabled={busy}>
            Batal
          </AlertDialogCancel>
          <Button variant={tone} loading={busy} loadingText={loadingText} onClick={onConfirm} className="!h-auto min-h-10 w-full min-w-0 whitespace-normal break-words px-3 py-2 text-center leading-snug">
            {confirmLabel}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Framed soft-red entry point to a delete; the real Hapus waits in the confirm dialog. */
export function DeleteButton({ label = "Hapus", title, description, onConfirm }: { label?: string; title: string; description?: string; onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="dangerSoft" size="sm" onClick={() => setOpen(true)}>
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
