import { useState } from "react";
import { Trash2 } from "lucide-react";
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
        <div className="sticky bottom-0 -mx-3 mt-4 grid grid-cols-2 gap-2 border-t border-line bg-card px-3 pb-3 pt-3 sm:-mx-4 sm:px-4 sm:pb-4">
          <AlertDialogCancel className={`${buttonClass("secondary")} min-h-10 w-full min-w-0`} disabled={busy}>
            Batal
          </AlertDialogCancel>
          <Button variant={tone} loading={busy} loadingText={loadingText} onClick={onConfirm} className="min-h-10 w-full min-w-0">
            {confirmLabel}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Danger entry point; destructive action always requires confirmation. */
export function DeleteButton({ label = "Hapus", title, description, onConfirm, disabled = false, showLabel = false, fullWidth = false }: {
  label?: string; title: string; description?: string; onConfirm: () => void; disabled?: boolean; showLabel?: boolean; fullWidth?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="dangerSoft"
        size={showLabel ? "default" : "sm"}
        disabled={disabled}
        aria-label={label}
        title={label}
        className={showLabel ? "min-h-10 gap-2 px-3 text-sm" + (fullWidth ? " w-full justify-center" : "") : "!size-9 !min-h-9 !p-0 !rounded-lg"}
        onClick={() => setOpen(true)}
      >
        <Trash2 className="size-4" aria-hidden="true" />
        {showLabel ? <span>{label}</span> : null}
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
