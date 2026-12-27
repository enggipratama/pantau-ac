import { useState } from "react";
import { Trash2 } from "lucide-react";
import { AlertDialog, AlertDialogCancel, AlertDialogBody, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DialogFooter } from "@/components/ui/dialog";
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
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogBody>
        <DialogFooter>
          <AlertDialogCancel className={`${buttonClass("secondary")} whitespace-normal`} disabled={busy}>
            Batal
          </AlertDialogCancel>
          <Button variant={tone} loading={busy} loadingText={loadingText} onClick={onConfirm} className="whitespace-normal">
            {confirmLabel}
          </Button>
        </DialogFooter>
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
        className={showLabel ? "gap-1 px-3 text-[13px] whitespace-nowrap" + (fullWidth ? " w-full justify-center" : "") : "!size-[2.25rem] !min-h-[2.25rem] !p-0 !rounded-lg md:!size-[2rem] md:!min-h-[2rem]"}
        onClick={() => setOpen(true)}
      >
        <Trash2 className="size-4" aria-hidden="true" />
        {showLabel ? <span className="whitespace-nowrap">{label}</span> : null}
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
